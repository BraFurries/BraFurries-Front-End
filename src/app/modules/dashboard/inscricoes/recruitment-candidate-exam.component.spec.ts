import { of, Subject, throwError } from 'rxjs';
import { RecruitmentExamNotice, RecruitmentExamNoticesService } from '../../../core/services/recruitment-exam-notices.service';
import {
  CandidateExam, ExamNumericScore, ExamSession, RecruitmentExamService
} from '../../../core/services/recruitment-exam.service';
import { RecruitmentCandidateExamComponent } from './recruitment-candidate-exam.component';
import { RecruitmentExamReviewService } from '../../../core/services/recruitment-exam-review.service';

describe('RecruitmentCandidateExamComponent',()=>{
  let service:jasmine.SpyObj<RecruitmentExamService>;
  let component:RecruitmentCandidateExamComponent;
  let incidents:jasmine.SpyObj<RecruitmentExamNoticesService>;
  let appeals:jasmine.SpyObj<RecruitmentExamReviewService>;
  const blockNotice={id:901,applicationId:100,stageId:501,attemptId:800,
    eventType:'BLOCKED' as const,occurredAt:'2026-10-23T14:00:00Z',
    newExpiresAt:null,read:false};

  const exam:CandidateExam={applicationId:100,stageId:501,publicName:'Prova objetiva',
    blocked:false,availability:'AVAILABLE',attemptsUsed:0,maxAttempts:1};
  const session:ExamSession={
    attemptId:800,applicationId:100,stageId:501,attemptNumber:1,
    status:'STARTED',expiresAt:new Date(Date.now()+120000).toISOString(),
    serverNow:new Date().toISOString(),
    maxFocusLosses:null,blockCopy:false,focusLosses:0,
    form:{questions:[
      {id:'first',label:'Qual opção?',type:'SINGLE_CHOICE',required:true,
       options:[{id:'a',label:'A'},{id:'b',label:'B'}],minValue:null,maxValue:null}
    ]}
  };
  const score:ExamNumericScore={
    attemptId:800,earnedPoints:8,possiblePoints:10,percentage:80
  };

  beforeEach(()=>{
    appeals=jasmine.createSpyObj('RecruitmentExamReviewService',
      ['candidateAppeal','candidateAppealStatus']);
    appeals.candidateAppealStatus.and.returnValue(throwError(()=>({status:404})));
    appeals.candidateAppeal.and.returnValue(of({
      attemptId:800,applicationId:100,stageId:501,candidateUserId:99,
      reason:'Uma notificação de sistema interrompeu a prova',
      status:'PENDING',requestedAt:'2026-10-27T12:00:00Z',
      reviewedByUserId:null,reviewReason:null,reviewedAt:null
    }));
    incidents=jasmine.createSpyObj('RecruitmentExamNoticesService',
      ['candidate','candidateRead','staff','staffRead']);
    incidents.candidate.and.returnValue(of([]));
    incidents.staff.and.returnValue(of([]));
    incidents.candidateRead.and.returnValue(of(void 0));
    incidents.staffRead.and.returnValue(of(void 0));
    service=jasmine.createSpyObj('RecruitmentExamService',
      ['currentExams','start','submit','ownScores','releasedScores','attemptPolicy',
       'saveAttemptPolicy','gradePolicy','saveGradePolicy','integrityEvent',
        'acknowledgeFocusWarning','draft','saveDraft']);
    service.currentExams.and.returnValue(of([exam]));
    service.releasedScores.and.returnValue(of([]));
    service.ownScores.and.returnValue(throwError(()=>({status:404})));
    service.start.and.returnValue(of(session));
    service.draft.and.returnValue(of({
      attemptId:800,revision:0,savedAt:null,answers:{}
    }));
    service.saveDraft.and.returnValue(of({
      attemptId:800,revision:1,savedAt:new Date().toISOString(),answers:{first:'b'}
    }));
    service.acknowledgeFocusWarning.and.returnValue(of({
      attemptFocusLosses:1,acknowledgedFocusLosses:1
    }));
    service.integrityEvent.and.returnValue(of({
      eventId:'00000000-0000-4000-8000-000000000001',
      status:'STARTED',focusLosses:1,maxFocusLosses:3,blocked:false
    }));
    service.submit.and.returnValue(of({
      attemptId:800,applicationId:100,stageId:501,status:'SUBMITTED',
      submittedAt:new Date().toISOString(),score
    }));
    component=new RecruitmentCandidateExamComponent(service,incidents,appeals);
    component.communityId=11;component.applicationId=100;
    component.ngOnChanges();
  });
  afterEach(()=>component.ngOnDestroy());

  it('shows persisted blocked notices and marks only own notice as read',()=>{
    incidents.candidate.and.returnValue(of([blockNotice]));
    component.refresh();
    expect(component.incidentNotices.length).toBe(1);
    component.markIncidentRead(blockNotice);
    expect(incidents.candidateRead).toHaveBeenCalledOnceWith(11,100,901);
    expect(component.incidentNotices[0].read).toBeTrue();
  });

  it('allows candidate to request review only on an own blocked notice',()=>{
    incidents.candidate.and.returnValue(of([blockNotice]));
    component.refresh();
    expect(appeals.candidateAppealStatus).toHaveBeenCalledWith(11,100,501,800);
    expect(component.canRequestAppeal(blockNotice)).toBeTrue();
    component.selectAppeal(blockNotice);
    component.appealReason='Curta';
    expect(component.canSubmitAppeal).toBeFalse();
    component.appealReason='Uma notificação de sistema interrompeu a prova';
    expect(component.canSubmitAppeal).toBeTrue();
    component.sendAppeal();
    expect(appeals.candidateAppeal).toHaveBeenCalledOnceWith(11,100,501,800,
      'Uma notificação de sistema interrompeu a prova');
    expect(component.appealStatuses[800]).toBe('PENDING');
    expect(component.canRequestAppeal(blockNotice)).toBeFalse();
    expect(component.appealNotice).toContain('registrado');
  });

  it('does not offer a second appeal after an earlier request',()=>{
    incidents.candidate.and.returnValue(of([blockNotice]));
    appeals.candidateAppealStatus.and.returnValue(of({
      attemptId:800,status:'PENDING',requestedAt:'2026-10-27T12:00:00Z'
    }));
    component.refresh();
    expect(component.canRequestAppeal(blockNotice)).toBeFalse();
    component.selectAppeal(blockNotice);
    expect(component.selectedAppeal).toBeNull();
    expect(appeals.candidateAppeal).not.toHaveBeenCalled();
  });

  it('drops late technical appeal status after a Community switch',()=>{
    const pending=new Subject<{
      attemptId:number;status:'PENDING';requestedAt:string
    }>();
    incidents.candidate.and.returnValue(of([blockNotice]));
    appeals.candidateAppealStatus.and.returnValue(pending);
    component.refresh();
    incidents.candidate.and.returnValue(of([]));
    component.communityId=12;
    component.ngOnChanges();
    pending.next({attemptId:800,status:'PENDING',requestedAt:'2026-10-27T12:00:00Z'});
    expect(component.appealStatuses[800]).toBeUndefined();
  });

  it('refreshes server eligibility after a reinstatement notice',()=>{
    service.currentExams.and.returnValue(of([{...exam,blocked:true}]));
    component.refresh();
    expect(component.blocked).toBeTrue();
    service.currentExams.and.returnValue(of([exam]));
    component.refresh();
    expect(component.blocked).toBeFalse();
    expect(component.exam?.stageId).toBe(501);
  });

  it('discards stale incident responses after switching Community',()=>{
    const pending=new Subject<RecruitmentExamNotice[]>();
    incidents.candidate.and.returnValue(pending);
    component.refresh();
    incidents.candidate.and.returnValue(of([]));
    component.communityId=12;component.ngOnChanges();
    pending.next([blockNotice]);
    expect(component.incidentNotices).toEqual([]);
  });



  it('shows a generic 404 message instead of silently hiding the exam section',()=>{
    service.currentExams.and.returnValue(throwError(()=>({status:404})));
    component.refresh();
    expect(component.exam).toBeNull();
    expect(component.error).toContain('Não foi possível confirmar');
    expect(component.error).not.toContain('stage');
  });

  it('discovers only current objective exams from the scoped application',()=>{
    expect(service.currentExams).toHaveBeenCalledOnceWith(11,100);
    expect(component.exam).toEqual(exam);
    expect(component.session).toBeNull();
  });

  it('shows scheduled grades after the exam is complete, without reopening it',()=>{
    service.currentExams.and.returnValue(of([]));
    service.releasedScores.and.returnValue(of([{
      stageId:501,publicName:'Prova objetiva',scores:[score]
    }]));
    component.refresh();
    expect(component.exam).toBeNull();
    expect(component.releasedScores.length).toBe(1);
    expect(component.releasedScores[0].scores[0].percentage).toBe(80);
    expect(service.start).not.toHaveBeenCalled();
  });

  it('computes countdown from server time even when local time is skewed',()=>{
    service.start.and.returnValue(of({
      ...session,
      serverNow:'2026-10-23T00:00:00Z',
      expiresAt:'2026-10-23T00:01:30Z'
    }));
    component.start();
    expect(component.secondsLeft).toBeGreaterThanOrEqual(89);
    expect(component.secondsLeft).toBeLessThanOrEqual(91);
    expect(component.clock).toMatch(/^01:3[01]$/);
  });

  it('recovers a private draft when resuming an attempt',()=>{
    service.draft.and.returnValue(of({
      attemptId:800,revision:4,savedAt:new Date().toISOString(),answers:{first:'b'}
    }));
    component.start();
    expect(service.draft).toHaveBeenCalledOnceWith(11,100,501,800);
    expect(component.answers['first']).toBe('b');
    expect(component.draftRevision).toBe(4);
    expect(component.draftReady).toBeTrue();
  });

  it('sends one CAS draft and preserves the server revision',()=>{
    component.start();
    component.answers['first']='b';
    component.answersChanged();
    expect(component.draftDirty).toBeTrue();
    component.retryDraft();
    expect(service.saveDraft).toHaveBeenCalledOnceWith(11,100,501,800,0,{first:'b'});
    expect(component.draftRevision).toBe(1);
    expect(component.draftDirty).toBeFalse();
  });

  it('never overwrites a newer draft after revision conflict',()=>{
    component.start();
    component.answers['first']='b';
    component.answersChanged();
    service.saveDraft.and.returnValue(throwError(()=>({status:409})));
    component.retryDraft();
    expect(component.draftConflict).toBeTrue();
    expect(component.canSubmit).toBeFalse();
    expect(component.answers['first']).toBe('b');
    component.retryDraft();
    expect(service.saveDraft).toHaveBeenCalledTimes(1);
  });

  it('does not allow edits before a draft has been retrieved',()=>{
    const pending=new Subject<{
      attemptId:number;revision:number;savedAt:string|null;answers:Record<string,unknown>
    }>();
    service.draft.and.returnValue(pending);
    component.start();
    expect(component.draftReady).toBeFalse();
    component.answersChanged();
    expect(component.draftDirty).toBeFalse();
    pending.next({attemptId:800,revision:1,savedAt:null,answers:{first:'a'}});
    expect(component.answers['first']).toBe('a');
    expect(component.draftReady).toBeTrue();
  });

  it('never starts a new attempt when the API reports exhaustion',()=>{
    service.currentExams.and.returnValue(of([{...exam,availability:'EXHAUSTED',attemptsUsed:1}]));
    component.refresh();
    expect(component.canStartOrResume).toBeFalse();
    expect(component.examAvailabilityMessage).toContain('Todas as tentativas');
    component.start();
    expect(service.start).not.toHaveBeenCalled();
  });

  it('refreshes availability after successful submission and prevents a second attempt',()=>{
    component.start();
    component.answers['first']='b';
    component.confirmed=true;
    service.currentExams.and.returnValue(of([{...exam,availability:'EXHAUSTED',attemptsUsed:1}]));
    component.submit();
    expect(service.currentExams).toHaveBeenCalledTimes(2);
    expect(component.canStartOrResume).toBeFalse();
    component.start();
    expect(service.start).toHaveBeenCalledTimes(1);
  });

  it('does not start exam without candidate click',()=>{
    expect(service.start).not.toHaveBeenCalled();
    component.start();
    expect(service.start).toHaveBeenCalledOnceWith(11,100,501);
    expect(component.session?.attemptId).toBe(800);
    expect(component.secondsLeft).toBeGreaterThan(0);
  });

  it('requires complete answers and confirmation for one-time submission',()=>{
    component.start();
    component.confirmed=true;
    expect(component.canSubmit).toBeFalse();
    component.answers['first']='b';
    expect(component.canSubmit).toBeTrue();
    component.submit();
    expect(service.submit).toHaveBeenCalledOnceWith(11,100,501,800,{first:'b'});
    expect(component.session).toBeNull();
    expect(component.answers).toEqual({});
    expect(component.scores).toEqual([score]);
    expect(component.notice).toContain('nota desta prova');
  });

  it('never invents a numeric result in private mode',()=>{
    service.submit.and.returnValue(of({
      attemptId:800,applicationId:100,stageId:501,status:'SUBMITTED',
      submittedAt:new Date().toISOString(),score:null
    }));
    component.start();
    component.answers['first']='a';component.confirmed=true;
    component.submit();
    expect(component.scores).toEqual([]);
    expect(component.notice).toContain('privada');
  });

  it('ignores late examination response after Community switch',()=>{
    const pending=new Subject<ExamSession>();
    service.start.and.returnValue(pending);
    component.start();
    component.communityId=12;
    component.ngOnChanges();
    pending.next(session);
    expect(component.session).toBeNull();
    expect(component.answers).toEqual({});
    expect(component.secondsLeft).toBe(0);
  });

  it('blocks client-side submission when the server deadline is past',()=>{
    // Both from now: the shared session carries the time this file was loaded.
    service.start.and.returnValue(of({...session,serverNow:new Date().toISOString(),expiresAt:
      new Date(Date.now()-10000).toISOString()}));
    component.start();
    component.answers['first']='a';component.confirmed=true;
    expect(component.secondsLeft).toBe(0);
    expect(component.canSubmit).toBeFalse();
    component.submit();
    expect(service.submit).not.toHaveBeenCalled();
  });

  it('ignores a short focus loss before five seconds',()=>{
    jasmine.clock().install();
    try {
      service.start.and.returnValue(of({...session,maxFocusLosses:3}));
      component.start();
      component.noteFocusLoss('WINDOW_BLUR');
      expect(component.focusPhase).toBe('COUNTDOWN');
      jasmine.clock().tick(4999);
      component.onWindowFocus();
      expect(component.focusPhase).toBe('IDLE');
      jasmine.clock().tick(1000);
      expect(component.focusPhase).toBe('IDLE');
      expect(service.integrityEvent).not.toHaveBeenCalled();
      expect(component.session?.focusLosses).toBe(0);
    } finally { jasmine.clock().uninstall(); }
  });

  it('counts just one sustained blur plus hide event after five seconds',()=>{
    jasmine.clock().install();
    try {
      service.start.and.returnValue(of({...session,maxFocusLosses:3}));
      component.start();
      component.noteFocusLoss('WINDOW_BLUR');
      component.noteFocusLoss('TAB_HIDDEN');
      jasmine.clock().tick(4999);
      expect(component.focusPhase).toBe('COUNTDOWN');
      expect(service.integrityEvent).not.toHaveBeenCalled();
      jasmine.clock().tick(1);
      expect(service.integrityEvent).toHaveBeenCalledTimes(1);
      expect(service.integrityEvent.calls.mostRecent().args.slice(0,4))
        .toEqual([11,100,501,800]);
      expect(component.session?.focusLosses).toBe(1);
      expect(component.notice).toContain('1/3');
      component.onWindowFocus();
      expect(service.integrityEvent).toHaveBeenCalledTimes(1);
    } finally { jasmine.clock().uninstall(); }
  });

  it('keeps one focus warning until server acknowledgement',()=>{
    jasmine.clock().install();
    try {
      service.start.and.returnValue(of({...session,maxFocusLosses:3}));
      component.start();
      component.answers['first']='b';component.confirmed=true;
      component.noteFocusLoss('WINDOW_BLUR');
      expect(component.focusPhase).toBe('COUNTDOWN');
      expect(component.canSubmit).toBeFalse();
      component.noteFocusLoss('TAB_HIDDEN');
      jasmine.clock().tick(5000);
      expect(component.focusPhase).toBe('WARNING');
      expect(component.focusWarningRemaining).toBe(2);
      expect(component.canSubmit).toBeFalse();
      expect(service.integrityEvent).toHaveBeenCalledTimes(1);
      component.onWindowFocus();
      component.noteFocusLoss('TAB_HIDDEN');
      jasmine.clock().tick(6000);
      expect(service.integrityEvent).toHaveBeenCalledTimes(1);
      component.acknowledgeFocusWarning();
      expect(service.acknowledgeFocusWarning).toHaveBeenCalledOnceWith(11,100,501,800);
      expect(component.focusPhase).toBe('IDLE');
      expect(component.session?.acknowledgedFocusLosses).toBe(1);
      component.noteFocusLoss('WINDOW_BLUR');
      jasmine.clock().tick(5000);
      expect(service.integrityEvent).toHaveBeenCalledTimes(2);
    } finally { jasmine.clock().uninstall(); }
  });

  it('restores a warning after reloading the attempt',()=>{
    service.start.and.returnValue(of({...session,maxFocusLosses:3,
      focusLosses:2,acknowledgedFocusLosses:1}));
    component.start();
    expect(component.focusPhase).toBe('WARNING');
    expect(component.focusWarningRemaining).toBe(1);
    component.noteFocusLoss('TAB_HIDDEN');
    expect(component.focusPhase).toBe('WARNING');
    expect(service.integrityEvent).not.toHaveBeenCalled();
  });

  it('keeps the modal locked when server acknowledgement fails',()=>{
    service.start.and.returnValue(of({...session,maxFocusLosses:3,
      focusLosses:1,acknowledgedFocusLosses:0}));
    service.acknowledgeFocusWarning.and.returnValue(throwError(()=>({status:503})));
    component.start();
    component.acknowledgeFocusWarning();
    expect(component.focusPhase).toBe('WARNING');
    expect(component.focusWarningError).toContain('Tente novamente');
  });

  it('blocks the exam and clears answers after threshold response',()=>{
    service.start.and.returnValue(of({...session,maxFocusLosses:3,focusLosses:2}));
    service.integrityEvent.and.returnValue(of({
      eventId:'00000000-0000-4000-8000-000000000001',
      status:'BLOCKED',focusLosses:3,maxFocusLosses:3,blocked:true
    }));
    component.start();
    component.answers['first']='a';
    jasmine.clock().install();
    try {
      component.noteFocusLoss('TAB_HIDDEN');
      jasmine.clock().tick(5000);
    } finally { jasmine.clock().uninstall(); }
    expect(component.blocked).toBeTrue();
    expect(component.session).toBeNull();
    expect(component.answers).toEqual({});
    expect(component.canSubmit).toBeFalse();
    expect(component.error).toContain('bloqueada');
  });

  it('stops copy only when policy is enabled',()=>{
    component.start();
    const unrestricted=new Event('copy',{cancelable:true});
    component.preventCopy(unrestricted,'COPY');
    expect(unrestricted.defaultPrevented).toBeFalse();
    expect(service.integrityEvent).not.toHaveBeenCalled();
   });

  it('can log prevented copies without incrementing focus counter',()=>{
    service.start.and.returnValue(of({...session,blockCopy:true,maxFocusLosses:3}));
    service.integrityEvent.and.returnValue(of({
      eventId:'00000000-0000-4000-8000-000000000001',
      status:'STARTED',focusLosses:0,maxFocusLosses:3,blocked:false
    }));
    component.start();
    const copy=new Event('copy',{cancelable:true});
    component.preventCopy(copy,'COPY');
    expect(copy.defaultPrevented).toBeTrue();
    expect(service.integrityEvent).toHaveBeenCalledTimes(1);
    expect(service.integrityEvent.calls.mostRecent().args.slice(-2))
      .toEqual(['COPY_PREVENTED','COPY']);
    expect(component.session?.focusLosses).toBe(0);
  });

  it('does not allow a blocked exam to start after page refresh',()=>{
    service.currentExams.and.returnValue(of([{...exam,blocked:true}]));
    component.refresh();
    expect(component.blocked).toBeTrue();
    component.start();
    expect(service.start).not.toHaveBeenCalled();
  });

  it('preserves answers when submission returns a conflict but never pretends success',()=>{
    service.submit.and.returnValue(throwError(()=>({status:409})));
    component.start();
    component.answers['first']='a';component.confirmed=true;
    component.submit();
    expect(component.answers['first']).toBe('a');
    expect(component.submitted).toBeNull();
    expect(component.confirmed).toBeFalse();
    expect(component.error).toContain('prazo mudou');
  });
});
