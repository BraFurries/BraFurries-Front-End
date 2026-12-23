import { Component, OnDestroy, OnInit, QueryList, ViewChildren } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { RecruitmentCandidateExamComponent } from './recruitment-candidate-exam.component';
import { CommunityContextService } from '../../../core/services/community-context.service';
import { RecruitmentTrackingService, OwnRecruitmentApplication } from '../../../core/services/recruitment-tracking.service';
import {
  CandidateApplicationForm, CandidateOpenProcess, CandidateQuestion,
  RecruitmentCandidatesService, SubmittedApplication
} from '../../../core/services/recruitment-candidates.service';

@Component({
  selector: 'app-inscricoes',
  standalone: false,
  templateUrl: './inscricoes.component.html'
})
export class InscricoesComponent implements OnInit, OnDestroy {
  @ViewChildren(RecruitmentCandidateExamComponent) private examPanels?: QueryList<RecruitmentCandidateExamComponent>;
  readonly candidateTabs = [{key:'selections',label:'Seleções'}, {key:'applications',label:'Candidaturas'}];
  candidateView: 'selections' | 'applications' = 'selections';

  get examNavigationLocked(): boolean {
    return this.examPanels?.some(panel => !!panel.session || panel.busy || panel.appealBusy) ?? false;
  }

  selectView(key: string): void {
    if (this.busy || this.loading || this.examNavigationLocked || this.selected || (key !== 'selections' && key !== 'applications')) return;
    this.candidateView = key;
  }

  showSubmittedApplication(): void {
    if (!this.submitted || this.busy) return;
    this.selected = null;
    this.submitted = null;
    this.candidateView = 'applications';
  }

  refreshView(): void {
    if (this.busy || this.loading || this.receiptsLoading || this.selected || this.examNavigationLocked) return;
    if (this.candidateView === 'applications') {
      // One refresh covers the whole card: stages, available exam and grades.
      this.loadReceipts();
      this.examPanels?.forEach(panel => panel.refresh());
    }
    else {
      this.list();
      this.loadReceipts();
    }
  }

  trackApplication(_index: number, item: OwnRecruitmentApplication): number { return item.id; }

  communityId: number | null = null;
  processes: CandidateOpenProcess[] = [];
  ownApplications: OwnRecruitmentApplication[] = [];
  receiptsLoading = false;
  receiptsError = '';
  selected: CandidateApplicationForm | null = null;
  answers: Record<string, unknown> = {};
  acceptedTerms = false;
  submitted: SubmittedApplication | null = null;
  loading = false;
  busy = false;
  error = '';

  /** Candidate-facing list must not offer another signup for an existing application. */
  get availableProcesses(): CandidateOpenProcess[] {
    const now = Date.now();
    const subscribed = new Set(this.ownApplications
      .filter(a => !(a.publicStatus === 'REJECTED' && a.reapplyAvailableAt && Date.parse(a.reapplyAvailableAt) <= now))
      .map(a => a.processId));
    return this.processes.filter(process => !subscribed.has(process.id));
  }

  private readonly destroyed$ = new Subject<void>();
  private generation = 0;
  private receiptsGeneration = 0;

  constructor(
    private readonly context: CommunityContextService,
    private readonly candidates: RecruitmentCandidatesService,
    private readonly tracking: RecruitmentTrackingService
  ) {}

  ngOnInit(): void {
    this.context.state$.pipe(takeUntil(this.destroyed$)).subscribe(state => {
      const id = state.status === 'ready'
        && this.context.canAccessFeature('inscricoes', state)
        ? state.activeCommunity?.communityId ?? null : null;
      if (id === this.communityId) return;
      this.communityId = id;
      this.candidateView = 'selections';
      this.receiptsGeneration++;
      this.generation++;
      this.selected = null;
      this.processes = [];
      this.ownApplications = [];
      this.receiptsLoading = false;
      this.receiptsError = '';
      this.answers = {};
      this.submitted = null;
      this.acceptedTerms = false;
      this.loading = false;
      this.busy = false;
      this.error = '';
      if (id !== null) {
        this.list();
        this.loadReceipts();
      }
    });
  }

