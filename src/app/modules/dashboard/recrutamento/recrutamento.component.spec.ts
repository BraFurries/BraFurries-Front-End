import { CdkDropList } from '@angular/cdk/drag-drop';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CommunityContextService, CommunityContextState } from '../../../core/services/community-context.service';
import { RecruitmentDraftsService, RecruitmentDraft, RecruitmentStage, RecruitmentStageDefinition } from '../../../core/services/recruitment-drafts.service';
import { RecrutamentoComponent } from './recrutamento.component';
import { recruitmentVersionStatusLabel, recruitmentStageTypeLabel } from './recruitment-labels';

describe('RecrutamentoComponent', () => {
  let state$: BehaviorSubject<CommunityContextState>;
  let service: jasmine.SpyObj<RecruitmentDraftsService>;
  let component: RecrutamentoComponent;

  const process = {
    id: 7, communityId: 10, title: 'Seleção de Staff', description: null,
    status: 'DRAFT', visibility: 'PRIVATE', enrollmentStatus: 'CLOSED', draftVersion: 1, draftRevision: 0
  };
  const stage = {
    id: 100, processId: 7, processVersionId: 30, position: 1,
    internalName: 'Prova', publicName: 'Avaliação', stageType: 'AUTO_EVALUATION' as const
  };
  const draft: RecruitmentDraft = { process, stages: [stage] };
  const definition: RecruitmentStageDefinition = {
    id: 100, processId: 7, versionId: 30, position: 1,
    internalName: 'Prova', publicName: 'Avaliação', stageType: 'AUTO_EVALUATION',
    candidateForm: null, staffForm: null, draftRevision: 0
  };
  const authorized: CommunityContextState = {
    status: 'ready',
    communities: [{
      communityId: 10, name: 'BraFurries', ownedByMe: true, ownerAssigned: true,
      member: true, networks: [{ type: 'DISCORD', externalId: '753321055682035712', name: 'BraFurries', active: true }]
    }],
    activeCommunity: {
      communityId: 10, name: 'BraFurries', ownedByMe: true, ownerAssigned: true,
      member: true, networks: [{ type: 'DISCORD', externalId: '753321055682035712', name: 'BraFurries', active: true }]
    },
    activeAccess: {
      communityId: 10, owner: true, communityAdmin: false, activeMember: true,
      canManageCommunityAdmins: true, activeRoleIds: [],
      capabilities: ['RECRUITMENT_MANAGE_PROCESSES'], teamScopes: []
    },
    managedDiscordServers: [], managedServersAvailable: true, errorMessage: ''
  };

  beforeEach(() => {
    state$ = new BehaviorSubject<CommunityContextState>(authorized);
    const context = {
      state$: state$.asObservable(),
      canAccessFeature: (_feature: string, state: CommunityContextState) =>
        state.activeAccess?.capabilities.some(capability =>
          capability === 'RECRUITMENT_MANAGE_PROCESSES'
          || capability === 'RECRUITMENT_PUBLISH_PROCESSES') === true
    } as CommunityContextService;
    service = jasmine.createSpyObj('RecruitmentDraftsService',
      ['list', 'create', 'detail', 'appendStage', 'definition', 'saveStage', 'reorder', 'removeStage',
        'previewPublication', 'publishedConfiguration', 'eligibilityOptions', 'saveConfiguration', 'configureEligibility', 'configureTerms', 'publishProcess', 'openEnrollment', 'updateProcess', 'cancelProcess', 'archiveProcess', 'deleteProcess', 'purgeProcess', 'closeEnrollment', 'importProcess', 'importTemplate', 'importGuide']);
    service.list.and.returnValue(of([{ ...process }]));
    service.detail.and.returnValue(of({ process: { ...process }, stages: [{ ...stage }] }));
    service.definition.and.returnValue(of(definition));
    service.reorder.and.returnValue(of([stage]));
    service.saveStage.and.returnValue(of({ ...definition, candidateForm: { questions: [] } }));
    service.removeStage.and.returnValue(of(void 0));
    service.previewPublication.and.returnValue(of({
      processId: 7, processVersionId: 30, draftRevision: 0, ready: true,
      stageCount: 1, blockers: [],
      configuredEligibility: { minMembershipDays: 0, requiredRoleMode: 'ANY', requiredRoleIds: [], noActivePunishments: false, punishmentFreeMonths: 0, networkRequirements: [] },
      configuredTermsText: null
    }));
    service.eligibilityOptions.and.returnValue(of({roles:[{id:1,name:'Staff',active:true},{id:2,name:'Coordenador',active:true}],networks:[{networkType:'DISCORD',id:8,name:'Servidor oficial',verifiable:true}]}));
    service.publishedConfiguration.and.returnValue(of({
      processVersionId:30, versionNumber:1, configuredEligibility:{minMembershipDays: 30, requiredRoleMode: 'ANY', requiredRoleIds: [], noActivePunishments: false, punishmentFreeMonths: 0, networkRequirements: []},
      configuredTermsText:'Termos publicados', enrollmentStartsAt:null, enrollmentEndsAt:null
    }));
    service.saveConfiguration.and.returnValue(of({
      processId: 7, processVersionId: 30, draftRevision: 1, ready: true,
      stageCount: 1, blockers: [],
      configuredEligibility: { minMembershipDays: 30, requiredRoleMode: 'ANY', requiredRoleIds: [], noActivePunishments: false, punishmentFreeMonths: 0, networkRequirements: [] },
      configuredTermsText: 'Termos atuais da seleção.'
    }));
    service.configureTerms.and.returnValue(of({
      processId: 7, processVersionId: 30, draftRevision: 1, ready: true,
      stageCount: 1, blockers: [], configuredEligibility: null,
      configuredTermsText: 'Termos de participação da BraFurries.'
    }));
    service.openEnrollment.and.returnValue(of(void 0));
    service.publishProcess.and.returnValue(of({
      processId: 7, versionId: 30, draftRevision: 1,
      processStatus: 'ACTIVE', versionStatus: 'PUBLISHED',
      enrollmentStatus: 'CLOSED', visibility: 'PRIVATE'
    }));
    component = new RecrutamentoComponent(context, service);
    component.ngOnInit();
  });

  afterEach(() => component.ngOnDestroy());

  describe('stage ordering', () => {
    const stages: RecruitmentStage[] = [
      {...stage, id: 101, position: 1, stageType: 'APPLICATION'},
      {...stage, id: 102, position: 2},
      {...stage, id: 103, position: 3},
      {...stage, id: 104, position: 4}
    ];

    beforeEach(() => {
      service.detail.and.returnValue(of({process: {...process}, stages: stages.map(item => ({...item}))}));
      component.openProcess(7);
      component.selectAdminSection('stages');
    });

    function drop(previousIndex: number, currentIndex: number, inside = true): void {
      const container = {data: component.process!.stages} as CdkDropList<RecruitmentStage[]>;
      component.dropStage({previousIndex, currentIndex, isPointerOverContainer: inside, container, previousContainer: container});
    }

    it('moves a stage across multiple positions with one revision-aware request', () => {
      const response = [stages[0], stages[2], stages[3], stages[1]].map((item, i) => ({...item, position: i + 1}));
      const pending = new Subject<RecruitmentStage[]>();
      service.reorder.and.returnValue(pending);
      drop(1, 3);
      expect(service.reorder).toHaveBeenCalledOnceWith(10, 7, [101, 103, 104, 102], 0);
      expect(component.process!.stages.map(item => item.id)).toEqual([101, 102, 103, 104]);
      expect(component.canReorderStages).toBeFalse();
      drop(2, 1);
      expect(service.reorder.calls.count()).toBe(1);
      pending.next(response);
      expect(component.process!.stages.map(item => item.id)).toEqual([101, 103, 104, 102]);
      expect(component.process!.process.draftRevision).toBe(1);
    });

    it('keeps the persisted ordering on failure and blocks stale revisions', () => {
      service.reorder.and.returnValue(throwError(() => ({status: 409})));
      drop(1, 3);
      expect(component.process!.stages.map(item => item.id)).toEqual([101, 102, 103, 104]);
      expect(component.process!.process.draftRevision).toBe(0);
      expect(component.revisionConflict).toBeTrue();
      drop(2, 1);
      expect(service.reorder.calls.count()).toBe(1);
    });

    it('ignores no-op, outside, invalid and unauthorized drops', () => {
      drop(1, 1);
      drop(1, 3, false);
      drop(-1, 3);
      drop(1, 4);
      component.canManage = false;
      drop(1, 3);
      component.canManage = true;
      component.process!.process.status = 'ACTIVE';
      drop(1, 3);
      expect(service.reorder).not.toHaveBeenCalled();
    });

    it('keeps the accessible move buttons on the same ordering path', () => {
      service.reorder.and.returnValue(of([stages[0], stages[2], stages[1], stages[3]]));
      component.moveStage(1, 1);
      expect(service.reorder).toHaveBeenCalledOnceWith(10, 7, [101, 103, 102, 104], 0);
    });
  });

  it('keeps the selected process highlighted while its detail is loading', () => {
    const pending = new Subject<RecruitmentDraft>();
    service.detail.and.returnValue(pending);
    component.openProcess(7);
    expect(component.activeProcessId).toBe(7);
    expect(component.process).toBeNull();
    expect(component.loading).toBeTrue();
    pending.next({process:{...process},stages:[{...stage}]});
    expect(component.activeProcessId).toBe(7);
    expect(component.loading).toBeFalse();
  });

  it('reads published metadata and settings without requesting confidential forms or allowing edits', () => {
    service.detail.and.returnValue(of({process:{...process,status:'ACTIVE'},stages:[{...stage}]}));
    component.openProcess(7);
    expect(component.publishedConfiguration?.configuredEligibility?.minMembershipDays).toBe(30);
    expect(service.publishedConfiguration).toHaveBeenCalledOnceWith(10,7);
    component.openStage(stage);
    expect(component.selectedStage?.id).toBe(100);
    expect(component.selectedStage?.candidateForm).toBeNull();
    expect(component.selectedStage?.staffForm).toBeNull();
    expect(service.definition).not.toHaveBeenCalled();
    component.saveStage();
    expect(service.saveStage).not.toHaveBeenCalled();
  });

  it('ignores old published configuration after switching process', () => {
    const pending = new Subject<import('../../../core/services/recruitment-drafts.service').RecruitmentPublishedConfiguration>();
    service.publishedConfiguration.and.returnValue(pending);
    service.detail.and.returnValue(of({process:{...process,status:'ACTIVE'},stages:[{...stage}]}));
    component.openProcess(7);
    service.detail.and.returnValue(of({process:{...process,id:8},stages:[]}));
    component.openProcess(8);
    pending.next({processVersionId:30,versionNumber:1,configuredEligibility:null,configuredTermsText:'Antigos',enrollmentStartsAt:null,enrollmentEndsAt:null});
    expect(component.publishedConfiguration).toBeNull();
    expect(component.activeProcessId).toBe(8);
  });

  it('loads only scoped process drafts when authorized', () => {
    expect(component.communityId).toBe(10);
    expect(component.processes.map(p => p.id)).toEqual([7]);
    expect(service.list).toHaveBeenCalledOnceWith(10);
    component.openProcess(7);
    expect(service.detail).toHaveBeenCalledOnceWith(10, 7);
    expect(component.process?.process.status).toBe('DRAFT');
  });

  it('exposes management tabs only with management permission', () => {
    component.openProcess(7);
    component.selectAdminSection('decisions');
    expect(component.adminSection).toBe('decisions');
    component.canManage = false;
    component.adminSection = 'configuration';
    expect(component.adminTabs.map(tab => tab.key)).toEqual(['configuration','stages']);
    component.selectAdminSection('decisions');
    expect(component.adminSection).toBe('configuration');
  });

  it('resets the visible administration section when opening a process', () => {
    component.openProcess(7);
    component.adminSection = 'decisions';
    component.openProcess(7);
    expect(component.adminSection).toBe('configuration');
  });

  it('shows the first-stage form automatically only for an empty editable process', () => {
    component.openProcess(7);
    expect(component.showStageCreation).toBeFalse();
    component.process!.stages = [];
    expect(component.showStageCreation).toBeTrue();
    const created = {...stage};
    service.appendStage.and.returnValue(of(created));
    component.newStageInternal = 'Prova';
    component.newStagePublic = 'Avaliação';
    component.addStage();
    expect(service.appendStage).toHaveBeenCalledOnceWith(10,7,'Prova','Avaliação','APPLICATION',0);
    expect(component.stageScreen).toBe('edit');
    expect(component.showStageCreation).toBeFalse();
    component.backToStages();
    expect(component.showStageCreation).toBeFalse();
  });

  it('does not show creation in an empty process without edit authorization', () => {
    component.openProcess(7);
    component.process!.stages = [];
    state$.next({...authorized, activeAccess:{...authorized.activeAccess!, capabilities:['RECRUITMENT_PUBLISH_PROCESSES']}});
    expect(component.showStageCreation).toBeFalse();
    component.newStageInternal = 'Prova';
    component.newStagePublic = 'Avaliação';
    component.addStage();
    expect(service.appendStage).not.toHaveBeenCalled();
  });

  it('keeps the empty-process creation fields after a failed save', () => {
    component.openProcess(7);
    component.process!.stages = [];
    service.appendStage.and.returnValue(throwError(() => ({status:400})));
    component.newStageInternal = 'Prova';
    component.newStagePublic = 'Avaliação';
    component.addStage();
    expect(component.showStageCreation).toBeTrue();
    expect(component.newStageInternal).toBe('Prova');
    expect(component.stageScreen).toBe('list');
  });

  it('opens creation only on demand and resets fields when returning to the list', () => {
    component.openProcess(7);
    expect(component.stageScreen).toBe('list');
    component.startStageCreation();
    expect(component.stageScreen).toBe('create');
    expect(component.adminSection).toBe('stages');
    component.newStageInternal = 'Private draft';
    component.newStagePublic = 'Public draft';
    component.newStageType = 'INTERVIEW';
    component.backToStages();
    expect(component.stageScreen).toBe('list');
    expect(component.newStageInternal).toBe('');
    expect(component.newStagePublic).toBe('');
    expect(component.newStageType).toBe('APPLICATION');
    expect(service.appendStage).not.toHaveBeenCalled();
  });

  it('opens only the created stage and returns to the list on explicit navigation', () => {
    component.openProcess(7);
    const created = {...stage, id:101, position:2};
    service.appendStage.and.returnValue(of(created));
    service.definition.and.returnValue(of({...definition, id:101, position:2, draftRevision:1}));
    component.startStageCreation();
    component.newStageInternal = 'Prova';
    component.newStagePublic = 'Avaliação';
    component.addStage();
    expect(service.appendStage).toHaveBeenCalledOnceWith(10,7,'Prova','Avaliação','APPLICATION',0);
    expect(component.stageScreen).toBe('edit');
    expect(component.selectedStage?.id).toBe(101);
    component.selectAdminSection('decisions');
    expect(component.adminSection).toBe('stages');
    component.backToStages();
    expect(component.stageScreen).toBe('list');
    expect(component.selectedStage).toBeNull();
    expect(component.process?.stages.map(item => item.id)).toEqual([100,101]);
  });

  it('retains creation fields after a failed request and blocks cancellation while saving', () => {
    component.openProcess(7);
    const pending = new Subject<typeof stage>();
    service.appendStage.and.returnValue(pending);
    component.startStageCreation();
    component.newStageInternal = 'Prova';
    component.newStagePublic = 'Avaliação';
    component.addStage();
    component.backToStages();
    expect(component.stageScreen).toBe('create');
    pending.error({status:400});
    expect(component.newStageInternal).toBe('Prova');
    expect(component.newStagePublic).toBe('Avaliação');
    expect(component.stageScreen).toBe('create');
  });

  it('isolates the editor during loading and restores the list on a definition error', () => {
    component.openProcess(7);
    const pending = new Subject<RecruitmentStageDefinition>();
    service.definition.and.returnValue(pending);
    component.openStage(stage);
    expect(component.stageScreen).toBe('edit');
    expect(component.selectedStage).toBeNull();
    component.backToStages();
    expect(component.stageScreen).toBe('edit');
    pending.error({status:404});
    expect(component.stageScreen).toBe('list');
    expect(component.loading).toBeFalse();
  });

  it('clears the editor and ignores a late definition after losing management permission', () => {
    component.openProcess(7);
    const pending = new Subject<RecruitmentStageDefinition>();
    service.definition.and.returnValue(pending);
    component.openStage(stage);
    state$.next({...authorized, activeAccess:{...authorized.activeAccess!, capabilities:['RECRUITMENT_PUBLISH_PROCESSES']}});
    pending.next(definition);
    expect(component.stageScreen).toBe('list');
    expect(component.selectedStage).toBeNull();
    expect(component.loading).toBeFalse();
  });

  it('does not restore a closed editor when a save completes after management access is lost', () => {
    component.openProcess(7);
    component.openStage(stage);
    const pending = new Subject<RecruitmentStageDefinition>();
    service.saveStage.and.returnValue(pending);
    component.saveStage();
    state$.next({...authorized, activeAccess:{...authorized.activeAccess!, capabilities:['RECRUITMENT_PUBLISH_PROCESSES']}});
    state$.next(authorized);
    pending.next(definition);
    expect(component.stageScreen).toBe('list');
    expect(component.selectedStage).toBeNull();
    expect(component.busy).toBeFalse();
  });

  it('localizes every process status and visibility without exposing unknown enum values', () => {
    const statuses = {DRAFT:'Rascunho', SCHEDULED:'Agendado', ACTIVE:'Ativo', PAUSED:'Pausado',
      FINISHED:'Finalizado', CANCELLED:'Cancelado', ARCHIVED:'Arquivado'};
    Object.entries(statuses).forEach(([key,label]) => expect(component.processStatusLabel(key)).toBe(label));
    expect(component.visibilityLabel('PUBLIC')).toBe('Público');
    expect(component.visibilityLabel('UNLISTED')).toBe('Não listado');
    expect(component.visibilityLabel('PRIVATE')).toBe('Privado');
    expect(component.processStatusLabel('FUTURE')).toBe('Situação não reconhecida');
    expect(component.processStatusLabel('toString')).toBe('Situação não reconhecida');
    expect(component.visibilityLabel('FUTURE')).toBe('Visibilidade não reconhecida');
    expect(process.status).toBe('DRAFT');
  });

  it('shares localized labels for reviewer stage and version metadata', () => {
    expect(recruitmentVersionStatusLabel('DRAFT')).toBe('Rascunho');
    expect(recruitmentVersionStatusLabel('PUBLISHED')).toBe('Publicada');
    expect(recruitmentVersionStatusLabel('SUPERSEDED')).toBe('Substituída');
    expect(recruitmentVersionStatusLabel('FUTURE')).toBe('Situação não reconhecida');
    expect(recruitmentStageTypeLabel('ANALYSIS')).toBe('Análise');
    expect(recruitmentStageTypeLabel('FUTURE')).toBe('Tipo não reconhecido');
  });

  it('translates the stage type for display without changing the API value', () => {
    expect(component.stageTypeLabel('ANALYSIS')).toBe('Análise');
    expect(component.stageTypeLabel('AUTO_EVALUATION')).toBe('Avaliação automática');
    expect(stage.stageType).toBe('AUTO_EVALUATION');
  });

  it('switches directly between stages of the same process without reloading the process', () => {
    component.openProcess(7);
    const other = {...stage, id:101, position:2};
    component.process!.stages.push(other);
    component.openStage(stage);
    // Reading an empty form must not count as a change.
    expect(component.activeQuestions).toEqual([]);
    expect(component.hasUnsavedStageChanges).toBeFalse();
    service.definition.and.returnValue(of({...definition, id:101, position:2}));
    component.openStage(other);
    expect(component.activeStageId).toBe(101);
    expect(component.selectedStage?.id).toBe(101);
    expect(component.pendingStageNavigation).toBeNull();
    expect(service.definition).toHaveBeenCalledWith(10,7,101);
    expect(service.detail).toHaveBeenCalledTimes(1);
  });

  it('keeps unsaved edits until switching is explicitly confirmed', () => {
    component.openProcess(7);
    const other = {...stage, id:101, position:2};
    component.process!.stages.push(other);
    component.openStage(stage);
    component.addQuestion();
    component.openStage(other);
    expect(component.pendingStageNavigation?.stageId).toBe(101);
    expect(component.selectedStage?.id).toBe(100);
    expect(service.definition).toHaveBeenCalledTimes(1);
    component.pendingStageNavigation = null;
    expect(component.activeQuestions.length).toBe(1);
    component.openStage(other);
    service.definition.and.returnValue(of({...definition,id:101,position:2}));
    component.confirmStageNavigation();
    expect(component.selectedStage?.id).toBe(101);
    expect(component.pendingStageNavigation).toBeNull();
    expect(component.hasUnsavedStageChanges).toBeFalse();
  });

  it('warns when returning to the list would discard unsaved changes', () => {
    component.openProcess(7);
    component.openStage(stage);
    component.selectedStage!.internalName = 'Alterado';
    component.backToStages();
    expect(component.pendingStageNavigation).toEqual({stageId:null});
    expect(component.stageScreen).toBe('edit');
    component.confirmStageNavigation();
    expect(component.stageScreen).toBe('list');
    expect(component.activeStageId).toBeNull();
  });

  it('blocks stage switching while a save is in flight', () => {
    component.openProcess(7);
    const other = {...stage, id:101, position:2};
    component.process!.stages.push(other);
    component.openStage(stage);
    const pending = new Subject<RecruitmentStageDefinition>();
    service.saveStage.and.returnValue(pending);
    component.saveStage();
    component.openStage(other);
    expect(component.activeStageId).toBe(100);
    expect(service.definition).toHaveBeenCalledTimes(1);
    pending.next(definition);
    expect(component.hasUnsavedStageChanges).toBeFalse();
  });

  it('shows only applicable form tabs, preserving incompatible questions until explicit removal', () => {
    component.openProcess(7);
    component.openStage(stage);
    expect(component.editorTabs.map(tab=>tab.key)).toEqual(['general','policy','candidate']);
    expect(component.selectedStage?.candidateForm).toBeNull();
    component.addQuestion();
    expect(component.activeQuestions[0].type).toBe('SINGLE_CHOICE');
    expect(component.expandedQuestion).toBe(component.activeQuestions[0]);
    component.setAudience('staff');
    expect(component.audience).toBe('candidate');
    expect(component.selectedStage?.staffForm).toBeNull();
    component.changeStageType('ANALYSIS');
    expect(component.editorTabs.map(tab=>tab.key)).toEqual(['general','policy','staff']);
    expect(component.incompatibleForms[0].count).toBe(1);
    expect(component.canSaveStage).toBeFalse();
    component.removeIncompatibleForm('candidate');
    component.setAudience('staff');
    component.addQuestion();
    expect(component.activeQuestions[0].type).toBe('LONG_TEXT');
    component.activeQuestions[0].label='Critério';
    component.selectEditorTab('general');
    component.setAudience('staff');
    expect(component.activeQuestions[0].label).toBe('Critério');
    expect(component.expandedQuestion).toBeNull();
  });

  it('preserves questions when explicitly clearing exam scoring for enrollment', () => {
    component.openProcess(7);
    component.openStage(stage);
    component.addQuestion();
    const question = component.activeQuestions[0];
    question.label = 'Pergunta de inscrição';
    const options = JSON.parse(JSON.stringify(question.options));
    component.changeStageType('APPLICATION');
    expect(component.candidateHasExamScoring).toBeTrue();
    expect(component.canSaveStage).toBeFalse();
    expect(question.correctAnswers).toEqual(['a']);
    component.changeStageType('AUTO_EVALUATION');
    expect(component.candidateHasExamScoring).toBeFalse();
    expect(question.correctAnswers).toEqual(['a']);
    component.changeStageType('APPLICATION');
    component.clearCandidateExamScoring();
    expect(component.candidateHasExamScoring).toBeFalse();
    expect(component.canSaveStage).toBeTrue();
    expect(component.hasUnsavedStageChanges).toBeTrue();
    expect(component.activeQuestions[0]).toBe(question);
    expect(question.label).toBe('Pergunta de inscrição');
    expect(question.options).toEqual(options);
    expect(question.points).toBeNull();
    expect(question.correctAnswers).toEqual([]);
  });

  it('treats removal of an incompatible empty legacy form as a saveable change', () => {
    component.openProcess(7);
    service.definition.and.returnValue(of({...definition,staffForm:{questions:[]}}));
    component.openStage(stage);
    expect(component.hasUnsavedStageChanges).toBeFalse();
    expect(component.incompatibleForms[0].count).toBe(0);
    component.removeIncompatibleForm('staff');
    expect(component.hasUnsavedStageChanges).toBeTrue();
    expect(component.incompatibleForms.length).toBe(0);
  });

  it('preserves unsaved form and only reloads stale editor after explicit action', () => {
    component.openProcess(7);
    component.openStage(stage);
    component.addQuestion();
    const unsaved = component.selectedStage!.candidateForm!.questions;
    expect(unsaved.length).toBe(1);

    const conflict = { status: 409 };
    service.saveStage.and.returnValue(throwError(() => conflict));
    component.saveStage();

    expect(component.revisionConflict).toBeTrue();
    expect(component.selectedStage?.candidateForm?.questions.length).toBe(1);
    expect(service.detail).toHaveBeenCalledTimes(1);

    component.reloadAfterConflict();
    expect(service.detail).toHaveBeenCalledTimes(2);
    expect(component.revisionConflict).toBeFalse();
  });

  it('never loads drafts after losing recruitment capability', () => {
    state$.next({ ...authorized, activeAccess: {
      ...authorized.activeAccess!, capabilities: []
    }});
    expect(component.communityId).toBeNull();
    expect(component.process).toBeNull();
    expect(component.processes).toEqual([]);
    component.createProcess();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('does not overwrite eligibility before the draft configuration has loaded', () => {
    const pending = new Subject<import('../../../core/services/recruitment-drafts.service').RecruitmentPublicationCheck>();
    service.previewPublication.and.returnValue(pending);
    component.openProcess(7);
    expect(component.eligibilityValid).toBeFalse();
    component.saveConfiguration();
    expect(service.saveConfiguration).not.toHaveBeenCalled();
  });

  it('configures scoped roles, punishment history and verified network independently', () => {
    component.openProcess(7);
    component.setRoleRequirementMode('ANY');
    expect(component.eligibilityValid).toBeFalse();
    component.setRoleRequirement(1,true);
    component.setRoleRequirementMode('ALL');
    component.setRoleRequirement(2,true);
    component.setPunishmentPeriodOpen(true);
    component.addNetworkRequirement();
    expect(component.eligibilityValid).toBeTrue();
    expect(component.eligibility.requiredRoleIds).toEqual([1,2]);
    expect(component.eligibility.requiredRoleMode).toBe('ALL');
    expect(component.eligibility.punishmentFreeMonths).toBe(3);
    expect(component.eligibility.networkRequirements).toEqual([{networkType:'DISCORD',networkId:8,minDays:30}]);
    component.setRoleRequirementMode('NONE');
    expect(component.eligibility.requiredRoleIds).toEqual([]);
    expect(component.roleRequirementMode).toBe('NONE');
    expect(component.eligibilityValid).toBeTrue();
  });

  it('saves terms and eligibility together with the current revision', () => {
    component.openProcess(7);
    expect(service.previewPublication).toHaveBeenCalledOnceWith(10, 7);
    component.eligibility.minMembershipDays = 30;
    component.termsText = 'Termos atuais da seleção.';
    component.saveConfiguration();
    expect(service.saveConfiguration).toHaveBeenCalledOnceWith(10, 7, 0, {
      minMembershipDays: 30, requiredRoleMode: 'ANY', requiredRoleIds: [], noActivePunishments: false, punishmentFreeMonths: 0, networkRequirements: []
    },'Termos atuais da seleção.');
    expect(component.hasUnsavedConfiguration).toBeFalse();
    expect(component.process?.process.draftRevision).toBe(1);
  });

  it('keeps an untouched configuration clean and explicitly stages missing defaults', () => {
    service.previewPublication.and.returnValue(of({processId:7,processVersionId:30,draftRevision:0,ready:false,
      stageCount:1,blockers:[],configuredEligibility:null,configuredTermsText:null}));
    component.openProcess(7);
    expect(component.hasUnsavedConfiguration).toBeFalse();
    expect(component.needsInitialEligibility).toBeTrue();
    expect(component.canSaveConfiguration).toBeFalse();
    component.useDefaultEligibility();
    expect(component.hasUnsavedConfiguration).toBeTrue();
    expect(component.canSaveConfiguration).toBeTrue();
    component.discardConfigurationChanges();
    expect(component.hasUnsavedConfiguration).toBeFalse();
    expect(component.canSaveConfiguration).toBeFalse();
  });

  it('discards stage edits without leaving the stage editor', () => {
    component.openProcess(7);
    component.openStage(stage);
    component.selectedStage!.internalName='Alterado';
    expect(component.hasUnsavedStageChanges).toBeTrue();
    component.discardStageChanges();
    expect(component.activeStageId).toBe(stage.id);
    expect(component.selectedStage?.internalName).toBe(definition.internalName);
    expect(component.hasUnsavedStageChanges).toBeFalse();
    expect(service.definition).toHaveBeenCalledTimes(2);
  });

  it('preserves both configuration edits after failure and blocks switching or publishing', () => {
    component.openProcess(7);
    component.eligibility.minMembershipDays = 45;
    component.termsText = 'Novos termos completos da seleção.';
    service.saveConfiguration.and.returnValue(throwError(() => ({status:400})));
    component.saveConfiguration();
    expect(component.eligibility.minMembershipDays).toBe(45);
    expect(component.termsText).toBe('Novos termos completos da seleção.');
    expect(component.hasUnsavedConfiguration).toBeTrue();
    component.openProcess(8);
    expect(service.detail).toHaveBeenCalledTimes(1);
    component.selectAdminSection('stages');
    expect(component.adminSection).toBe('configuration');
    component.discardConfigurationChanges();
    expect(component.hasUnsavedConfiguration).toBeFalse();
    expect(component.eligibility.minMembershipDays).toBe(0);
  });

  it('sends exam policies in the same stage request and marks them saved only after success', () => {
    component.openProcess(7);
    component.openStage(stage);
    const attempt = {maxAttempts:2,timeLimitSeconds:1800,deadlineAt:null,hardDeadline:true,maxFocusLosses:null,blockCopy:false};
    const grade = {passingPercentage:75,resultStrategy:'BEST',scoreVisibility:'PRIVATE',scoreReleaseAt:null};
    const exam = {canSaveCombined:true,combinedAttempt:()=>attempt,combinedGrade:()=>grade,
      markCombinedSaved:jasmine.createSpy('markCombinedSaved'),hasUnsavedChanges:true};
    Object.assign(component,{examPolicy:exam});
    const response = new Subject<RecruitmentStageDefinition>();
    service.saveStage.and.returnValue(response);
    component.saveStage();
    expect(service.saveStage).toHaveBeenCalledOnceWith(10,7,100,jasmine.objectContaining({expectedRevision:0}),null,
      jasmine.objectContaining(attempt),jasmine.objectContaining(grade));
    expect(exam.markCombinedSaved).not.toHaveBeenCalled();
    response.next({...definition,draftRevision:3});
    expect(exam.markCombinedSaved).toHaveBeenCalledOnceWith(true,true);
    expect(component.process?.process.draftRevision).toBe(3);
  });

  it('publishes only after confirmation and leaves intake closed', () => {
    state$.next({ ...authorized, activeAccess: {
      ...authorized.activeAccess!,
      capabilities: ['RECRUITMENT_MANAGE_PROCESSES', 'RECRUITMENT_PUBLISH_PROCESSES']
    }});
    component.openProcess(7);
    component.publishProcess();
    expect(service.publishProcess).not.toHaveBeenCalled();
    component.confirmPublication = true;
    component.publishProcess();
    expect(service.publishProcess).toHaveBeenCalledOnceWith(10, 7, 0);
    expect(component.process?.process.status).toBe('ACTIVE');
    expect(component.process?.process.enrollmentStatus).toBe('CLOSED');
    expect(component.process?.process.visibility).toBe('PRIVATE');
  });

  it('publish-only staff can inspect selection but cannot edit gabaritos', () => {
    state$.next({ ...authorized, activeAccess: {
      ...authorized.activeAccess!, capabilities: ['RECRUITMENT_PUBLISH_PROCESSES']
    }});
    component.openProcess(7);
    expect(component.canManage).toBeFalse();
    expect(component.canPublish).toBeTrue();
    expect(component.canEdit).toBeFalse();
    component.openStage(stage);
    expect(service.definition).not.toHaveBeenCalled();
    component.createProcess();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('submits exact stage permutation without modifying local stages first', () => {
    component.openProcess(7);
    component.selectAdminSection('stages');
    const other = { ...stage, id: 101, position: 2 };
    component.process!.stages = [stage, other];
    service.reorder.and.returnValue(of([{ ...other, position: 1 }, { ...stage, position: 2 }]));
    component.moveStage(0, 1);
    expect(service.reorder).toHaveBeenCalledOnceWith(10, 7, [101, 100], 0);
    expect(component.process?.process.draftRevision).toBe(1);
    expect(component.process?.stages.map(s => s.id)).toEqual([101, 100]);
  });

  describe('process lifecycle', () => {
    const active = {...process, status: 'ACTIVE', visibility: 'PUBLIC', enrollmentStatus: 'OPEN'};
    const open = (value: typeof process) => {
      service.detail.and.returnValue(of({process: {...value}, stages: [{...stage}]}));
      component.openProcess(7);
    };

    it('renames a published process without touching its stages and refreshes the list', () => {
      open(active);
      service.updateProcess.and.returnValue(of({...active, title: 'Novo nome', description: 'Texto'}));
      component.startRename();
      expect(component.renaming).toBeTrue();
      component.renameTitle = '  Novo nome ';
      component.renameDescription = ' Texto ';
      component.saveRename();
      expect(service.updateProcess).toHaveBeenCalledOnceWith(10, 7, 'Novo nome', 'Texto', 0);
      expect(component.process?.process.title).toBe('Novo nome');
      expect(component.processes[0].title).toBe('Novo nome');
      expect(component.renaming).toBeFalse();
    });

    it('refreshes the publication check after renaming a draft because the revision moves', () => {
      open(process);
      service.updateProcess.and.returnValue(of({...process, title: 'Rascunho 2', draftRevision: 1}));
      service.previewPublication.calls.reset();
      component.startRename();
      component.renameTitle = 'Rascunho 2';
      component.saveRename();
      expect(component.process?.process.draftRevision).toBe(1);
      expect(service.previewPublication).toHaveBeenCalled();
    });

    it('keeps the form open and shows the server message when renaming fails', () => {
      open(active);
      service.updateProcess.and.returnValue(throwError(() => ({status: 409, error: {message: 'Processo não editável'}})));
      component.startRename();
      component.renameTitle = 'Outro';
      component.saveRename();
      expect(component.error).toBe('Processo não editável');
      expect(component.renaming).toBeTrue();
      expect(component.revisionConflict).toBeFalse();
    });

    it('does not offer lifecycle actions without the manage capability', () => {
      state$.next({...authorized, activeAccess: {...authorized.activeAccess!, capabilities: []}});
      open(active);
      component.startRename();
      expect(component.renaming).toBeFalse();
      expect(component.canCancelProcess).toBeFalse();
      expect(component.canDeleteProcess).toBeFalse();
    });

    it('cancels a published process only after confirmation', () => {
      open(active);
      service.cancelProcess.and.returnValue(of({...active, status: 'CANCELLED', enrollmentStatus: 'CLOSED', visibility: 'PRIVATE'}));
      component.askProcessAction('cancel');
      expect(service.cancelProcess).not.toHaveBeenCalled();
      component.confirmProcessAction();
      expect(service.cancelProcess).toHaveBeenCalledOnceWith(10, 7);
      expect(component.process?.process.status).toBe('CANCELLED');
      expect(component.pendingAction).toBeNull();
    });

    it('offers deletion only for drafts and removes the process from the list', () => {
      open(process);
      expect(component.canDeleteProcess).toBeTrue();
      service.deleteProcess.and.returnValue(of(void 0));
      component.askProcessAction('delete');
      component.confirmProcessAction();
      expect(service.deleteProcess).toHaveBeenCalledOnceWith(10, 7);
      expect(component.processes).toEqual([]);
      expect(component.process).toBeNull();
      expect(component.activeProcessId).toBeNull();
    });

    it('never deletes a published process from the client', () => {
      open(active);
      expect(component.canDeleteProcess).toBeFalse();
      component.askProcessAction('delete');
      component.confirmProcessAction();
      expect(service.deleteProcess).not.toHaveBeenCalled();
    });

    it('purges a published process only with the exact title and a password', () => {
      open(active);
      expect(component.canPurgeProcess).toBeTrue();
      service.purgeProcess.and.returnValue(of({processId: 7, applicationsRemoved: 2}));
      component.confirmPurge();
      expect(service.purgeProcess).not.toHaveBeenCalled();
      component.purgePassword = 'secret';
      component.purgeTitle = 'wrong title';
      expect(component.purgeReady).toBeFalse();
      component.confirmPurge();
      expect(service.purgeProcess).not.toHaveBeenCalled();
      component.purgeTitle = ` ${active.title} `;
      expect(component.purgeReady).toBeTrue();
      component.confirmPurge();
      expect(service.purgeProcess).toHaveBeenCalledOnceWith(10, 7, 'secret', active.title);
      expect(component.processes).toEqual([]);
      expect(component.process).toBeNull();
      expect(component.purgePassword).toBe('');
      expect(component.notice).toContain('excluído definitivamente');
    });

    it('keeps the process and clears the password when the purge is refused', () => {
      open(active);
      service.purgeProcess.and.returnValue(throwError(() => ({status: 403, error: {message: 'Senha incorreta'}})));
      component.purgePassword = 'bad';
      component.purgeTitle = active.title;
      component.confirmPurge();
      expect(component.process).not.toBeNull();
      expect(component.purgeError).toBe('Senha incorreta');
      expect(component.purgePassword).toBe('');
      expect(component.busy).toBeFalse();
    });

    it('does not offer the purge to a manager who is not owner or admin', () => {
      state$.next({...authorized, activeAccess: {...authorized.activeAccess!, owner: false, communityAdmin: false}});
      open(active);
      expect(component.canPurgeProcess).toBeFalse();
      component.purgePassword = 'secret';
      component.purgeTitle = active.title;
      component.confirmPurge();
      expect(service.purgeProcess).not.toHaveBeenCalled();
    });

    it('archives, hides the process from the default list and shows it on demand', () => {
      open({...active, enrollmentStatus: 'CLOSED'});
      service.archiveProcess.and.returnValue(of({...active, status: 'ARCHIVED', enrollmentStatus: 'CLOSED', visibility: 'PRIVATE'}));
      component.askProcessAction('archive');
      component.confirmProcessAction();
      expect(service.archiveProcess).toHaveBeenCalledOnceWith(10, 7);
      expect(component.process).toBeNull();
      expect(component.visibleProcesses).toEqual([]);
      expect(component.archivedCount).toBe(1);
      component.showArchived = true;
      expect(component.visibleProcesses.length).toBe(1);
    });

    it('surfaces the API reason when archiving is refused and keeps the process open', () => {
      open({...active, enrollmentStatus: 'CLOSED'});
      service.archiveProcess.and.returnValue(throwError(() => ({status: 409, error: {message: 'Há candidaturas aguardando decisão ou publicação'}})));
      component.askProcessAction('archive');
      component.confirmProcessAction();
      expect(component.error).toContain('candidaturas aguardando');
      expect(component.process).not.toBeNull();
      expect(component.pendingAction).toBeNull();
    });

    it('closes enrollment only for publishers and lets the open-enrollment form return', () => {
      open(active);
      expect(component.canCloseEnrollment).toBeFalse();
      state$.next({...authorized, activeAccess: {...authorized.activeAccess!, capabilities: ['RECRUITMENT_MANAGE_PROCESSES', 'RECRUITMENT_PUBLISH_PROCESSES']}});
      expect(component.canCloseEnrollment).toBeTrue();
      service.closeEnrollment.and.returnValue(of(void 0));
      component.askProcessAction('close');
      component.confirmProcessAction();
      expect(service.closeEnrollment).toHaveBeenCalledOnceWith(10, 7);
      expect(component.process?.process.enrollmentStatus).toBe('CLOSED');
      expect(component.process?.process.visibility).toBe('PRIVATE');
    });

    const withDeadline = (endsAt: string | null) => service.publishedConfiguration.and.returnValue(of({
      processVersionId: 30, versionNumber: 1, configuredEligibility: null,
      configuredTermsText: null, enrollmentStartsAt: null, enrollmentEndsAt: endsAt
    }));
    const publisher = () => state$.next({...authorized, activeAccess: {...authorized.activeAccess!,
      capabilities: ['RECRUITMENT_MANAGE_PROCESSES', 'RECRUITMENT_PUBLISH_PROCESSES']}});

    it('treats an enrollment whose deadline passed as closed and allows reopening it', () => {
      publisher();
      withDeadline(new Date(Date.now() - 3600_000).toISOString());
      open(active);
      expect(component.enrollmentExpired).toBeTrue();
      expect(component.canCloseEnrollment).toBeFalse();
      expect(component.enrollmentReopenable).toBeTrue();
      service.openEnrollment.and.returnValue(of(void 0));
      const future = new Date(Date.now() + 2 * 24 * 3600_000);
      const pad = (n: number) => String(n).padStart(2, '0');
      component.enrollmentClosesLocal = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T${pad(future.getHours())}:${pad(future.getMinutes())}`;
      component.openEnrollment();
      expect(service.openEnrollment).toHaveBeenCalledTimes(1);
    });

    it('keeps offering to close while the deadline is still in the future', () => {
      publisher();
      withDeadline(new Date(Date.now() + 3600_000).toISOString());
      open(active);
      expect(component.enrollmentExpired).toBeFalse();
      expect(component.canCloseEnrollment).toBeTrue();
      expect(component.enrollmentReopenable).toBeFalse();
    });

    it('does not keep an archived process selectable when it is already the active one', () => {
      service.list.and.returnValue(of([{...process, status: 'ARCHIVED'}]));
      component.ngOnDestroy();
      component = new RecrutamentoComponent({state$: state$.asObservable(), canAccessFeature: () => true} as unknown as CommunityContextService, service);
      component.ngOnInit();
      expect(component.visibleProcesses).toEqual([]);
      component.activeProcessId = 7;
      expect(component.visibleProcesses.length).toBe(1);
    });
  });

  describe('process import', () => {
    const file = (content: string, name = 'processo.json') => {
      const blob = new File([content], name, { type: 'application/json' });
      const input = { files: { item: () => blob }, value: 'x' } as unknown as HTMLInputElement;
      return { target: input } as unknown as Event;
    };
    const valid = JSON.stringify({
      schema: 'brafurries.recruitment.process', version: 1, process: { title: 'Importado' },
      eligibility: { requiredRoles: ['Staff'] },
      stages: [{ internalName: 'Inscrição', publicName: 'Inscrição', stageType: 'APPLICATION' }]
    });
    const created = { ...process, id: 9, title: 'Importado' };

    it('previews a valid file without calling the API', async () => {
      await component.onImportFileSelected(file(valid));
      expect(component.importSummary?.title).toBe('Importado');
      expect(component.importSummary?.roles).toEqual(['Staff']);
      expect(component.importError).toBe('');
      expect(service.importProcess).not.toHaveBeenCalled();
    });

    it('shows a readable error for an invalid file and keeps no preview', async () => {
      await component.onImportFileSelected(file('{"x":1}'));
      expect(component.importSummary).toBeNull();
      expect(component.importError).toContain('não é um processo seletivo');
    });

    it('imports the parsed document unchanged, opens the new draft and reports blockers', async () => {
      service.importProcess.and.returnValue(of({ process: created, stageCount: 1, readyToPublish: false, blockers: ['Falta etapa'] }));
      service.detail.and.returnValue(of({ process: { ...created }, stages: [] }));
      await component.onImportFileSelected(file(valid));
      component.confirmImport();
      expect(service.importProcess).toHaveBeenCalledOnceWith(10, JSON.parse(valid));
      expect(component.processes[0].id).toBe(9);
      expect(component.importSummary).toBeNull();
      expect(component.notice).toContain('1 etapa');
      expect(component.notice).toContain('Falta etapa');
    });

    it('keeps the preview and shows the API reason when the import is refused', async () => {
      service.importProcess.and.returnValue(throwError(() => ({ status: 422, error: { message: 'Não encontrado nesta Community: cargo "Staff"' } })));
      await component.onImportFileSelected(file(valid));
      component.confirmImport();
      expect(component.importError).toContain('cargo "Staff"');
      expect(component.importSummary).not.toBeNull();
      expect(component.importing).toBeFalse();
      expect(component.processes.some(item => item.id === 9)).toBeFalse();
    });

    it('downloads the model and the guide together and reports a failure without a partial download', () => {
      const saved: string[] = [];
      spyOn(component as unknown as { saveDownload: (c: string, t: string, n: string) => void }, 'saveDownload')
        .and.callFake((_c: string, _t: string, name: string) => { saved.push(name); });
      service.importTemplate.and.returnValue(of({ schema: 'brafurries.recruitment.process' }));
      service.importGuide.and.returnValue(of('# Guia'));
      component.downloadImportTemplate();
      expect(saved).toEqual(['modelo-processo-seletivo.json', 'guia-importacao-processo-seletivo.md']);

      saved.length = 0;
      service.importGuide.and.returnValue(throwError(() => ({ status: 500, error: {} })));
      component.downloadImportTemplate();
      expect(saved).toEqual([]);
      expect(component.importError).toContain('Não foi possível');
    });

    it('does not import without the manage capability', async () => {
      state$.next({ ...authorized, activeAccess: { ...authorized.activeAccess!, capabilities: [] } });
      await component.onImportFileSelected(file(valid));
      component.confirmImport();
      expect(service.importProcess).not.toHaveBeenCalled();
    });
  });
});
