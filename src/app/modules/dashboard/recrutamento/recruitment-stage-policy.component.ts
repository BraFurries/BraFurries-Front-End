import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import {
  RecruitmentDecisionPolicy, RecruitmentDecisionPolicyService, ReviewMode
} from '../../../core/services/recruitment-decision-policy.service';

@Component({
  selector: 'app-recruitment-stage-policy',
  standalone: false,
  templateUrl: './recruitment-stage-policy.component.html'
})
export class RecruitmentStagePolicyComponent implements OnChanges, OnDestroy {
  @Input() communityId: number | null = null;
  @Input() processId: number | null = null;
  @Input() stageId: number | null = null;
  @Input() stageType = '';
  @Input() expectedRevision = 0;
  @Input() editable = false;
  @Input() consolidated = false;
  @Output() saved = new EventEmitter<number>();

  policy: RecruitmentDecisionPolicy = {
    reviewMode: 'INDIVIDUAL', decisionMode: 'MANUAL', minimumAssessments: 1
  };
  loading = false;
  busy = false;
  error = '';
  notice = '';
  versionStatus = '';
  private readonly destroyed$ = new Subject<void>();
  private generation = 0;
  private loadedIdentity: string | null = null;
  private policyBaseline = JSON.stringify(this.policy);

  get hasUnsavedChanges(): boolean { return JSON.stringify(this.policy) !== this.policyBaseline; }

  constructor(private readonly service: RecruitmentDecisionPolicyService) {}

