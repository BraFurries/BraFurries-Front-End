import { recruitmentApplicationStatusLabel, recruitmentStageStatusLabel, recruitmentAnswerEntries, recruitmentApplicationStatusClass } from '../recrutamento/recruitment-labels';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { CommunityContextService } from '../../../core/services/community-context.service';
import {
  RecruitmentTrackingService, ReviewableRecruitmentProcess,
  HistoryStage, ReviewApplication, ReviewQueueItem, ReviewStage, StaffAssessmentForm, OwnStaffAssessment
} from '../../../core/services/recruitment-tracking.service';
import { RecruitmentStageStep } from '../recrutamento/recruitment-stage-steps.component';

@Component({
  selector: 'app-triagem',
  standalone: false,
  templateUrl: './triagem.component.html'
})
export class TriagemComponent implements OnInit, OnDestroy {
  @ViewChild('pageTop') private pageTop?: ElementRef<HTMLElement>;
  readonly applicationStatusLabel = recruitmentApplicationStatusLabel;
  readonly stageStatusLabel = recruitmentStageStatusLabel;
  communityId: number | null = null;
  processes: ReviewableRecruitmentProcess[] = [];
  canManage = false;
  /** Bumped by the header refresh so the pending lists reload too. */
  refreshKey = 0;
  /** A decision case is open: it takes the whole page. */
  decisionOpen = false;
  processId: number | null = null;
  queue: ReviewQueueItem[] = [];
  selected: ReviewApplication | null = null;
  loading = false;
  busy = false;
  hasMore = false;
  error = '';
  assessmentForm: StaffAssessmentForm | null = null;
  assessmentStage: ReviewStage | null = null;
  savedAssessment: OwnStaffAssessment | null = null;
  score: number | null = null;
  verdict: 'APPROVE' | 'REJECT' | null = null;
  opinion = '';
  staffAnswers: Record<string, unknown> = {};
  assessmentBusy = false;
  assessmentError = '';
  assessmentMessage = '';
  history: HistoryStage[] = [];
  historyFor: number | null = null;
  historyLoading = false;
  historyError = '';

  private readonly destroyed$ = new Subject<void>();
  private generation = 0;

  constructor(
    private readonly context: CommunityContextService,
    private readonly tracking: RecruitmentTrackingService
  ) {}

  ngOnInit(): void {
    this.context.state$.pipe(takeUntil(this.destroyed$)).subscribe(state => {
      const id = state.status === 'ready' && this.context.canAccessFeature('triagem', state)
        ? state.activeCommunity?.communityId ?? null : null;
      const canManage = !!state.activeAccess?.capabilities.includes('RECRUITMENT_MANAGE_PROCESSES');
      // Either change makes the pending list drop the open case.
      if (id !== this.communityId || canManage !== this.canManage) this.decisionOpen = false;
      this.canManage = canManage;
      if (id === this.communityId) return;
      this.communityId = id;
      this.generation++;
      this.processes = [];
      this.processId = null;
      this.queue = [];
      this.selected = null;
      this.loading = false;
      this.busy = false;
      this.hasMore = false;
      this.error = '';
      this.resetAssessment();
      if (id !== null) this.loadProcesses();
    });
  }

  ngOnDestroy(): void {
    this.generation++;
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  loadProcesses(): void {
    if (this.communityId === null) return;
    const id = this.communityId;
    const current = ++this.generation;
    this.loading = true;
    this.error = '';
    this.tracking.reviewProcesses(id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: list => {
        if (current !== this.generation) return;
        this.processes = list;
        this.loading = false;
        if (list.length) this.selectProcess(list[0].id);
      },
      error: error => {
        if (current !== this.generation) return;
        this.loading = false;
        this.error = this.message(error);
      }
    });
  }

  selectProcess(processId: number): void {
    if (this.communityId === null || !this.processes.some(item => item.id === processId)) return;
    this.processId = processId;
    this.queue = [];
    this.selected = null;
    this.resetAssessment();
    this.hasMore = false;
    this.loadQueue();
  }