  ngOnDestroy(): void {
    this.generation++;
    this.receiptsGeneration++;
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  list(): void {
    if (this.communityId === null) return;
    const id = this.communityId;
    const current = ++this.generation;
    this.loading = true;
    this.error = '';
    this.candidates.list(id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: processes => {
        if (current !== this.generation) return;
        this.processes = processes;
        this.loading = false;
      },
      error: error => {
        if (current !== this.generation) return;
        this.loading = false;
        this.error = this.errorMessage(error);
      }
    });
  }

  loadReceipts(): void {
    if (this.communityId === null) return;
    const id = this.communityId;
    const current = ++this.receiptsGeneration;
    this.receiptsLoading = true;
    this.receiptsError = '';
    this.tracking.mine(id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: receipts => {
        if (current !== this.receiptsGeneration || this.communityId !== id) return;
        this.ownApplications = receipts;
        this.receiptsLoading = false;
      },
      error: () => {
        if (current !== this.receiptsGeneration || this.communityId !== id) return;
        this.receiptsLoading = false;
        this.receiptsError = 'Não foi possível consultar suas candidaturas.';
      }
    });
  }

  open(processId: number): void {
    if (this.communityId === null || this.busy ||
        this.ownApplications.some(a => a.processId === processId)) return;
    const id = this.communityId;
    const current = ++this.generation;
    this.selected = null;
    this.answers = {};
    this.submitted = null;
    this.acceptedTerms = false;
    this.error = '';
    this.loading = true;
    this.candidates.form(id, processId).pipe(takeUntil(this.destroyed$)).subscribe({
      next: value => {
        if (current !== this.generation) return;
        this.selected = value;
        this.loading = false;
      },
      error: error => {
        if (current !== this.generation) return;
        this.loading = false;
        this.error = this.errorMessage(error);
      }
    });
  }

  back(): void {
    this.selected = null;
    this.answers = {};
    this.submitted = null;
    this.acceptedTerms = false;
    this.error = '';
    this.list();
  }

  get canSubmit(): boolean {
    return this.communityId !== null && !this.busy && !!this.selected?.eligible
      && this.acceptedTerms && !this.submitted
      && !this.ownApplications.some(a => a.processId === this.selected?.process.id);
  }

  isMultipleSelected(question: CandidateQuestion, id: string): boolean {
    const value = this.answers[question.id];
    return Array.isArray(value) && value.includes(id);
  }

  toggleMultiple(question: CandidateQuestion, id: string, checked: boolean): void {
    const old = this.answers[question.id];
    const values: string[] = Array.isArray(old) ? [...old] : [];
    this.answers[question.id] = checked
      ? [...new Set([...values, id])] : values.filter(value => value !== id);
  }

  apply(): void {
    if (!this.canSubmit || !this.selected || this.communityId === null) return;
    const processId = this.selected.process.id;
    const hash = this.selected.termsHash;
    const communityId = this.communityId;
    const current = this.generation;
    this.busy = true;
    this.error = '';
    this.candidates.submit(communityId, processId, hash, { ...this.answers })
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: result => {
          if (current !== this.generation) return;
          this.submitted = result;
          this.busy = false;
          this.answers = {};
          this.acceptedTerms = false;
          this.loadReceipts();
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.error = this.errorMessage(error);
        }
      });
  }

  private errorMessage(error: { status?: number }): string {
    if (error.status === 400) return 'Há respostas obrigatórias ausentes ou inválidas. Confira o formulário.';
    if (error.status === 403) return 'Você não atende aos requisitos desta seleção.';
    if (error.status === 404) return 'Esta seleção está indisponível ou você não é um membro elegível.';
    if (error.status === 409) return 'A seleção mudou ou já existe uma candidatura. Não reenviamos respostas automaticamente.';
    return 'Não foi possível consultar ou enviar a inscrição.';
  }
}
