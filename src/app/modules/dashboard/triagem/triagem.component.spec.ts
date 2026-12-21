import { BehaviorSubject, of, throwError } from 'rxjs';
import { CommunityContextService, CommunityContextState } from '../../../core/services/community-context.service';
import {
  HistoryStage, RecruitmentTrackingService, ReviewApplication, ReviewQueueItem
} from '../../../core/services/recruitment-tracking.service';
import { TriagemComponent } from './triagem.component';

describe('TriagemComponent', () => {
  let state$: BehaviorSubject<CommunityContextState>;
  let tracking: jasmine.SpyObj<RecruitmentTrackingService>;
  let component: TriagemComponent;

  const state: CommunityContextState = {
    status: 'ready',
    communities: [{
      communityId: 11, name: 'BraFurries', ownedByMe: false, ownerAssigned: true,
      member: true, networks: [{type:'DISCORD',externalId:'753321055682035712',
        name:'BraFurries',active:true}]
    }],
    activeCommunity: {
      communityId: 11, name: 'BraFurries', ownedByMe: false, ownerAssigned: true,
      member: true, networks: [{type:'DISCORD',externalId:'753321055682035712',
        name:'BraFurries',active:true}]
    },
    activeAccess: {
      communityId: 11, owner: false, communityAdmin: false, activeMember: true,
      canManageCommunityAdmins: false, activeRoleIds: [],
      capabilities: ['RECRUITMENT_REVIEW_APPLICATIONS'], teamScopes: []
    },
    managedDiscordServers: [], managedServersAvailable: true, errorMessage:''
  };

  const queueItem: ReviewQueueItem = {
    id: 50, processId: 70, processVersionId: 80,
    candidateUserId: 99, processTitle: 'Staff', internalStatus: 'IN_PROGRESS',
    submittedAt: '2026-10-22T10:00:00Z'
  };
  const details: ReviewApplication = {
    application: queueItem,
    stages: [{
      stageId: 90, position: 1, publicName: 'Inscrição', stageType: 'APPLICATION',
      internalStatus: 'AWAITING_REVIEW', enteredAt: '2026-10-22T10:00:00Z',
      completedAt: null
    }],
    submittedStageId: 90,
    candidateAnswers: { motivation: 'Quero ajudar', availability: ['sáb','dom'] },
    candidateQuestions: [
      {id:'motivation',label:'Por que quer ajudar?',type:'SHORT_TEXT',options:[]},
      {id:'availability',label:'Quais dias?',type:'MULTIPLE_CHOICE',options:[{id:'sáb',label:'Sábado'},{id:'dom',label:'Domingo'}]}
    ]
  };

  beforeEach(() => {
    state$ = new BehaviorSubject<CommunityContextState>(state);
    const context = {
      state$: state$.asObservable(),
      canAccessFeature: (_feature: string, current: CommunityContextState) =>
        current.activeAccess?.capabilities.includes('RECRUITMENT_REVIEW_APPLICATIONS') === true
    } as CommunityContextService;
    tracking = jasmine.createSpyObj('RecruitmentTrackingService',
      ['reviewProcesses','queue','reviewDetail','assessmentForm','ownAssessment','submitAssessment','reviewHistory']);
    tracking.reviewHistory.and.returnValue(of([]));
    tracking.reviewProcesses.and.returnValue(of([{ id: 70, title: 'Staff' }]));
    tracking.queue.and.returnValue(of([queueItem]));
    tracking.reviewDetail.and.returnValue(of(details));
    tracking.assessmentForm.and.returnValue(of({questions: []}));
    tracking.ownAssessment.and.returnValue(throwError(() => ({status:404})));
    tracking.submitAssessment.and.returnValue(of({
      id: 6, applicationId: 50, stageId: 90, evaluatorUserId: 77,
      score: 80, opinion: 'Bom', staffAnswers: {}, submittedAt: '2026-10-22T12:00:00Z'
    }));
    component = new TriagemComponent(context, tracking);
    component.ngOnInit();
  });

  afterEach(() => component.ngOnDestroy());

  it('opens the pending stage straight from the reviewer queue', () => {
    component.detail({id: 50}, 90);
    expect(component.assessmentStage?.stageId).toBe(90);
    expect(tracking.assessmentForm).toHaveBeenCalledWith(11, 50, 90);
  });

  it('loads only permitted process and queue in current Community', () => {
    expect(tracking.reviewProcesses).toHaveBeenCalledOnceWith(11);
    expect(tracking.queue).toHaveBeenCalledOnceWith(11,70,undefined);
    expect(component.queue[0].id).toBe(50);
    expect(component.processId).toBe(70);
  });

  it('displays candidate submitted answers as plain values, not decisions', () => {
    component.detail(queueItem);
    expect(tracking.reviewDetail).toHaveBeenCalledOnceWith(11,50);
    expect(component.selected?.stages[0].internalStatus).toBe('AWAITING_REVIEW');
    expect(component.answerEntries).toEqual([
      {question:'Por que quer ajudar?',answer:'Quero ajudar'},
      {question:'Quais dias?',answer:'Sábado, Domingo'}
    ]);
  });

  it('translates statuses and preserves question order, booleans and legacy answers', () => {
    tracking.reviewDetail.and.returnValue(of({...details,
      candidateQuestions:[{id:'consent',label:'Aceita os termos?',type:'CONSENT',options:[]},
        {id:'optional',label:'Observação',type:'SHORT_TEXT',options:[]}],
      candidateAnswers:{consent:true, old:false}
    }));
    component.detail(queueItem);
    expect(component.applicationStatusLabel('IN_PROGRESS')).toBe('Em andamento');
    expect(component.stageStatusLabel('COMPLETED')).toBe('Concluída');
    expect(component.stageStatusLabel('PENDING')).toBe('Pendente');
    expect(component.answerEntries).toEqual([
      {question:'Aceita os termos?',answer:'Sim'},
      {question:'Observação',answer:'Não respondida'},
      {question:'Pergunta indisponível (old)',answer:'Não'}
    ]);
  });

  it('counts completed stages without treating pending, skipped or unknown records as completed', () => {
    expect(component.stageCompletionPercent).toBe(0);
    tracking.reviewDetail.and.returnValue(of({...details,stageProgress:[
      {stageId:90,position:1,publicName:'Inscrição',internalStatus:'COMPLETED'},
      {stageId:91,position:2,publicName:'Análise',internalStatus:'COMPLETED'},
      {stageId:92,position:3,publicName:'Prova',internalStatus:'PENDING'},
      {stageId:93,position:4,publicName:'Entrevista',internalStatus:'SKIPPED'},
      {stageId:94,position:5,publicName:'Decisão',internalStatus:null}
    ]}));
    component.detail(queueItem);
    expect(component.completedStageCount).toBe(2);
    expect(component.stageCompletionPercent).toBe(40);
  });

  it('shows future progress without granting a staff assessment', () => {
    tracking.reviewDetail.and.returnValue(of({...details,stageProgress:[
      {stageId:90,position:1,publicName:'Inscrição',internalStatus:'AWAITING_REVIEW'},
      {stageId:91,position:2,publicName:'Entrevista',internalStatus:'PENDING'}
    ]}));
    component.detail(queueItem);
    expect(component.progressEntries.length).toBe(2);
    expect(component.progressEntries[1].assessment).toBeNull();
    expect(component.progressEntries[0].assessment?.stageId).toBe(90);
    component.openAssessment({...details.stages[0],stageId:91});
    expect(tracking.assessmentForm).not.toHaveBeenCalled();
  });

  it('drops sensitive review content immediately after losing reviewer access', () => {
    component.detail(queueItem);
    state$.next({...state,activeAccess: {
      ...state.activeAccess!, capabilities: ['RECRUITMENT_MANAGE_PROCESSES']
    }});
    expect(component.communityId).toBeNull();
    expect(component.selected).toBeNull();
    expect(component.queue).toEqual([]);
    expect(component.processes).toEqual([]);
  });

  it('opens only assigned review stage form and saves a private opinion', () => {
    component.detail(queueItem);
    component.openAssessment(details.stages[0]);
    expect(tracking.assessmentForm).toHaveBeenCalledOnceWith(11,50,90);
    expect(component.assessmentForm?.questions).toEqual([]);
    component.score = 80;
    component.opinion = 'Bom';
    component.submitAssessment();
    expect(tracking.submitAssessment).toHaveBeenCalledOnceWith(
      11,50,90,{score:80, opinion:'Bom', staffAnswers:{}, verdict:null}
    );
    expect(component.savedAssessment?.opinion).toBe('Bom');
    component.submitAssessment();
    expect(tracking.submitAssessment).toHaveBeenCalledTimes(1);
  });

  it('demands the reviewer verdict when the stage is decided by approvals', () => {
    tracking.assessmentForm.and.returnValue(of({questions:[],decisionInput:'VERDICT'}));
    component.detail(queueItem);
    component.openAssessment(details.stages[0]);
    expect(component.assessmentInputMissing).toBeTrue();
    component.submitAssessment();
    expect(tracking.submitAssessment).not.toHaveBeenCalled();
    component.verdict = 'APPROVE';
    expect(component.assessmentInputMissing).toBeFalse();
    component.submitAssessment();
    expect(tracking.submitAssessment).toHaveBeenCalledOnceWith(
      11,50,90,{score:null, opinion:null, staffAnswers:{}, verdict:'APPROVE'}
    );
  });

  it('demands a score when the stage is decided by score', () => {
    tracking.assessmentForm.and.returnValue(of({questions:[],decisionInput:'SCORE'}));
    component.detail(queueItem);
    component.openAssessment(details.stages[0]);
    expect(component.assessmentInputMissing).toBeTrue();
    component.score = 72;
    expect(component.assessmentInputMissing).toBeFalse();
  });

  it('drops private form, answers and score on Community access revocation', () => {
    component.detail(queueItem);
    component.openAssessment(details.stages[0]);
    component.score = 40;
    component.opinion = 'Confidencial';
    component.staffAnswers['private'] = 'segredo';
    state$.next({...state,activeAccess: {
      ...state.activeAccess!, capabilities: []
    }});
    expect(component.selected).toBeNull();
    expect(component.assessmentForm).toBeNull();
    expect(component.assessmentStage).toBeNull();
    expect(component.savedAssessment).toBeNull();
    expect(component.staffAnswers).toEqual({});
    expect(component.score).toBeNull();
    expect(component.opinion).toBe('');
  });

  it('never offers automatic evaluation as a human assessment', () => {
    component.detail(queueItem);
    const automatic = {...details.stages[0], stageType:'AUTO_EVALUATION'};
    expect(component.canAssess(automatic)).toBeFalse();
    component.openAssessment(automatic);
    expect(tracking.assessmentForm).not.toHaveBeenCalled();
  });

  it('clears sensitive assessment data when closing application detail', () => {
    component.detail(queueItem);
    component.openAssessment(details.stages[0]);
    component.opinion = 'Confidencial';
    component.staffAnswers['private'] = 'sensitive';
    component.closeDetail();
    expect(component.selected).toBeNull();
    expect(component.assessmentForm).toBeNull();
    expect(component.savedAssessment).toBeNull();
    expect(component.staffAnswers).toEqual({});
    expect(component.opinion).toBe('');
  });

  it('does not retry inaccessible candidate details', () => {
    tracking.reviewDetail.and.returnValue(throwError(() => ({status:403})));
    component.detail(queueItem);
    expect(component.selected).toBeNull();
    expect(component.error).toContain('não tem permissão');
    expect(tracking.reviewDetail).toHaveBeenCalledTimes(1);
  });

  describe('stage history', () => {
    const closed: HistoryStage = {
      stageId: 91, position: 2, publicName: 'Entrevista', stageType: 'INTERVIEW',
      internalStatus: 'COMPLETED', content: 'ASSESSMENTS',
      assessments: [{number: 1, score: 8, opinion: 'Boa conversa', staffAnswers: {q1: 'Calmo'},
        submittedAt: '2026-11-01T10:00:00Z'}],
      staffQuestions: [{id: 'q1', label: 'Postura', type: 'SHORT_TEXT', options: []}]
    };

    it('loads the closed-stage history with the case and shows anonymous staff answers', () => {
      tracking.reviewHistory.and.returnValue(of([closed]));
      component.detail(queueItem);
      expect(tracking.reviewHistory).toHaveBeenCalledOnceWith(11, 50);
      expect(component.visibleHistory).toEqual([closed]);
      expect(component.historyAnswers(closed, closed.assessments[0].staffAnswers))
        .toEqual([{question: 'Postura', value: 'Calmo'}]);
    });

    it('keeps the objective exam result without any exam content', () => {
      const exam: HistoryStage = {
        stageId: 90, position: 1, publicName: 'Prova', stageType: 'AUTO_EVALUATION',
        internalStatus: 'COMPLETED', content: 'EXAM_RESULT', assessments: [], staffQuestions: [],
        examResult: {earnedPoints: 8, possiblePoints: 10, correctQuestions: 8, totalQuestions: 10, passed: true}
      };
      tracking.reviewHistory.and.returnValue(of([exam]));
      component.detail(queueItem);
      expect(component.visibleHistory[0].examResult?.passed).toBeTrue();
      expect(component.visibleHistory[0].staffQuestions).toEqual([]);
    });

    it('does not block the review when the history fails and clears it on close', () => {
      tracking.reviewHistory.and.returnValue(throwError(() => ({status: 500})));
      component.detail(queueItem);
      expect(component.selected).not.toBeNull();
      expect(component.historyError).toContain('histórico');
      tracking.reviewHistory.and.returnValue(of([closed]));
      component.detail(queueItem);
      component.closeDetail();
      expect(component.visibleHistory).toEqual([]);
    });

    it('reloads the history after the own assessment is submitted, which can unlock withheld stages', () => {
      const withheld: HistoryStage = {...closed, content: 'WITHHELD_OWN_PENDING', assessments: [], staffQuestions: []};
      tracking.reviewHistory.and.returnValues(of([withheld]), of([closed]));
      component.detail(queueItem, 90);
      expect(component.visibleHistory[0].content).toBe('WITHHELD_OWN_PENDING');
      component.score = 80;
      component.submitAssessment();
      expect(tracking.reviewHistory).toHaveBeenCalledTimes(2);
      expect(component.visibleHistory[0].content).toBe('ASSESSMENTS');
    });
  });
});
