import { AfterViewChecked, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { Subject, forkJoin, takeUntil } from 'rxjs';
import { CommunityContextService } from '../../../core/services/community-context.service';
import {
  RecruitmentDraft, RecruitmentForm, RecruitmentOption, RecruitmentProcess,
  RecruitmentQuestion, RecruitmentQuestionType, RecruitmentStage,
  RecruitmentStageDefinition, RecruitmentStageType, RecruitmentDraftsService,
  RecruitmentEligibility, RecruitmentPublicationCheck, RecruitmentPublishedConfiguration, RecruitmentEligibilityOptions
} from '../../../core/services/recruitment-drafts.service';

import { RecruitmentStagePolicyComponent } from './recruitment-stage-policy.component';
import { RecruitmentExamPolicyComponent } from './recruitment-exam-policy.component';

import { ImportSummary, importStageLabel, parseImportFile } from './recruitment-import';
import { recruitmentStageTypes, recruitmentStageTypeLabel, recruitmentProcessStatusLabel, recruitmentVisibilityLabel } from './recruitment-labels';

type FormAudience = 'candidate' | 'staff';
type StageScreen = 'list' | 'create' | 'edit';

@Component({
  selector: 'app-recrutamento',
  standalone: false,
  templateUrl: './recrutamento.component.html',
  styles: [`
    .recruitment-stage-list.cdk-drop-list-dragging .recruitment-stage-row:not(.cdk-drag-placeholder) {
      transition: transform 180ms ease;
    }
    .recruitment-stage-row.cdk-drag-placeholder { opacity: .3; }
    .recruitment-stage-row.cdk-drag-preview { box-sizing: border-box; box-shadow: 0 8px 24px rgba(0,0,0,.15); }
    .recruitment-stage-row.cdk-drag-animating { transition: transform 180ms ease; }
    @media (prefers-reduced-motion: reduce) {
      .recruitment-stage-list.cdk-drop-list-dragging .recruitment-stage-row:not(.cdk-drag-placeholder),
      .recruitment-stage-row.cdk-drag-animating { transition: none; }
    }
  `]
})
export class RecrutamentoComponent implements OnInit, OnDestroy, AfterViewChecked {
  readonly stageTypes = recruitmentStageTypes;
  readonly processStatusLabel = recruitmentProcessStatusLabel;
  readonly visibilityLabel = recruitmentVisibilityLabel;

  readonly questionTypes: { value: RecruitmentQuestionType; label: string }[] = [
    { value: 'SHORT_TEXT', label: 'Texto curto' },
    { value: 'LONG_TEXT', label: 'Texto longo' },
    { value: 'SINGLE_CHOICE', label: 'Escolha única' },
    { value: 'MULTIPLE_CHOICE', label: 'Múltipla escolha' },
    { value: 'YES_NO', label: 'Sim ou não' },
    { value: 'NUMBER', label: 'Número' },
    { value: 'SCALE', label: 'Escala' },
    { value: 'DATE', label: 'Data' },
    { value: 'LINK', label: 'Link' },
    { value: 'CONSENT', label: 'Aceite' }
  ];

  communityId: number | null = null;
  processes: RecruitmentProcess[] = [];
  process: RecruitmentDraft | null = null;
  activeProcessId: number | null = null;
  publishedConfiguration: RecruitmentPublishedConfiguration | null = null;
  publishedConfigurationLoading = false;
  publishedConfigurationError = '';
  private publishedConfigurationGeneration = 0;

  get canInspectStage(): boolean {
    return this.canManage || (this.canPublish && !!this.process && this.process.process.status !== 'DRAFT');
  }

  private resetPublishedConfiguration(): void {
    this.publishedConfigurationGeneration++;
    this.publishedConfiguration = null;
    this.publishedConfigurationLoading = false;
    this.publishedConfigurationError = '';
  }

  cooldownInput: number | null = null;
  cooldownBusy = false;
  cooldownMessage = '';

  get cooldownValid(): boolean {
    const v = this.cooldownInput;
    return v === null || (Number.isInteger(v) && v >= 1 && v <= 3650);
  }

  saveCooldown(): void {
    const id = this.communityId, process = this.process;
    if (id === null || !process || !this.canManage || this.cooldownBusy || !this.cooldownValid) return;
    this.cooldownBusy = true;
    this.cooldownMessage = '';
    const days = this.cooldownInput === null || (this.cooldownInput as unknown) === '' ? null : this.cooldownInput;
    this.recruitment.setReapplyCooldown(id, process.process.id, days).pipe(takeUntil(this.destroyed$)).subscribe({
      next: () => {
        this.cooldownBusy = false;
        this.cooldownMessage = days === null ? 'Prazo removido. Candidaturas reprovadas só liberam nova inscrição se forem arquivadas.' : 'Prazo salvo.';
        if (this.publishedConfiguration) this.publishedConfiguration = {...this.publishedConfiguration, reapplyCooldownDays: days};
      },
      error: () => { this.cooldownBusy = false; this.cooldownMessage = 'Não foi possível salvar o prazo.'; }
    });
  }

  loadPublishedConfiguration(): void {
    const process = this.process;
    const id = this.communityId;
    if (id === null || !process || process.process.status === 'DRAFT' || this.publishedConfigurationLoading) return;
    const current = ++this.publishedConfigurationGeneration;
    this.publishedConfigurationLoading = true;
    this.publishedConfigurationError = '';
    this.recruitment.publishedConfiguration(id, process.process.id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        if (current !== this.publishedConfigurationGeneration || this.process !== process || this.communityId !== id) return;
        this.publishedConfiguration = result;
        this.cooldownInput = result.reapplyCooldownDays ?? null;
        this.publishedConfigurationLoading = false;
      },
      error: () => {
        if (current !== this.publishedConfigurationGeneration || this.process !== process || this.communityId !== id) return;
        this.publishedConfigurationLoading = false;
        this.publishedConfigurationError = 'Não foi possível consultar as configurações publicadas.';
      }
    });
  }
  selectedStage: RecruitmentStageDefinition | null = null;
  stageScreen: StageScreen = 'list';
  activeStageId: number | null = null;
  pendingStageNavigation: { stageId: number | null } | null = null;
  private stageBaseline = '';
  private railScrollPending = false;
  @ViewChild('stageRail') private stageRail?: ElementRef<HTMLElement>;

  stageTypeLabel(type: RecruitmentStageType): string {
    return recruitmentStageTypeLabel(type);
  }

  ngAfterViewChecked(): void {
    const rail = this.stageRail?.nativeElement;
    if (!this.railScrollPending || !rail || typeof rail.getBoundingClientRect !== 'function') return;
    const active = rail.querySelector<HTMLElement>('[aria-current="step"]');
    if (!active) return;
    this.railScrollPending = false;
    const bounds = rail.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left) rail.scrollLeft += item.left - bounds.left;
    else if (item.right > bounds.right) rail.scrollLeft += item.right - bounds.right;
  }

  private stageSnapshot(stage: RecruitmentStageDefinition): string {
    return JSON.stringify([stage.internalName, stage.publicName, stage.stageType,
      stage.candidateForm?.questions ?? null, stage.staffForm?.questions ?? null]);
  }

  get hasUnsavedStageChanges(): boolean {
    return this.process?.process.status === 'DRAFT' && !!this.selectedStage
      && (this.stageSnapshot(this.selectedStage) !== this.stageBaseline
        || !!this.stagePolicy?.hasUnsavedChanges || !!this.examPolicy?.hasUnsavedChanges);
  }

  confirmStageNavigation(): void {
    if (!this.pendingStageNavigation || this.stageNavigationLocked) return;
    const targetId = this.pendingStageNavigation.stageId;
    if (targetId === null) {
      this.resetStageScreen();
      this.error = '';
      return;
    }
    const target = this.process?.stages.find(stage => stage.id === targetId);
    if (target) this.openStage(target, true);
    else this.pendingStageNavigation = null;
  }
  @ViewChild(RecruitmentStagePolicyComponent) private stagePolicy?: RecruitmentStagePolicyComponent;
  @ViewChild(RecruitmentExamPolicyComponent) private examPolicy?: RecruitmentExamPolicyComponent;

  get stageScreenActive(): boolean { return this.stageScreen !== 'list'; }

  get showStageCreation(): boolean {
    return this.canManage && this.process?.process.status === 'DRAFT'
      && (this.stageScreen === 'create' || (this.stageScreen === 'list' && this.process.stages.length === 0));
  }

  get stageNavigationLocked(): boolean {
    return this.busy || this.loading || !!this.stagePolicy?.busy || !!this.examPolicy?.busy;
  }

  startStageCreation(): void {
    if (!this.canEdit || this.loading || this.stageScreenActive) return;
    this.resetStageScreen();
    this.adminSection = 'stages';
    this.stageScreen = 'create';
    this.error = '';
    this.notice = '';
  }

  backToStages(): void {
    if (!this.stageScreenActive || this.stageNavigationLocked) return;
    if (this.stageScreen === 'edit' && this.hasUnsavedStageChanges) {
      this.pendingStageNavigation = {stageId: null};
      return;
    }
    this.resetStageScreen();
    this.error = '';
  }

  private resetStageScreen(): void {
    this.stageScreen = 'list';
    this.activeStageId = null;
    this.pendingStageNavigation = null;
    this.stageBaseline = '';
    this.railScrollPending = false;
    this.selectedStage = null;
    this.editorTab = 'general';
    this.expandedQuestion = null;
    this.newStageInternal = '';
    this.newStagePublic = '';
    this.newStageType = 'APPLICATION';
    this.removeStageId = null;
  }
  audience: FormAudience = 'candidate';
  editorTab: 'general' | 'policy' | FormAudience = 'general';
  expandedQuestion: RecruitmentQuestion | null = null;
  get supportsCandidateForm(): boolean { return this.selectedStage?.stageType === 'APPLICATION' || this.isAutomatic; }
  get supportsStaffForm(): boolean { return !!this.selectedStage && !this.isAutomatic; }
  get incompatibleForms(): {audience:FormAudience;label:string;count:number}[] {
    const stage=this.selectedStage;
    if (!stage || this.process?.process.status!=='DRAFT') return [];
    const result: {audience:FormAudience;label:string;count:number}[]=[];
    if (!this.supportsCandidateForm && stage.candidateForm) result.push({audience:'candidate',label:'Formulário do candidato',count:stage.candidateForm.questions.length});
    if (!this.supportsStaffForm && stage.staffForm) result.push({audience:'staff',label:'Formulário da Staff',count:stage.staffForm.questions.length});
    return result;
  }
  get candidateHasExamScoring(): boolean {
    return this.selectedStage?.stageType === 'APPLICATION' &&
      (this.selectedStage.candidateForm?.questions ?? []).some(question =>
        question.points != null || (question.correctAnswers?.length ?? 0) > 0);
  }

  clearCandidateExamScoring(): void {
    if (!this.canEdit || !this.candidateHasExamScoring || !this.selectedStage?.candidateForm) return;
    for (const question of this.selectedStage.candidateForm.questions) {
      question.points = null;
      question.correctAnswers = [];
    }
  }

  get editorTabs(): {key:'general'|'policy'|FormAudience;label:string}[] {
    const tabs: {key:'general'|'policy'|FormAudience;label:string}[]=[{key:'general',label:'Dados da etapa'}];
    if (this.canManage) tabs.push({key:'policy',label:this.isAutomatic?'Regras da prova':'Avaliação e decisão'});
    if (this.canManage && this.process?.process.status==='DRAFT') {
      if (this.supportsCandidateForm) tabs.push({key:'candidate',label:this.isAutomatic?'Perguntas da prova':'Inscrição'});
      if (this.supportsStaffForm) tabs.push({key:'staff',label:'Formulário da Staff'});
    }
    return tabs;
  }
  selectEditorTab(tab:'general'|'policy'|FormAudience):void {
    if(this.busy || !this.editorTabs.some(item=>item.key===tab))return;
    this.editorTab=tab;this.expandedQuestion=null;
    if(tab==='candidate'||tab==='staff')this.audience=tab;
  }
  get stageTypeLocked():boolean {return !!this.stagePolicy?.hasUnsavedChanges || !!this.examPolicy?.hasUnsavedChanges;}
  changeStageType(type:RecruitmentStageType):void {
    if(!this.canEdit||!this.selectedStage||this.stageTypeLocked)return;
    this.selectedStage.stageType=type;this.editorTab='general';this.expandedQuestion=null;
    this.audience=this.supportsCandidateForm?'candidate':'staff';
  }
  removeIncompatibleForm(audience:FormAudience):void {
    if(!this.canEdit||!this.selectedStage||!this.incompatibleForms.some(item=>item.audience===audience))return;
    if(audience==='candidate')this.selectedStage.candidateForm=null;else this.selectedStage.staffForm=null;
  }
  questionTypeLabel(type:RecruitmentQuestionType):string {return this.questionTypes.find(item=>item.value===type)?.label??'Tipo não reconhecido';}
  toggleQuestion(question:RecruitmentQuestion):void {this.expandedQuestion=this.expandedQuestion===question?null:question;}
  adminSection: 'configuration' | 'stages' | 'reviewers' | 'deciders' | 'decisions' = 'configuration';
  readonly basicAdminTabs = [{key:'configuration',label:'Configuração'}, {key:'stages',label:'Etapas e formulários'}];
  readonly managementAdminTabs = [...this.basicAdminTabs, {key:'reviewers',label:'Avaliadores'}, {key:'deciders',label:'Decisores'}, {key:'decisions',label:'Mesa de decisões'}];

  get adminTabs(): readonly {key:string;label:string}[] {
    return this.canManage ? this.managementAdminTabs : this.basicAdminTabs;
  }

  selectAdminSection(key: string): void {
    if (this.busy || this.loading || this.stageScreenActive || this.hasUnsavedConfiguration || !this.process) return;
    if (key === 'configuration' || key === 'stages' || (this.canManage && (key === 'reviewers' || key === 'deciders' || key === 'decisions'))) this.adminSection = key;
  }
  importSummary: ImportSummary | null = null;
  importDocument: Record<string, unknown> | null = null;
  importError = '';
  importFileName = '';
  importing = false;
  renaming = false;
  renameTitle = '';
  renameDescription = '';
  pendingAction: 'cancel' | 'archive' | 'delete' | 'close' | null = null;
  showArchived = false;
  newTitle = '';
  newDescription = '';
  newStageInternal = '';
  newStagePublic = '';
  newStageType: RecruitmentStageType = 'APPLICATION';
  loading = false;
  busy = false;
  error = '';
  notice = '';
  revisionConflict = false;
  canManage = false;
  canPublish = false;
  isCommunityAdmin = false;
  purgeOpen = false;
  purgePassword = '';
  purgeTitle = '';
  purgeError = '';
  publicationCheck: RecruitmentPublicationCheck | null = null;
  eligibility: RecruitmentEligibility = this.defaultEligibility();
  private eligibilityBaseline = JSON.stringify(this.eligibility);
  private termsBaseline = '';
  eligibilityOptions: RecruitmentEligibilityOptions | null = null;
  eligibilityOptionsLoading = false;
  eligibilityLoaded = false;
  eligibilityOptionsError = '';
  roleRequirementsOpen = false;
  punishmentPeriodOpen = false;

  private defaultEligibility(): RecruitmentEligibility {
    return { minMembershipDays: 0, requiredRoleMode: 'ANY', requiredRoleIds: [], noActivePunishments: false, punishmentFreeMonths: 0, networkRequirements: [] };
  }

  private normalizeEligibility(rules: RecruitmentEligibility): RecruitmentEligibility {
    return {
      minMembershipDays: rules.minMembershipDays ?? 0,
      requiredRoleMode: rules.requiredRoleMode ?? 'ANY',
      requiredRoleIds: [...(rules.requiredRoleIds ?? [])],
      noActivePunishments: rules.noActivePunishments ?? false,
      punishmentFreeMonths: rules.punishmentFreeMonths ?? 0,
      networkRequirements: (rules.networkRequirements ?? []).map(item => ({...item}))
    };
  }

  private resetEligibilityOptions(): void {
    this.eligibilityOptions = null;
    this.eligibilityLoaded = false;
    this.eligibilityOptionsLoading = false;
    this.eligibilityOptionsError = '';
    this.roleRequirementsOpen = false;
    this.punishmentPeriodOpen = false;
    this.eligibility = this.defaultEligibility();
    this.eligibilityBaseline = JSON.stringify(this.eligibility);
    this.initialEligibilityPending = false;
    this.termsBaseline = '';
  }

  loadEligibilityOptions(): void {
    const process = this.process;
    const id = this.communityId;
    if (!process || id === null || this.eligibilityOptionsLoading) return;
    this.eligibilityOptionsLoading = true;
    this.eligibilityOptionsError = '';
    this.recruitment.eligibilityOptions(id, process.process.id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: options => {
        if (this.process !== process || this.communityId !== id) return;
        this.eligibilityOptions = options;
        this.eligibilityOptionsLoading = false;
      },
      error: () => {
        if (this.process !== process || this.communityId !== id) return;
        this.eligibilityOptionsLoading = false;
        this.eligibilityOptionsError = 'Não foi possível consultar os cargos e redes disponíveis.';
      }
    });
  }

  get activeEligibilityRoles() { return (this.eligibilityOptions?.roles ?? []).filter(role => role.active); }

  roleLabel(id: number): string {
    return this.eligibilityOptions?.roles.find(role => role.id === id)?.name ?? 'Cargo #' + id;
  }

  networkLabel(type: string, id: number): string {
    return this.eligibilityOptions?.networks.find(network => network.networkType === type && network.id === id)?.name ?? type + ' #' + id;
  }

  get roleRequirementMode(): 'NONE' | 'ANY' | 'ALL' {
    return this.roleRequirementsOpen ? this.eligibility.requiredRoleMode : 'NONE';
  }

  setRoleRequirement(id: number, checked: boolean): void {
    if (!this.canEdit || !this.roleRequirementsOpen || !this.activeEligibilityRoles.some(role => role.id === id)) return;
    const ids = this.eligibility.requiredRoleIds;
    this.eligibility.requiredRoleIds = checked ? [...new Set([...ids,id])] : ids.filter(value => value !== id);
  }

  setRoleRequirementMode(mode: 'NONE' | 'ANY' | 'ALL'): void {
    if (!this.canEdit) return;
    this.roleRequirementsOpen = mode !== 'NONE';
    if (mode === 'NONE') {
      this.eligibility.requiredRoleIds = [];
      this.eligibility.requiredRoleMode = 'ANY';
    } else {
      this.eligibility.requiredRoleMode = mode;
    }
  }

  setPunishmentPeriodOpen(open: boolean): void {
    if (!this.canEdit) return;
    this.punishmentPeriodOpen = open;
    this.eligibility.punishmentFreeMonths = open ? (this.eligibility.punishmentFreeMonths || 3) : 0;
  }

  get availableEligibilityNetworks() {
    return (this.eligibilityOptions?.networks ?? []).filter(network => network.verifiable &&
      !this.eligibility.networkRequirements.some(item => item.networkType === network.networkType && item.networkId === network.id));
  }

  addNetworkRequirement(): void {
    if (!this.canEdit) return;
    const network = this.availableEligibilityNetworks[0];
    if (network) this.eligibility.networkRequirements.push({networkType:network.networkType,networkId:network.id,minDays:30});
  }

  removeNetworkRequirement(index: number): void {
    if (this.canEdit) this.eligibility.networkRequirements.splice(index,1);
  }

  get eligibilityValid(): boolean {
    if (!this.eligibilityOptions || !this.eligibilityLoaded) return false;
    const e = this.eligibility;
    const days = (n: number, max: number) => Number.isInteger(n) && n >= 0 && n <= max;
    const active = new Set(this.activeEligibilityRoles.map(role => role.id));
    return days(e.minMembershipDays,3650) && days(e.punishmentFreeMonths,120)
      && (!this.punishmentPeriodOpen || e.punishmentFreeMonths > 0)
      && (!this.roleRequirementsOpen || e.requiredRoleIds.length > 0)
      && e.requiredRoleIds.every(id => active.has(id))
      && e.networkRequirements.every(item => days(item.minDays,3650) &&
        this.eligibilityOptions?.networks.some(network => network.verifiable && network.id === item.networkId && network.networkType === item.networkType));
  }
  private initialEligibilityPending = false;

  get needsInitialEligibility(): boolean {
    return this.canManage && this.process?.process.status === 'DRAFT' && this.eligibilityLoaded
      && !!this.publicationCheck && !this.publicationCheck.configuredEligibility;
  }

  useDefaultEligibility(): void {
    if (this.canEdit && this.needsInitialEligibility && this.eligibilityValid) this.initialEligibilityPending = true;
  }

  private get eligibilityChanged(): boolean {
    return this.initialEligibilityPending || JSON.stringify(this.eligibility) !== this.eligibilityBaseline || (this.roleRequirementsOpen && !this.eligibility.requiredRoleIds.length);
  }

  get hasUnsavedConfiguration(): boolean {
    return this.process?.process.status === 'DRAFT' && this.canManage && this.eligibilityLoaded
      && (this.eligibilityChanged || this.termsText.trim() !== this.termsBaseline);
  }

  get canSaveConfiguration(): boolean {
    const terms = this.termsText.trim();
    const changedTerms = terms !== this.termsBaseline;
    return this.canEdit && !this.revisionConflict && !!this.publicationCheck && this.eligibilityValid
      && (!changedTerms || (terms.length >= 20 && terms.length <= 12000))
      && this.hasUnsavedConfiguration;
  }

  private applyConfiguration(check: RecruitmentPublicationCheck, preserveEdits: boolean): void {
    const keepEligibility = preserveEdits && this.eligibilityLoaded && this.eligibilityChanged;
    const keepTerms = preserveEdits && this.eligibilityLoaded && this.termsText.trim() !== this.termsBaseline;
    const rules = check.configuredEligibility ? this.normalizeEligibility(check.configuredEligibility) : this.defaultEligibility();
    this.eligibilityBaseline = JSON.stringify(rules);
    this.termsBaseline = (check.configuredTermsText ?? '').trim();
    if (!keepEligibility) {
      this.initialEligibilityPending = false;
      this.eligibility = rules;
      this.roleRequirementsOpen = !!rules.requiredRoleIds.length;
      this.punishmentPeriodOpen = rules.punishmentFreeMonths > 0;
    }
    if (!keepTerms) { this.termsText = check.configuredTermsText ?? ''; this.termsDirty = false; }
    this.eligibilityLoaded = true;
  }

  discardConfigurationChanges(): void {
    if (this.busy || !this.eligibilityLoaded) return;
    this.initialEligibilityPending = false;
    this.eligibility = JSON.parse(this.eligibilityBaseline) as RecruitmentEligibility;
    this.roleRequirementsOpen = !!this.eligibility.requiredRoleIds.length;
    this.punishmentPeriodOpen = this.eligibility.punishmentFreeMonths > 0;
    this.termsText = this.termsBaseline;
    this.termsDirty = false;
    this.confirmPublication = false;
  }

  confirmPublication = false;
  termsText = '';
  termsDirty = false;
  enrollmentClosesLocal = '';
  removeStageId: number | null = null;

  private readonly destroyed$ = new Subject<void>();
  private generation = 0;
  private questionSequence = 0;

  constructor(
    private readonly context: CommunityContextService,
    private readonly recruitment: RecruitmentDraftsService
  ) {}

  ngOnInit(): void {
    this.context.state$.pipe(takeUntil(this.destroyed$)).subscribe(state => {
      this.canManage = state.activeAccess?.capabilities.includes('RECRUITMENT_MANAGE_PROCESSES') === true;
      this.canPublish = state.activeAccess?.capabilities.includes('RECRUITMENT_PUBLISH_PROCESSES') === true;
      this.isCommunityAdmin = state.activeAccess?.owner === true || state.activeAccess?.communityAdmin === true;
      if (!this.canManage) {
        if (this.stageScreen === 'edit' && this.loading) this.loading = false;
        this.resetStageScreen();
        if (this.adminSection === 'reviewers' || this.adminSection === 'deciders' || this.adminSection === 'decisions') this.adminSection = 'configuration';
      }
      const id = state.status === 'ready'
        && this.context.canAccessFeature('recrutamento', state)
        ? state.activeCommunity?.communityId ?? null : null;
      if (id === this.communityId) return;
      this.communityId = id;
      this.adminSection = 'configuration';
      this.publicationCheck = null;
      this.confirmPublication = false;
      this.termsText = '';
      this.termsDirty = false;
      this.enrollmentClosesLocal = '';
      this.renaming = false;
      this.pendingAction = null;
      this.showArchived = false;
      this.generation++;
      this.process = null;
      this.activeProcessId = null;
      this.resetPublishedConfiguration();
      this.resetEligibilityOptions();
      this.resetStageScreen();
      this.processes = [];
      this.busy = false;
      this.loading = false;
      this.removeStageId = null;
      this.error = '';
      this.notice = '';
      if (id !== null) this.loadProcesses();
    });
  }

  ngOnDestroy(): void {
    this.generation++;
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  get canEdit(): boolean {
    return this.canManage && !this.busy && this.process?.process.status === 'DRAFT';
  }

  get isAutomatic(): boolean {
    return this.selectedStage?.stageType === 'AUTO_EVALUATION';
  }

  get activeQuestions(): RecruitmentQuestion[] {
    if (!this.selectedStage) return [];
    return this.audience === 'candidate'
      ? (this.supportsCandidateForm ? this.selectedStage.candidateForm?.questions ?? [] : [])
      : (this.supportsStaffForm ? this.selectedStage.staffForm?.questions ?? [] : []);
  }

  get availableQuestionTypes(): { value: RecruitmentQuestionType; label: string }[] {
    return this.audience === 'candidate' && this.isAutomatic
      ? this.questionTypes.filter(t => ['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'YES_NO', 'NUMBER', 'SCALE'].includes(t.value))
      : this.questionTypes;
  }

  /** Archived processes stay out of the way unless asked for; the open one never vanishes. */
  get visibleProcesses(): RecruitmentProcess[] {
    return this.showArchived
      ? this.processes
      : this.processes.filter(item => item.status !== 'ARCHIVED' || item.id === this.activeProcessId);
  }

  get archivedCount(): number {
    return this.processes.filter(item => item.status === 'ARCHIVED').length;
  }

  get canChangeProcess(): boolean {
    return this.canManage && !!this.process && this.process.process.status !== 'ARCHIVED'
      && !this.busy && !this.loading && !this.stageScreenActive && !this.hasUnsavedConfiguration;
  }

  get canCancelProcess(): boolean {
    return this.canChangeProcess && ['ACTIVE', 'PAUSED', 'SCHEDULED'].includes(this.process!.process.status);
  }

  /** The API keeps enrollment OPEN after the deadline; candidates are already refused by date. */
  get enrollmentExpired(): boolean {
    const process = this.process?.process;
    const endsAt = this.publishedConfiguration?.enrollmentEndsAt;
    if (!process || process.status !== 'ACTIVE' || process.enrollmentStatus !== 'OPEN' || !endsAt) return false;
    const ends = new Date(endsAt).getTime();
    return Number.isFinite(ends) && ends <= Date.now();
  }

  get enrollmentReopenable(): boolean {
    const process = this.process?.process;
    return !!process && process.status === 'ACTIVE'
      && ((process.enrollmentStatus === 'CLOSED' && process.visibility === 'PRIVATE') || this.enrollmentExpired);
  }

  get canCloseEnrollment(): boolean {
    return this.canPublish && !this.busy && !!this.process && this.process.process.status === 'ACTIVE'
      && this.process.process.enrollmentStatus === 'OPEN' && !this.enrollmentExpired;
  }

  get canDeleteProcess(): boolean {
    return this.canChangeProcess && this.process!.process.status === 'DRAFT';
  }

  startRename(): void {
    if (!this.canChangeProcess || !this.process) return;
    this.renameTitle = this.process.process.title;
    this.renameDescription = this.process.process.description ?? '';
    this.pendingAction = null;
    this.renaming = true;
  }

  cancelRename(): void {
    this.renaming = false;
  }

  saveRename(): void {
    const id = this.communityId;
    const title = this.renameTitle.trim();
    if (id === null || !this.canChangeProcess || !this.process || !title) return;
    const processId = this.process.process.id;
    const current = this.generation;
    this.busy = true;
    this.error = '';
    this.notice = '';
    this.recruitment.updateProcess(id, processId, title, this.renameDescription.trim() || null,
      this.process.process.draftRevision).pipe(takeUntil(this.destroyed$)).subscribe({
      next: updated => {
        if (current !== this.generation || !this.process) return;
        this.busy = false;
        this.renaming = false;
        this.process.process = updated;
        this.processes = this.processes.map(item => item.id === updated.id ? updated : item);
        this.notice = 'Nome e descrição atualizados.';
        if (updated.status === 'DRAFT') this.refreshPublicationCheck();
      },
      error: error => {
        if (current !== this.generation) return;
        this.busy = false;
        this.error = this.lifecycleError(error);
      }
    });
  }

  askProcessAction(action: 'cancel' | 'archive' | 'delete' | 'close'): void {
    if (this.busy) return;
    this.renaming = false;
    this.pendingAction = action;
  }

  dismissProcessAction(): void {
    this.pendingAction = null;
  }

  get pendingActionAllowed(): boolean {
    switch (this.pendingAction) {
      case 'cancel': return this.canCancelProcess;
      case 'close': return this.canCloseEnrollment;
      case 'delete': return this.canDeleteProcess;
      case 'archive': return this.canChangeProcess;
      default: return false;
    }
  }

  confirmProcessAction(): void {
    const id = this.communityId;
    const action = this.pendingAction;
    if (id === null || !action || !this.process || !this.pendingActionAllowed) return;
    const processId = this.process.process.id;
    const current = this.generation;
    this.busy = true;
    this.error = '';
    this.notice = '';
    const onError = (error: { error?: { message?: string }; status?: number }) => {
      if (current !== this.generation) return;
      this.busy = false;
      this.pendingAction = null;
      this.error = this.lifecycleError(error);
    };
    const replace = (updated: RecruitmentProcess, notice: string) => {
      if (current !== this.generation || !this.process) return;
      this.busy = false;
      this.pendingAction = null;
      this.process.process = updated;
      this.processes = this.processes.map(item => item.id === updated.id ? updated : item);
      this.resetPublishedConfiguration();
      if (updated.status !== 'DRAFT') this.loadPublishedConfiguration();
      this.notice = notice;
    };
    const leave = (notice: string, remove: boolean) => {
      if (current !== this.generation) return;
      this.busy = false;
      this.pendingAction = null;
      if (remove) this.processes = this.processes.filter(item => item.id !== processId);
      this.generation++;
      this.process = null;
      this.activeProcessId = null;
      this.resetPublishedConfiguration();
      this.publicationCheck = null;
      this.notice = notice;
    };
    if (action === 'cancel') {
      this.recruitment.cancelProcess(id, processId).pipe(takeUntil(this.destroyed$)).subscribe({
        next: updated => replace(updated, 'Processo cancelado. Candidaturas em andamento foram preservadas.'), error: onError });
    } else if (action === 'close') {
      this.recruitment.closeEnrollment(id, processId).pipe(takeUntil(this.destroyed$)).subscribe({
        next: () => {
          if (current !== this.generation || !this.process) return;
          this.process.process = {...this.process.process, enrollmentStatus: 'CLOSED', visibility: 'PRIVATE',
            draftRevision: this.process.process.draftRevision + 1};
          this.processes = this.processes.map(item => item.id === processId ? this.process!.process : item);
          this.busy = false;
          this.pendingAction = null;
          this.resetPublishedConfiguration();
          this.loadPublishedConfiguration();
          this.notice = 'Inscrições encerradas. Você pode reabri-las com um novo prazo.';
        }, error: onError });
    } else if (action === 'archive') {
      this.recruitment.archiveProcess(id, processId).pipe(takeUntil(this.destroyed$)).subscribe({
        next: updated => {
          this.processes = this.processes.map(item => item.id === updated.id ? updated : item);
          leave('Processo arquivado. Use "Mostrar arquivados" para consultá-lo.', false);
        }, error: onError });
    } else {
      this.recruitment.deleteProcess(id, processId).pipe(takeUntil(this.destroyed$)).subscribe({
        next: () => leave('Rascunho excluído.', true), error: onError });
    }
  }

  get canPurgeProcess(): boolean {
    return this.isCommunityAdmin && this.canManage && !!this.process && !this.busy && !this.loading
      && !this.stageScreenActive && !this.hasUnsavedConfiguration;
  }

  get purgeReady(): boolean {
    return !!this.process && this.purgePassword.length > 0
      && this.purgeTitle.trim() === this.process.process.title;
  }

  togglePurge(): void {
    if (this.busy) return;
    this.purgeOpen = !this.purgeOpen;
    this.resetPurge();
  }

  private resetPurge(): void {
    this.purgePassword = '';
    this.purgeTitle = '';
    this.purgeError = '';
  }

  confirmPurge(): void {
    const id = this.communityId;
    if (id === null || !this.process || !this.canPurgeProcess || !this.purgeReady) return;
    const processId = this.process.process.id;
    const current = this.generation;
    const password = this.purgePassword;
    const title = this.purgeTitle.trim();
    this.busy = true;
    this.error = '';
    this.notice = '';
    this.purgeError = '';
    this.recruitment.purgeProcess(id, processId, password, title).pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        if (current !== this.generation) return;
        this.busy = false;
        this.purgeOpen = false;
        this.resetPurge();
        this.processes = this.processes.filter(item => item.id !== processId);
        this.generation++;
        this.process = null;
        this.activeProcessId = null;
        this.resetPublishedConfiguration();
        this.publicationCheck = null;
        this.notice = `Processo excluído definitivamente (${result.applicationsRemoved} candidatura(s) removida(s)).`;
      },
      error: error => {
        if (current !== this.generation) return;
        this.busy = false;
        this.purgePassword = '';
        this.purgeError = error?.status === 403 ? (error.error?.message || 'Senha incorreta ou sem permissão.')
          : (error?.error?.message || 'Não foi possível excluir. Nada foi apagado.');
      }
    });
  }

  private lifecycleError(error: { error?: { message?: string }; status?: number }): string {
    if (error.status === 403) return 'Você não tem permissão para esta ação.';
    if (error.status === 404) return 'Processo indisponível nesta Community.';
    return error.error?.message || 'Não foi possível concluir a ação. Recarregue e tente novamente.';
  }

  loadProcesses(): void {
    const id = this.communityId;
    if (id === null) return;
    const requestGeneration = ++this.generation;
    this.loading = true;
    this.recruitment.list(id).pipe(takeUntil(this.destroyed$)).subscribe({
      next: processes => {
        if (requestGeneration !== this.generation) return;
        this.processes = processes;
        this.loading = false;
      },
      error: error => {
        if (requestGeneration !== this.generation) return;
        this.loading = false;
        this.error = error?.status === 404
          ? 'O módulo de seleção ainda não está habilitado nesta Community.'
          : 'Não foi possível consultar os processos seletivos.';
      }
    });
  }

  get canImport(): boolean {
    return this.canManage && !this.busy && !this.importing && !this.stageNavigationLocked
      && !this.stageScreenActive && !this.hasUnsavedConfiguration;
  }

  async onImportFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement | null;
    const file = input?.files?.item(0) ?? null;
    if (!file) return;
    this.clearImport();
    this.importFileName = file.name;
    try {
      const result = parseImportFile(await file.text(), file.size);
      if (result.ok) {
        this.importDocument = result.document;
        this.importSummary = result.summary;
      } else {
        this.importError = result.error;
      }
    } catch {
      this.importError = 'Não foi possível ler o arquivo.';
    }
    if (input) input.value = '';
  }

  clearImport(): void {
    this.importDocument = null;
    this.importSummary = null;
    this.importError = '';
    this.importFileName = '';
  }

  confirmImport(): void {
    const id = this.communityId;
    if (id === null || !this.canImport || !this.importDocument) return;
    this.importing = true;
    this.error = '';
    this.notice = '';
    this.importError = '';
    const current = this.generation;
    this.recruitment.importProcess(id, this.importDocument).pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        if (current !== this.generation) return;
        this.importing = false;
        this.clearImport();
        this.processes = [result.process, ...this.processes];
        this.openProcess(result.process.id);
        this.notice = `Rascunho criado com ${result.stageCount} etapa${result.stageCount === 1 ? '' : 's'}. `
          + (result.readyToPublish ? 'Revise antes de publicar.'
            : `Ainda não pode ser publicado: ${result.blockers.join('; ') || 'revise a configuração'}.`);
      },
      error: error => {
        if (current !== this.generation) return;
        this.importing = false;
        this.importError = this.lifecycleError(error);
      }
    });
  }

  /** One click, two files: the JSON model and the guide that explains every field. */
  downloadImportTemplate(): void {
    const id = this.communityId;
    if (id === null || !this.canManage) return;
    this.importError = '';
    forkJoin({ template: this.recruitment.importTemplate(id), guide: this.recruitment.importGuide(id) })
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: ({ template, guide }) => {
          this.saveDownload(JSON.stringify(template, null, 2), 'application/json', 'modelo-processo-seletivo.json');
          this.saveDownload(guide, 'text/markdown', 'guia-importacao-processo-seletivo.md');
        },
        error: error => { this.importError = this.lifecycleError(error); }
      });
  }

  private saveDownload(content: string, type: string, fileName: string): void {
    const url = URL.createObjectURL(new Blob([content], { type: `${type};charset=utf-8` }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }

  importStageLabel(type: string): string {
    return importStageLabel(type);
  }

  createProcess(): void {
    const id = this.communityId;
    if (id === null || !this.canManage || this.stageNavigationLocked || this.stageScreenActive || this.hasUnsavedConfiguration || !this.newTitle.trim()) return;
    this.busy = true;
    this.error = '';
    const current = this.generation;
    this.recruitment.create(id, this.newTitle.trim(), this.newDescription.trim() || null)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: created => {
          if (current !== this.generation) return;
          this.busy = false;
          this.newTitle = '';
          this.newDescription = '';
          this.processes = [created, ...this.processes];
          this.openProcess(created.id);
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.error = this.apiError(error);
        }
      });
  }

  openProcess(processId: number, discardChanges = false): void {
    const id = this.communityId;
    if (id === null || this.stageNavigationLocked || this.stageScreenActive || (!discardChanges && this.hasUnsavedConfiguration)) return;
    this.adminSection = 'configuration';
    this.renaming = false;
    this.pendingAction = null;
    this.resetStageScreen();
    this.process = null;
    this.activeProcessId = processId;
    this.resetPublishedConfiguration();
    this.publicationCheck = null;
    this.confirmPublication = false;
    this.termsText = '';
    this.termsDirty = false;
    this.enrollmentClosesLocal = '';
    this.resetEligibilityOptions();
    this.notice = '';
    this.error = '';
    this.revisionConflict = false;
    const current = ++this.generation;
    this.loading = true;
    this.recruitment.detail(id, processId).pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        if (current !== this.generation) return;
        this.process = result;
        this.loading = false;
        this.loadEligibilityOptions();
        if (result.process.status === 'DRAFT') this.refreshPublicationCheck();
        else this.loadPublishedConfiguration();
      },
      error: error => {
        if (current !== this.generation) return;
        this.error = this.apiError(error);
        this.activeProcessId = null;
        this.loading = false;
      }
    });
  }

  addStage(): void {
    if (!this.showStageCreation || !this.canEdit || this.loading || !this.newStageInternal.trim() || !this.newStagePublic.trim()
        || this.communityId === null || !this.process) return;
    const communityId = this.communityId;
    const processId = this.process.process.id;
    this.busy = true;
    this.error = '';
    const current = this.generation;
    this.recruitment.appendStage(communityId, processId,
      this.newStageInternal.trim(), this.newStagePublic.trim(), this.newStageType,
      this.process.process.draftRevision)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: stage => {
          if (current !== this.generation || !this.process) return;
          this.busy = false;
          this.process.stages.push(stage);
          this.process.process.draftRevision++;
          this.confirmPublication = false;
          this.resetStageScreen();
          this.openStage(stage);
          this.refreshPublicationCheck();
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.error = this.apiError(error);
        }
      });
  }

  openStage(stage: RecruitmentStage, discardChanges = false): void {
    if (!this.canInspectStage || !this.process || this.communityId === null || this.stageNavigationLocked
        || this.stageScreen === 'create' || this.activeStageId === stage.id
        || !this.process.stages.some(item => item.id === stage.id)) return;
    if (this.stageScreen === 'edit' && !discardChanges && this.hasUnsavedStageChanges) {
      this.pendingStageNavigation = {stageId: stage.id};
      return;
    }
    this.pendingStageNavigation = null;
    this.adminSection = 'stages';
    this.stageScreen = 'edit';
    this.activeStageId = stage.id;
    this.railScrollPending = true;
    this.stageBaseline = '';
    const communityId = this.communityId;
    const processId = this.process.process.id;
    const current = ++this.generation;
    this.selectedStage = null;
    this.editorTab = 'general';
    this.expandedQuestion = null;
    this.removeStageId = null;
    this.error = '';
    this.notice = '';
    if (this.process.process.status !== 'DRAFT') {
      // Use metadata from the scoped process response. Never request confidential forms.
      const item = this.process.stages.find(entry => entry.id === stage.id)!;
      this.selectedStage = {
        id: item.id, processId: item.processId, versionId: item.processVersionId,
        position: item.position, internalName: item.internalName, publicName: item.publicName,
        stageType: item.stageType, candidateForm: null, staffForm: null,
        draftRevision: this.process.process.draftRevision
      };
      this.stageBaseline = this.stageSnapshot(this.selectedStage);
      return;
    }
    this.loading = true;
    this.recruitment.definition(communityId, processId, stage.id)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: result => {
          if (current !== this.generation || !this.canManage || this.stageScreen !== 'edit') return;
          this.selectedStage = JSON.parse(JSON.stringify(result)) as RecruitmentStageDefinition;
          this.stageBaseline = this.stageSnapshot(this.selectedStage);
          this.questionSequence = Date.now();
          this.audience = this.supportsCandidateForm ? 'candidate' : 'staff';
          this.loading = false;
        },
        error: error => {
          if (current !== this.generation || !this.canManage || this.stageScreen !== 'edit') return;
          this.loading = false;
          this.resetStageScreen();
          this.error = this.apiError(error);
        }
      });
  }

  setAudience(audience: FormAudience): void { this.selectEditorTab(audience); }

  addQuestion(): void {
    if (!this.canEdit || !this.selectedStage || (this.audience==='candidate' ? !this.supportsCandidateForm : !this.supportsStaffForm)) return;
    const auto = this.audience === 'candidate' && this.isAutomatic;
    const type: RecruitmentQuestionType = auto ? 'SINGLE_CHOICE' : 'LONG_TEXT';
    const question: RecruitmentQuestion = {
      id: this.nextId('question'),
      label: '',
      type,
      required: true,
      options: auto
        ? [{ id: 'a', label: 'Alternativa A' }, { id: 'b', label: 'Alternativa B' }] : [],
      minValue: null,
      maxValue: null,
      points: auto ? 1 : null,
      correctAnswers: auto ? ['a'] : []
    };
    this.ensureForm(this.audience).questions.push(question);
    this.expandedQuestion=question;
  }

  deleteQuestion(index: number): void {
    if (!this.canEdit) return;
    if(this.expandedQuestion===this.activeQuestions[index])this.expandedQuestion=null;
    this.activeQuestions.splice(index, 1);
    if (!this.activeQuestions.length && this.selectedStage) {
      if(this.audience==='candidate')this.selectedStage.candidateForm=null;
      else this.selectedStage.staffForm=null;
    }
  }

  moveQuestion(index: number, delta: number): void {
    const next = index + delta;
    const questions = this.activeQuestions;
    if (!this.canEdit || next < 0 || next >= questions.length) return;
    [questions[index], questions[next]] = [questions[next], questions[index]];
  }

  questionTypeChanged(question: RecruitmentQuestion): void {
    const choice = this.isChoice(question);
    question.options = choice
      ? [{ id: 'a', label: 'Alternativa A' }, { id: 'b', label: 'Alternativa B' }] : [];
    question.minValue = question.type === 'SCALE' ? 1 : null;
    question.maxValue = question.type === 'SCALE' ? 5 : null;
    const auto = this.audience === 'candidate' && this.isAutomatic;
    question.points = auto ? 1 : null;
    question.correctAnswers = auto
      ? [choice ? 'a' : question.type === 'YES_NO' ? 'true' : '1'] : [];
  }

  isChoice(question: RecruitmentQuestion): boolean {
    return question.type === 'SINGLE_CHOICE' || question.type === 'MULTIPLE_CHOICE';
  }

  addOption(question: RecruitmentQuestion): void {
    if (!this.canEdit || question.options.length >= 20) return;
    const existing = new Set(question.options.map(option => option.id));
    let n = 1;
    while (existing.has(`option_${n}`)) n++;
    question.options.push({ id: `option_${n}`, label: '' });
  }

  removeOption(question: RecruitmentQuestion, option: RecruitmentOption): void {
    if (!this.canEdit || question.options.length <= 2) return;
    question.options = question.options.filter(item => item.id !== option.id);
    question.correctAnswers = question.correctAnswers.filter(id => id !== option.id);
  }

  isCorrect(question: RecruitmentQuestion, answer: string): boolean {
    return question.correctAnswers.includes(answer);
  }

  setCorrect(question: RecruitmentQuestion, answer: string, checked: boolean): void {
    if (question.type === 'MULTIPLE_CHOICE') {
      question.correctAnswers = checked
        ? [...new Set([...question.correctAnswers, answer])]
        : question.correctAnswers.filter(value => value !== answer);
    } else {
      question.correctAnswers = checked ? [answer] : [];
    }
  }

  policySaved(revision: number): void {
    if (!this.process || !this.selectedStage) return;
    this.process.process.draftRevision = revision;
    this.selectedStage.draftRevision = revision;
    this.confirmPublication = false;
    this.publicationCheck = null;
    this.notice = 'Política desta etapa salva. Revalide antes de publicar.';
  }

  discardStageChanges(): void {
    if (this.stageNavigationLocked || !this.hasUnsavedStageChanges || !this.process || !this.selectedStage) return;
    const stage = this.process.stages.find(item => item.id === this.selectedStage?.id);
    if (!stage) return;
    // Re-read the persisted definition and child policies instead of reconstructing confidential forms.
    this.activeStageId = null;
    this.openStage(stage, true);
  }

  get canSaveStage(): boolean {
    if (!this.canEdit || this.revisionConflict || this.stageNavigationLocked || !this.selectedStage || this.incompatibleForms.length || this.candidateHasExamScoring) return false;
    if (this.isAutomatic) return !this.examPolicy || this.examPolicy.canSaveCombined;
    return !this.stagePolicy || this.stagePolicy.canSave;
  }

  saveStage(): void {
    if (!this.canSaveStage || this.stageNavigationLocked || this.stageScreen !== 'edit' || !this.selectedStage || !this.process || this.communityId === null) return;
    const communityId = this.communityId;
    const processId = this.process.process.id;
    const stageId = this.selectedStage.id;
    const definition: RecruitmentStageDefinition = JSON.parse(JSON.stringify(this.selectedStage));
    const decision = !this.isAutomatic && this.stagePolicy?.hasUnsavedChanges ? {...this.stagePolicy.policy} : null;
    const attempt = this.isAutomatic ? this.examPolicy?.combinedAttempt() ?? null : null;
    const grade = this.isAutomatic ? this.examPolicy?.combinedGrade() ?? null : null;
    this.busy = true;
    this.error = '';
    this.notice = '';
    const current = this.generation;
    this.recruitment.saveStage(communityId, processId, stageId, {
      expectedRevision: this.process.process.draftRevision,
      internalName: definition.internalName.trim(),
      publicName: definition.publicName.trim(),
      stageType: definition.stageType,
      candidateForm: definition.candidateForm,
      staffForm: definition.staffForm
    }, decision, attempt, grade).pipe(takeUntil(this.destroyed$)).subscribe({
      next: updated => {
        if (current !== this.generation || !this.process) return;
        if (this.canManage && this.stageScreen === 'edit' && this.selectedStage?.id === stageId) {
          this.selectedStage = updated;
          this.expandedQuestion=null;
          this.stageBaseline = this.stageSnapshot(updated);
          if (decision) this.stagePolicy?.markCombinedSaved();
          this.examPolicy?.markCombinedSaved(!!attempt,!!grade);
        }
        this.process.process.draftRevision = updated.draftRevision;
        this.confirmPublication = false;
        this.refreshPublicationCheck();
        const item = this.process.stages.find(stage => stage.id === stageId);
        if (item) {
          item.publicName = updated.publicName;
          item.internalName = updated.internalName;
          item.stageType = updated.stageType;
        }
        this.busy = false;
        this.notice = 'Todas as configurações da etapa foram salvas.';
      },
      error: error => {
        if (current !== this.generation) return;
        this.busy = false;
        this.error = this.apiError(error);
      }
    });
  }

  get canReorderStages(): boolean {
    return this.canEdit && !this.loading && !this.revisionConflict && !this.hasUnsavedConfiguration
      && this.adminSection === 'stages' && this.stageScreen === 'list'
      && this.removeStageId === null && (this.process?.stages.length ?? 0) > 1;
  }

  trackStageById(_index: number, stage: RecruitmentStage): number { return stage.id; }

  dropStage(event: Pick<CdkDragDrop<RecruitmentStage[]>, 'previousIndex' | 'currentIndex' | 'isPointerOverContainer' | 'container' | 'previousContainer'>): void {
    if (!event.isPointerOverContainer || event.container !== event.previousContainer
        || event.container.data !== this.process?.stages) return;
    this.reorderStages(event.previousIndex, event.currentIndex);
  }

  moveStage(index: number, delta: number): void {
    this.reorderStages(index, index + delta);
  }

  private reorderStages(index: number, next: number): void {
    if (!this.canReorderStages || !this.process || this.communityId === null) return;
    const stages = this.process.stages;
    if (!Number.isInteger(index) || !Number.isInteger(next) || index === next
        || index < 0 || index >= stages.length || next < 0 || next >= stages.length) return;
    const ordered = [...stages];
    moveItemInArray(ordered, index, next);
    this.busy = true;
    this.error = '';
    const current = this.generation;
    this.recruitment.reorder(this.communityId, this.process.process.id, ordered.map(stage => stage.id),
        this.process.process.draftRevision)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: updated => {
          if (current !== this.generation || !this.process) return;
          this.process.stages = updated;
          this.process.process.draftRevision++;
          this.confirmPublication = false;
          this.refreshPublicationCheck();
          this.busy = false;
          this.notice = 'Ordem das etapas salva.';
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.error = this.apiError(error);
        }
      });
  }

  deleteStage(stageId: number): void {
    if (!this.canEdit || !this.process || this.communityId === null || this.removeStageId !== stageId) return;
    this.busy = true;
    this.error = '';
    const current = this.generation;
    this.recruitment.removeStage(this.communityId, this.process.process.id, stageId,
        this.process.process.draftRevision)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: () => {
          if (current !== this.generation || !this.process) return;
          this.process.stages = this.process.stages.filter(stage => stage.id !== stageId)
            .map((stage, index) => ({ ...stage, position: index + 1 }));
          if (this.selectedStage?.id === stageId) this.resetStageScreen();
          this.removeStageId = null;
          this.process.process.draftRevision++;
          this.confirmPublication = false;
          this.refreshPublicationCheck();
          this.busy = false;
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.error = this.apiError(error);
        }
      });
  }

  /**
   * Never reload a stale form automatically: it may contain unsaved answers or
   * grading configuration. Clicking this intentionally discards local changes.
   */
  reloadAfterConflict(): void {
    if (!this.revisionConflict || !this.process || this.stageNavigationLocked) return;
    this.resetStageScreen();
    this.openProcess(this.process.process.id, true);
  }

  refreshPublicationCheck(): void {
    if (!this.process || this.communityId === null
        || this.process.process.status !== 'DRAFT') return;
    const id = this.communityId;
    const processId = this.process.process.id;
    const current = this.generation;
    const revision = this.process.process.draftRevision;
    this.recruitment.previewPublication(id, processId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: check => {
          if (current !== this.generation || !this.process
              || this.process.process.id !== processId
              || this.process.process.draftRevision !== revision) return;
          if (check.draftRevision !== revision) {
            this.revisionConflict = true;
            this.error = 'O rascunho foi atualizado por outra pessoa. Recarregue explicitamente antes de publicar.';
            return;
          }
          this.publicationCheck = check;
          this.applyConfiguration(check,true);
          if (this.hasUnsavedConfiguration) this.confirmPublication = false;
        },
        error: error => {
          if (current !== this.generation) return;
          this.publicationCheck = null;
          this.error = this.apiError(error);
        }
      });
  }

  saveConfiguration(): void {
    if (!this.canSaveConfiguration || !this.process || this.communityId === null) return;
    const processId = this.process.process.id;
    const revision = this.process.process.draftRevision;
    const communityId = this.communityId;
    const rules = this.eligibilityChanged || !this.publicationCheck?.configuredEligibility
      ? this.normalizeEligibility(this.eligibility) : null;
    const terms = this.termsText.trim() !== this.termsBaseline ? this.termsText.trim() : null;
    this.busy = true;
    this.error = '';
    this.notice = '';
    const current = this.generation;
    this.recruitment.saveConfiguration(communityId,processId,revision,rules,terms)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: check => {
          if (current !== this.generation || !this.process) return;
          this.process.process.draftRevision = check.draftRevision;
          this.publicationCheck = check;
          this.applyConfiguration(check,false);
          this.confirmPublication = false;
          this.busy = false;
          this.notice = 'Configurações salvas no rascunho.';
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.error = this.apiError(error);
        }
      });
  }

  openEnrollment(): void {
    if (!this.canPublish || this.busy || !this.process || this.communityId === null
        || !this.enrollmentReopenable || !this.enrollmentClosesLocal) return;
    const date = new Date(this.enrollmentClosesLocal);
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now() + 15 * 60 * 1000) {
      this.error = 'Escolha uma data de encerramento pelo menos 15 minutos no futuro.';
      return;
    }
    const current = this.generation;
    const communityId = this.communityId;
    const processId = this.process.process.id;
    this.busy = true;
    this.error = '';
    this.recruitment.openEnrollment(communityId, processId,
      this.process.process.draftRevision, date.toISOString()
    ).pipe(takeUntil(this.destroyed$)).subscribe({
      next: () => {
        if (current !== this.generation || !this.process) return;
        this.resetPublishedConfiguration();
        this.process.process.enrollmentStatus = 'OPEN';
        this.process.process.visibility = 'PUBLIC';
        this.process.process.draftRevision++;
        this.busy = false;
        this.notice = 'Inscrições abertas até o prazo configurado.';
        this.loadPublishedConfiguration();
      },
      error: error => {
        if (current !== this.generation) return;
        this.busy = false;
        this.error = this.apiError(error);
      }
    });
  }

  publishProcess(): void {
    if (!this.canPublish || this.busy || this.hasUnsavedConfiguration || !this.confirmPublication
        || !this.process || this.communityId === null
        || this.process.process.status !== 'DRAFT'
        || !this.publicationCheck?.ready
        || this.publicationCheck.draftRevision !== this.process.process.draftRevision) return;

    const id = this.communityId;
    const processId = this.process.process.id;
    const revision = this.process.process.draftRevision;
    this.busy = true;
    this.error = '';
    const current = this.generation;
    this.recruitment.publishProcess(id, processId, revision)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: published => {
          if (current !== this.generation || !this.process) return;
          Object.assign(this.process.process, {
            status: published.processStatus,
            visibility: published.visibility,
            enrollmentStatus: published.enrollmentStatus,
            draftRevision: published.draftRevision,
            draftVersion: 0
          });
          const item = this.processes.find(p => p.id === processId);
          if (item) Object.assign(item, this.process.process);
          this.resetStageScreen();
          this.publicationCheck = null;
          this.confirmPublication = false;
          this.busy = false;
          this.notice = 'Versão publicada. O processo permanece privado e com inscrições fechadas.';
          this.loadPublishedConfiguration();
        },
        error: error => {
          if (current !== this.generation) return;
          this.busy = false;
          this.confirmPublication = false;
          this.error = this.apiError(error);
        }
      });
  }

  private ensureForm(audience: FormAudience): RecruitmentForm {
    if (!this.selectedStage) return { questions: [] };
    const existing = audience === 'candidate'
      ? this.selectedStage.candidateForm : this.selectedStage.staffForm;
    if (existing) return existing;
    const created: RecruitmentForm = { questions: [] };
    if (audience === 'candidate') this.selectedStage.candidateForm = created;
    else this.selectedStage.staffForm = created;
    return created;
  }

  private nextId(prefix: string): string {
    this.questionSequence++;
    return `${prefix}_${this.questionSequence}`;
  }

  private apiError(error: { error?: { message?: string }; status?: number }): string {
    if (error.status === 403) return 'Você não tem permissão para editar esta seleção.';
    if (error.status === 404) return 'Processo ou etapa indisponível nesta Community.';
    if (error.status === 409) {
      this.revisionConflict = true;
      return 'Rascunho desatualizado ou etapa não editável. Suas alterações locais foram preservadas; recarregue para obter a versão atual.';
    }
    return error.error?.message || 'Não foi possível salvar. Confira perguntas, alternativas e gabaritos.';
  }
}