  ngOnChanges(): void {
    const identity = this.communityId === null || this.processId === null || this.stageId === null
      ? null : `${this.communityId}:${this.processId}:${this.stageId}`;
    // Revision and editable flag changes must not discard unsaved form contents.
    if (identity === this.loadedIdentity) return;
    this.loadedIdentity = identity;
    const generation = ++this.generation;
    this.policy = {reviewMode:'INDIVIDUAL', decisionMode:'MANUAL', minimumAssessments:1};
    this.policyBaseline = JSON.stringify(this.policy);
    this.error = '';
    this.notice = '';
    this.versionStatus = '';
    this.loading = false;
    this.busy = false;
    if (this.communityId === null || this.processId === null || this.stageId === null) return;
    const communityId = this.communityId;
    const processId = this.processId;
    const stageId = this.stageId;
    this.loading = true;
    this.service.get(communityId,processId,stageId).pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        if (generation !== this.generation) return;
        this.policy = {...result.policy};
        this.policyBaseline = JSON.stringify(this.policy);
        this.versionStatus = result.versionStatus;
        this.loading = false;
      },
      error: error => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.error = this.failure(error);
      }
    });
  }

  ngOnDestroy(): void {
    this.generation++;
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  get method(): 'DECIDER' | 'VERDICT' | 'SCORE' {
    if (!this.policy.automatic) return 'DECIDER';
    return this.policy.scoreRejectBelow != null ? 'SCORE' : 'VERDICT';
  }

  get intervals(): boolean {
    return this.method === 'SCORE' && this.policy.scoreRejectBelow !== this.policy.scoreApproveFrom;
  }

  setMethod(method: 'DECIDER' | 'VERDICT' | 'SCORE'): void {
    this.notice = '';
    if (method === 'DECIDER') {
      // Clear only what is present, so untouched policies keep their exact payload.
      if (this.policy.automatic != null) this.policy.automatic = null;
      if (this.policy.scoreRejectBelow != null) this.policy.scoreRejectBelow = null;
      if (this.policy.scoreApproveFrom != null) this.policy.scoreApproveFrom = null;
      return;
    }
    if (this.policy.decisionMode === 'AUTOMATIC_VOTE') this.changeDecisionMode('MANUAL');
    this.policy.automatic = true;
    if (method === 'VERDICT') {
      this.policy.scoreRejectBelow = null;
      this.policy.scoreApproveFrom = null;
    } else if (this.policy.scoreRejectBelow == null) {
      this.policy.scoreRejectBelow = 60;
      this.policy.scoreApproveFrom = 60;
    }
  }

  setIntervals(on: boolean): void {
    const low = this.policy.scoreRejectBelow ?? 60;
    this.policy.scoreRejectBelow = low;
    this.policy.scoreApproveFrom = on ? Math.min(100, Math.max(low, low + 20)) : low;
  }

  setRigidCut(value: number): void {
    this.policy.scoreRejectBelow = value;
    this.policy.scoreApproveFrom = value;
  }

  private get automaticValid(): boolean {
    if (!this.policy.automatic) {
      return this.policy.scoreRejectBelow == null && this.policy.scoreApproveFrom == null;
    }
    if (this.policy.decisionMode === 'AUTOMATIC_VOTE') return false;
    if (this.policy.scoreRejectBelow == null && this.policy.scoreApproveFrom == null) return true;
    const low = this.policy.scoreRejectBelow, high = this.policy.scoreApproveFrom;
    const cents = (v: number) => Math.round(v * 100) / 100 === v;
    return low != null && high != null && Number.isFinite(low) && Number.isFinite(high) &&
      low >= 0 && high <= 100 && low <= high && cents(low) && cents(high);
  }

  get canSave(): boolean {
    return !this.loading && !this.busy && this.editable && this.versionStatus === 'DRAFT'
      && this.stageType !== 'AUTO_EVALUATION' && Number.isInteger(this.policy.minimumAssessments)
      && this.policy.minimumAssessments >= (this.policy.reviewMode === 'COLLECTIVE' ? 2 : 1)
      && this.policy.minimumAssessments <= 20
      && (this.policy.reviewMode !== 'INDIVIDUAL' || this.policy.minimumAssessments === 1)
      && (this.policy.decisionMode !== 'AUTOMATIC_VOTE' ||
        (this.policy.reviewMode === 'COLLECTIVE' &&
        Number.isInteger(this.policy.minimumVotes) &&
        (this.policy.minimumVotes ?? 0) >= 2 && (this.policy.minimumVotes ?? 0) <= 20 &&
        (this.policy.tiePolicy === 'REJECT_ON_TIE' ||
         this.policy.tiePolicy === 'MANAGER_OVERRIDE')))
      && (this.policy.decisionMode === 'AUTOMATIC_VOTE' ||
          (this.policy.minimumVotes == null && this.policy.tiePolicy == null))
      && this.automaticValid;
  }

  changeMode(mode: ReviewMode): void {
    this.policy.reviewMode = mode;
    this.policy.minimumAssessments = mode === 'INDIVIDUAL' ? 1 : 2;
    if (mode === 'INDIVIDUAL') this.changeDecisionMode('MANUAL');
    this.notice = '';
  }

  changeDecisionMode(mode: 'MANUAL' | 'AUTOMATIC_VOTE'): void {
    this.policy.decisionMode = mode;
    if (mode === 'MANUAL') {
      this.policy.minimumVotes = null;
      this.policy.tiePolicy = null;
    } else {
      this.setMethod('DECIDER');
      this.policy.reviewMode = 'COLLECTIVE';
      if (this.policy.minimumAssessments < 2) this.policy.minimumAssessments = 2;
      if (!this.policy.minimumVotes) this.policy.minimumVotes = 2;
      if (!this.policy.tiePolicy) this.policy.tiePolicy = 'MANAGER_OVERRIDE';
    }
    this.notice = '';
  }

  markCombinedSaved(): void { this.policyBaseline = JSON.stringify(this.policy); }

  savePolicy(): void {
    if (!this.canSave || this.communityId === null ||
        this.processId === null || this.stageId === null) return;
    const generation = this.generation;
    const communityId = this.communityId;
    const processId = this.processId;
    const stageId = this.stageId;
    this.busy = true;
    this.error = '';
    this.notice = '';
    this.service.save(communityId,processId,stageId,
      this.expectedRevision,{...this.policy})
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: result => {
          if (generation !== this.generation) return;
          this.busy = false;
          this.versionStatus = result.versionStatus;
          this.policy = {...result.policy};
        this.policyBaseline = JSON.stringify(this.policy);
          this.notice = 'Política salva no rascunho.';
          this.saved.emit(result.draftRevision);
        },
        error: error => {
          if (generation !== this.generation) return;
          this.busy = false;
          this.error = this.failure(error);
        }
      });
  }

  private failure(error: {status?: number}): string {
    if (error.status === 409) return 'Rascunho desatualizado ou já publicado. Recarregue.';
    if (error.status === 403 || error.status === 404) return 'Política indisponível nesta Community.';
    if (error.status === 400) return 'Modo de decisão ou quantidade de pareceres inválidos.';
    return 'Não foi possível consultar ou salvar a política.';
  }
}
