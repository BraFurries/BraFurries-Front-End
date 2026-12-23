import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CommunityContextService, CommunityContextState } from '../../../core/services/community-context.service';
import {
  RecruitmentCandidatesService, CandidateApplicationForm
} from '../../../core/services/recruitment-candidates.service';
import { InscricoesComponent } from './inscricoes.component';
import { OwnRecruitmentApplication, RecruitmentTrackingService } from '../../../core/services/recruitment-tracking.service';

describe('InscricoesComponent', () => {
  let subject: BehaviorSubject<CommunityContextState>;
  let api: jasmine.SpyObj<RecruitmentCandidatesService>;
  let tracking: jasmine.SpyObj<RecruitmentTrackingService>;
  let component: InscricoesComponent;

  const process = { id: 70, title: 'Staff', description: 'Seleção',
    enrollmentEndsAt: '2026-11-10T22:00:00Z' };
  const application: CandidateApplicationForm = {
    process, publishedVersionId: 71, firstStageId: 72,
    form: { questions: [
      { id: 'motivation', label: 'Motivação', type: 'SHORT_TEXT', required: true,
        options: [], minValue: null, maxValue: null },
      { id: 'skills', label: 'Habilidades', type: 'MULTIPLE_CHOICE', required: true,
        options: [{id:'a',label:'A'},{id:'b',label:'B'}], minValue: null, maxValue: null }
    ]},
    termsText: 'Declaro que li e aceito os termos da seleção BraFurries.',
    termsHash: 'a'.repeat(64), eligible: true, eligibilityBlockers: []
  };
  const state: CommunityContextState = {
    status: 'ready',
    communities: [{
      communityId: 11, name: 'BraFurries', ownedByMe: false, ownerAssigned: true,
      member: true, networks: [{type:'DISCORD', externalId:'753321055682035712',
        name:'BraFurries', active:true}]
    }],
    activeCommunity: {
      communityId: 11, name: 'BraFurries', ownedByMe: false, ownerAssigned: true,
      member: true, networks: [{type:'DISCORD', externalId:'753321055682035712',
        name:'BraFurries', active:true}]
    },
    activeAccess: {
      communityId: 11, owner: false, communityAdmin: false, activeMember: true,
      canManageCommunityAdmins: false, activeRoleIds: [], capabilities: [],
      teamScopes: []
    },
    managedDiscordServers: [], managedServersAvailable: true, errorMessage:''
  };

  beforeEach(() => {
    subject = new BehaviorSubject<CommunityContextState>(state);
    const context = {
      state$: subject.asObservable(),
      canAccessFeature: (_feature: string, next: CommunityContextState) =>
        next.activeAccess?.activeMember === true
    } as CommunityContextService;
    api = jasmine.createSpyObj('RecruitmentCandidatesService', ['list','form','submit']);
    api.list.and.returnValue(of([process]));
    api.form.and.returnValue(of(application));
    api.submit.and.returnValue(of({
      applicationId: 123, publishedVersionId: 71,
      status:'IN_PROGRESS',submittedAt:'2026-10-22T11:00:00Z'
    }));
    tracking = jasmine.createSpyObj('RecruitmentTrackingService',['mine']);
    tracking.mine.and.returnValue(of([{ id: 400, processId: 69, processTitle: 'Seleção encerrada',
      submittedAt: '2026-10-20T11:00:00Z', publicStatus: 'RECEIVED' }]));
    component = new InscricoesComponent(context,api,tracking);
    component.ngOnInit();
  });

  afterEach(() => component.ngOnDestroy());

  it('switches tabs without clearing receipts or reloading the selection', () => {
    component.selectView('applications');
    expect(component.candidateView).toBe('applications');
    component.selectView('selections');
    expect(component.candidateView).toBe('selections');
    expect(component.ownApplications[0].id).toBe(400);
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(tracking.mine).toHaveBeenCalledTimes(1);
  });

  it('refreshes stages, exam and grades together from the applications view', () => {
    const panel = {session: null, busy: false, appealBusy: false, refresh: jasmine.createSpy('refresh')};
    (component as unknown as {examPanels: unknown[]}).examPanels = [panel];
    component.selectView('applications');
    tracking.mine.calls.reset();
    component.refreshView();
    expect(tracking.mine).toHaveBeenCalledTimes(1);
    expect(panel.refresh).toHaveBeenCalledTimes(1);
    panel.busy = true;
    component.refreshView();
    expect(panel.refresh).toHaveBeenCalledTimes(1);
  });

  it('does not switch away from the application form or an active exam', () => {
    component.open(70);
    component.selectView('applications');
    expect(component.candidateView).toBe('selections');
    component.back();
    component.selectView('applications');
    spyOnProperty(component, 'examNavigationLocked', 'get').and.returnValue(true);
    component.selectView('selections');
    expect(component.candidateView).toBe('applications');
  });

  it('does not navigate away while the selected form is loading', () => {
    const delayed = new Subject<CandidateApplicationForm>();
    api.form.and.returnValue(delayed);
    component.open(70);
    component.selectView('applications');
    expect(component.candidateView).toBe('selections');
    delayed.next(application);
    expect(component.selected).not.toBeNull();
  });

  it('resets the selected tab and ignores stale receipts on community access loss', () => {
    component.selectView('applications');
    const delayed = new Subject<OwnRecruitmentApplication[]>();
    tracking.mine.and.returnValue(delayed);
    component.loadReceipts();
    subject.next({...state, activeAccess:{...state.activeAccess!,activeMember:false}});
    delayed.next([{id:401,processId:70,processTitle:'Staff',submittedAt:'2026-10-20T11:00:00Z',publicStatus:'RECEIVED'}]);
    expect(component.candidateView).toBe('selections');
    expect(component.ownApplications).toEqual([]);
  });

  it('keeps a receipt request valid when opening a form in the same community', () => {
    const delayed = new Subject<OwnRecruitmentApplication[]>();
    tracking.mine.and.returnValue(delayed);
    component.loadReceipts();
    component.open(70);
    delayed.next([]);
    expect(component.receiptsLoading).toBeFalse();
    expect(component.ownApplications).toEqual([]);
  });

  it('ignores an older receipt response after a newer request', () => {
    const delayed = new Subject<OwnRecruitmentApplication[]>();
    tracking.mine.and.returnValue(delayed);
    component.loadReceipts();
    tracking.mine.and.returnValue(of([]));
    component.loadReceipts();
    delayed.next([{id:401,processId:70,processTitle:'Staff',submittedAt:'2026-10-20T11:00:00Z',publicStatus:'RECEIVED'}]);
    expect(component.ownApplications).toEqual([]);
  });

  it('shows only open recruitment processes to eligible community members', () => {
    expect(api.list).toHaveBeenCalledOnceWith(11);
    expect(component.processes.map(p=>p.id)).toEqual([70]);
    component.open(70);
    expect(api.form).toHaveBeenCalledOnceWith(11,70);
    expect(component.selected?.form.questions.length).toBe(2);
  });

  it('shows own receipt even when intake is no longer open, without internal result', () => {
    expect(tracking.mine).toHaveBeenCalledOnceWith(11);
    expect(component.ownApplications.map(x => x.publicStatus)).toEqual(['RECEIVED']);
    expect(component.ownApplications[0].processTitle).toBe('Seleção encerrada');
    expect(component.ownApplications[0].id).toBe(400);
  });

  it('hides enrolled processes, keeps the existing application, and blocks reopening the form', () => {
    tracking.mine.and.returnValue(of([
      {id:400,processId:70,processTitle:'Staff',
        submittedAt:'2026-10-20T11:00:00Z',publicStatus:'RECEIVED'}
    ]));
    component.loadReceipts();
    expect(component.ownApplications).toHaveSize(1);
    expect(component.availableProcesses).toEqual([]);
    component.open(70);
    expect(api.form).not.toHaveBeenCalled();
  });

  it('removes a newly submitted process from available cards when the receipt reloads', () => {
    tracking.mine.and.returnValue(of([
      {id:123,processId:70,processTitle:'Staff',
        submittedAt:'2026-10-28T14:00:00Z',publicStatus:'RECEIVED'}
    ]));
    component.open(70);
    component.acceptedTerms=true;
    component.apply();
    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(component.ownApplications[0].id).toBe(123);
    expect(component.availableProcesses).toEqual([]);
  });

  it('requires explicit terms and submits only candidate response values', () => {
    component.open(70);
    component.answers['motivation'] = 'Quero ajudar';
    component.toggleMultiple(application.form.questions[1],'a',true);
    component.apply();
    expect(api.submit).not.toHaveBeenCalled();
    component.acceptedTerms = true;
    component.apply();
    expect(api.submit).toHaveBeenCalledOnceWith(11,70,'a'.repeat(64),{
      motivation:'Quero ajudar',skills:['a']
    });
    expect(component.submitted?.applicationId).toBe(123);
    expect(component.answers).toEqual({});
    expect(tracking.mine).toHaveBeenCalledTimes(2);
  });

  it('never sends a form when server says candidate is ineligible', () => {
    api.form.and.returnValue(of({
      ...application, eligible:false,
      eligibilityBlockers:['Membro VIP obrigatório']
    }));
    component.open(70);
    component.acceptedTerms = true;
    expect(component.canSubmit).toBeFalse();
    component.apply();
    expect(api.submit).not.toHaveBeenCalled();
  });

  it('does not automatically retry a duplicate candidacy', () => {
    api.submit.and.returnValue(throwError(() => ({status:409})));
    component.open(70);
    component.acceptedTerms = true;
    component.apply();
    expect(api.submit).toHaveBeenCalledTimes(1);
    expect(component.error).toContain('já existe uma candidatura');
  });

  it('clears answers on access loss or community switch', () => {
    component.open(70);
    component.answers['motivation'] = 'private';
    subject.next({...state, activeAccess:{...state.activeAccess!,activeMember:false}});
    expect(component.communityId).toBeNull();
    expect(component.answers).toEqual({});
    expect(component.selected).toBeNull();
    expect(component.ownApplications).toEqual([]);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('offers a rejected process again only after the cool-down has passed',()=>{
    component.processes=[{id:70,title:'Staff'} as never];
    component.ownApplications=[{id:401,processId:70,processTitle:'Staff',submittedAt:'2026-10-20T11:00:00Z',
      publicStatus:'REJECTED',reapplyAvailableAt:new Date(Date.now()+86400000).toISOString()}];
    expect(component.availableProcesses.length).toBe(0);
    component.ownApplications=[{...component.ownApplications[0],reapplyAvailableAt:new Date(Date.now()-1000).toISOString()}];
    expect(component.availableProcesses.length).toBe(1);
  });
});