  loadQueue(beforeId?: number): void {
    if (this.communityId === null || this.processId === null) return;
    const id = this.communityId;
    const processId = this.processId;
    const current = ++this.generation;
    this.loading = true;
    this.error = '';
    this.tracking.queue(id, processId, beforeId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: items => {
          if (current !== this.generation || this.processId !== processId) return;
          this.queue = beforeId ? [...this.queue, ...items] : items;
          this.hasMore = items.length === 100;
          this.loading = false;
        },
        error: error => {
          if (current !== this.generation) return;
          this.loading = false;
          this.error = this.message(error);
        }
      });
  }

  nextPage(): void {
    if (!this.hasMore || this.loading || !this.queue.length) return;
    this.loadQueue(this.queue[this.queue.length - 1].id);
  }

  refreshAll(): void {
    this.refreshKey++;
    this.loadProcesses();
  }

  /** `stageId` opens the reviewer's form for that stage once the case loads. */
  detail(item: Pick<ReviewQueueItem, 'id'>, stageId?: number): void {
    if (this.communityId === null || this.busy) return;
    const id = this.communityId;
    const current = ++this.generation;
    this.selected = null;
    this.resetAssessment();
    this.busy = true;
    this.error = '';
    this.tracking.reviewDetail(id, item.id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: value => {
        if (current !== this.generation) return;
        this.selected = value;
        this.showTop();
        this.busy = false;
        this.loadHistory(id, value.application.id, current);
        // The reviewer comes here to assess: the open stage is ready without another click.
        const stage = value.stages.find(candidate => candidate.stageId === stageId)
          ?? value.stages.find(candidate => this.canAssess(candidate));
        if (stage) this.openAssessment(stage);
      },
      error: error => {
        if (current !== this.generation) return;
        this.busy = false;
        this.error = this.message(error);
      }
    });
  }

  /** Closed-stage evidence is secondary: a failure here never blocks the review itself. */
  private loadHistory(communityId: number, applicationId: number, generation: number): void {
    this.history = [];
    this.historyFor = null;
    this.historyError = '';
    this.historyLoading = true;
    this.tracking.reviewHistory(communityId, applicationId).pipe(takeUntil(this.destroyed$)).subscribe({
      next: stages => {
        if (generation !== this.generation && this.selected?.application.id !== applicationId) return;
        this.history = stages;
        this.historyFor = applicationId;
        this.historyLoading = false;
      },
      error: () => {
        if (generation !== this.generation && this.selected?.application.id !== applicationId) return;
        this.historyLoading = false;
        this.historyError = 'Não foi possível carregar o histórico das etapas.';
      }
    });
  }

  historyAnswers(item: HistoryStage, answers: Record<string, unknown> | null): { question: string; value: string }[] {
    return recruitmentAnswerEntries(answers, item.staffQuestions);
  }

  get visibleHistory(): HistoryStage[] {
    // A stage still open has nothing to show yet.
    return this.selected && this.historyFor === this.selected.application.id
      ? this.history.filter(item => item.content !== 'NOT_CLOSED') : [];
  }

  setDecisionOpen(open: boolean): void {
    this.decisionOpen = open;
    if (open) this.showTop();
  }

  /** A case opened from far down the list must start at its beginning. */
  private showTop(): void {
    setTimeout(() => this.pageTop?.nativeElement.scrollIntoView({block: 'start'}));
  }

  closeDetail(): void {
    this.generation++;
    this.history = [];
    this.historyFor = null;
    this.selected = null;
    this.busy = false;
    this.resetAssessment();
  }

  get answerEntries(): { question: string; answer: string }[] {
    return recruitmentAnswerEntries(this.selected?.candidateAnswers,this.selected?.candidateQuestions).map(entry=>({question:entry.question,answer:entry.value}));
  }

  get steps(): RecruitmentStageStep[] {
    return (this.selected?.stageProgress ?? this.selected?.stages ?? []).map(item => ({
      stageId: item.stageId, position: item.position, publicName: item.publicName, status: this.displayStatus(item)
    }));
  }

  /** Stages this reviewer may still assess; usually one. */
  get assessableStages(): ReviewStage[] {
    return this.selected?.stages.filter(stage => this.canAssess(stage)) ?? [];
  }

  candidateName(item: ReviewQueueItem): string {
    return item.candidateName?.trim() || 'Pessoa #' + item.candidateUserId;
  }

  readonly applicationStatusClass = recruitmentApplicationStatusClass;

  displayStatus(progress: { internalStatus: string | null; examClosed?: boolean }): string {
    return progress.examClosed ? 'AWAITING_CONSOLIDATION' : progress.internalStatus ?? '';
  }

  canAssess(stage: ReviewStage): boolean {
    return !!this.selected?.stages.some(item => item.stageId === stage.stageId) && stage.stageType !== 'AUTO_EVALUATION' &&
      (stage.internalStatus === 'AWAITING_REVIEW' || stage.internalStatus === 'IN_PROGRESS');
  }

  openAssessment(stage: ReviewStage): void {
    if (this.communityId === null || !this.selected || !this.canAssess(stage)) return;
    const assignedStage = this.selected.stages.find(item => item.stageId === stage.stageId)!;
    if (!this.canAssess(assignedStage)) return;
    stage = assignedStage;
    const communityId = this.communityId;
    const applicationId = this.selected.application.id;
    const current = ++this.generation;
    this.resetAssessment();
    this.assessmentStage = stage;
    this.assessmentBusy = true;
    this.tracking.assessmentForm(communityId, applicationId, stage.stageId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: form => {
          if (this.generation !== current) return;
          this.assessmentForm = form;
          this.assessmentBusy = false;
        },
        error: err => {
          if (this.generation !== current) return;
          this.assessmentBusy = false;
          this.assessmentError = this.assessmentFailure(err);
        }
      });
    this.tracking.ownAssessment(communityId, applicationId, stage.stageId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: assessment => {
          if (this.generation !== current) return;
          this.savedAssessment = assessment;
        },
        error: err => {
          if (this.generation !== current || err.status === 404) return;
          this.assessmentError = this.assessmentFailure(err);
        }
      });
  }

  hasChoice(questionId: string, optionId: string): boolean {
    return Array.isArray(this.staffAnswers[questionId]) &&
      (this.staffAnswers[questionId] as string[]).includes(optionId);
  }

  toggleChoice(questionId: string, optionId: string, checked: boolean): void {
    const current = Array.isArray(this.staffAnswers[questionId])
      ? this.staffAnswers[questionId] as string[] : [];
    this.staffAnswers[questionId] = checked
      ? [...new Set([...current, optionId])]
      : current.filter(item => item !== optionId);
  }

  /** Stage rule needs the reviewer's own call or score before the parecer can be sent. */
  get assessmentInputMissing(): boolean {
    const need = this.assessmentForm?.decisionInput;
    return (need === 'VERDICT' && this.verdict === null) ||
      (need === 'SCORE' && (this.score === null || this.score === undefined));
  }

  submitAssessment(): void {
    if (this.communityId === null || !this.selected || !this.assessmentStage ||
        !this.assessmentForm || this.savedAssessment || this.assessmentBusy ||
        this.assessmentInputMissing) return;
    const communityId = this.communityId;
    const applicationId = this.selected.application.id;
    const stageId = this.assessmentStage.stageId;
    const current = this.generation;
    this.assessmentBusy = true;
    this.assessmentError = '';
    this.assessmentMessage = '';
    this.tracking.submitAssessment(communityId, applicationId, stageId, {
      score: this.score, opinion: this.opinion.trim() || null,
      staffAnswers: {...this.staffAnswers}, verdict: this.verdict
    }).pipe(takeUntil(this.destroyed$)).subscribe({
      next: value => {
        if (current !== this.generation) return;
        this.savedAssessment = value;
        this.assessmentBusy = false;
        this.assessmentMessage = 'Seu parecer foi registrado e não pode ser alterado.';
        // Submitting may unlock what was withheld for this stage.
        this.loadHistory(communityId, applicationId, current);
      },
      error: err => {
        if (current !== this.generation) return;
        this.assessmentBusy = false;
        this.assessmentError = this.assessmentFailure(err);
      }
    });
  }

  private resetAssessment(): void {
    this.assessmentForm = null;
    this.assessmentStage = null;
    this.savedAssessment = null;
    this.score = null;
    this.verdict = null;
    this.opinion = '';
    this.staffAnswers = {};
    this.assessmentBusy = false;
    this.assessmentError = '';
    this.assessmentMessage = '';
  }

  private assessmentFailure(error: {status?: number}): string {
    if (error.status === 403 || error.status === 404) {
      return 'Esta avaliação não está disponível para você nesta etapa.';
    }
    if (error.status === 409) return 'Avaliação já enviada ou etapa indisponível.';
    if (error.status === 400) return 'Revise as respostas obrigatórias e a nota informada.';
    return 'Não foi possível registrar a avaliação.';
  }

  private message(error: { status?: number }): string {
    if (error.status === 403) return 'Você não tem permissão para consultar esta candidatura.';
    if (error.status === 404) return 'Candidatura não encontrada nesta Community.';
    return 'Não foi possível consultar a fila de candidaturas.';
  }
}
