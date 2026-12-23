import { of, Subject, throwError } from 'rxjs';
import { RecruitmentExamNotice, RecruitmentExamNoticesService } from '../../../core/services/recruitment-exam-notices.service';
import {
  RecruitmentDecisionDeskService, DecisionQueueItem, DecisionApplicationDetail,
  DecisionStageEvidence, DecisionReceipt, ObjectiveGradeSummary, ObjectiveFinalization
} from '../../../core/services/recruitment-decision-desk.service';
import { RecruitmentDecisionDeskComponent } from './recruitment-decision-desk.component';

describe('RecruitmentDecisionDeskComponent', () => {
  let service:jasmine.SpyObj<RecruitmentDecisionDeskService>;
  let component:RecruitmentDecisionDeskComponent;
  let incidents:jasmine.SpyObj<RecruitmentExamNoticesService>;
  const blockNotice:RecruitmentExamNotice={id:901,applicationId:100,stageId:501,
    attemptId:800,eventType:'BLOCKED',occurredAt:'2026-10-23T14:00:00Z',
    newExpiresAt:null,read:false};


  const applicant:DecisionQueueItem={
    id:100,processId:70,processVersionId:80,candidateUserId:99,
    processTitle:'Colaboradores',internalStatus:'IN_PROGRESS',
    submittedAt:'2026-10-22T11:00:00Z'
  };
  const detail:DecisionApplicationDetail={
    application:applicant,
    candidateAnswers:{why:'Quero ajudar',available:true},
    candidateQuestions:[{id:'why',label:'Por que deseja participar?',type:'LONG_TEXT',options:[]},{id:'available',label:'Tem disponibilidade?',type:'YES_NO',options:[]}],
    stages:[{
      stageId:501,position:1,publicName:'Inscrição',stageType:'APPLICATION',
      internalStatus:'AWAITING_REVIEW',assessmentCount:1,
      policy:{reviewMode:'INDIVIDUAL',decisionMode:'MANUAL',minimumAssessments:1},
      decisionOutcome:null,decisionReason:null,decidedByUserId:null,decidedAt:null
    },{
      stageId:502,position:2,publicName:'Entrevista',stageType:'INTERVIEW',
      internalStatus:'PENDING',assessmentCount:0,
      policy:{reviewMode:'INDIVIDUAL',decisionMode:'MANUAL',minimumAssessments:1},
      decisionOutcome:null,decisionReason:null,decidedByUserId:null,decidedAt:null
    }]
  };
  const evidence:DecisionStageEvidence={
    stage:detail.stages[0],truncated:false,
    staffQuestions:[{id:'communication',label:'Comunicação',type:'SINGLE_CHOICE',options:[{id:'clara',label:'Clara'}]}],
    assessments:[{
      id:900,evaluatorUserId:77,score:82,opinion:'Bom parecer',
      staffAnswers:{communication:'clara'},submittedAt:'2026-10-22T11:30:00Z'
    }]
  };
  const receipt:DecisionReceipt={
    decision:{id:1000,applicationId:100,stageId:501,decidedByUserId:76,
      outcome:'APPROVE',reason:null,decidedAt:'2026-10-22T12:00:00Z'},
    applicationStatus:'IN_PROGRESS',nextStageId:502,nextStageStatus:'AWAITING_REVIEW'
  };

  beforeEach(()=>{
    incidents=jasmine.createSpyObj('RecruitmentExamNoticesService',
      ['candidate','candidateRead','staff','staffRead']);
    incidents.candidate.and.returnValue(of([]));
    incidents.staff.and.returnValue(of([]));
    incidents.candidateRead.and.returnValue(of(void 0));
    incidents.staffRead.and.returnValue(of(void 0));
    service=jasmine.createSpyObj('RecruitmentDecisionDeskService',
      ['queue','detail','evidence','decide','objectiveGrades','finalizeObjective','publishResult','waitlist','promoteWaitlisted','moveWaitlisted','archiveApplication']);
    service.waitlist.and.returnValue(of([]));
    service.queue.and.returnValue(of([applicant]));
    // Fresh fixtures per HTTP response: specs must not mutate shared stage policies.
    service.detail.and.callFake(() =>
      of(JSON.parse(JSON.stringify(detail)) as DecisionApplicationDetail));
    service.evidence.and.callFake(() =>
      of(JSON.parse(JSON.stringify(evidence)) as DecisionStageEvidence));
    service.decide.and.returnValue(of(receipt));
    component=new RecruitmentDecisionDeskComponent(service,incidents);
    component.communityId=11;
    component.processId=70;
    component.ngOnChanges();
  });
  afterEach(()=>component.ngOnDestroy());

  const objectiveDetail:DecisionApplicationDetail={
    ...detail,
    stages:[{...detail.stages[0],internalStatus:'COMPLETED'},
      {...detail.stages[1],stageType:'AUTO_EVALUATION',publicName:'Prova',
        internalStatus:'AWAITING_CANDIDATE'}]
  };
  const objectiveSummary:ObjectiveGradeSummary={
    applicationId:100,stageId:502,policy:{passingPercentage:70,resultStrategy:'LAST'},
    attempts:[],selected:{attemptId:800,earnedPoints:0,possiblePoints:2,
      passingPercentage:70,passed:false,gradedAt:'2026-10-23T15:00:00Z'},
    provisional:true,attemptsUsed:1,maxAttempts:1,finalizationStatus:'READY',integrityBlocked:false
  };

  it('distinguishes system authorship from the decision source and supports older API responses',()=>{
    const stage={...detail.stages[0],decisionOutcome:'APPROVE' as const};
    expect(component.decisionAuthorLabel({...stage,decisionActorType:'SYSTEM'})).toBe('Sistema');
    expect(component.decisionAuthorLabel({...stage,decisionActorType:'HUMAN',decidedByUserId:76,
      decisionSource:'OBJECTIVE_GRADE'})).toBe('Usuário #76');
    expect(component.decisionAuthorLabel({...stage,decidedByUserId:76})).toBe('Usuário #76');
    expect(component.decisionAuthorLabel(stage)).toBe('Autoria não informada');
    expect(component.decisionSourceLabel({...stage,decisionSource:'OBJECTIVE_GRADE'})).toBe('Nota da prova');
    expect(component.decisionSourceLabel({...stage,decisionSource:'VOTE_MAJORITY'})).toBe('Maioria dos votos');
    expect(component.decisionSourceLabel({...stage,decisionSource:'VOTE_TIE_OVERRIDE'})).toBe('Desempate manual');
    expect(component.decisionSourceLabel(stage)).toBeNull();
  });

  it('loads objective grades and requires explicit consolidation, never manual scoring',()=>{
    service.detail.and.returnValue(of(objectiveDetail));
    service.objectiveGrades.and.returnValue(of(objectiveSummary));
    service.finalizeObjective.and.returnValue(of({
      ...receipt,decision:{...receipt.decision,stageId:502,outcome:'REJECT'},
      applicationId:100,stageId:502,selectedAttemptId:800,passed:false,
      selectedPercentage:0,applicationStatus:'AWAITING_PUBLICATION',nextStageId:null,nextStageStatus:null
    } as ObjectiveFinalization));
    component.open(applicant);
    expect(service.objectiveGrades).toHaveBeenCalledOnceWith(11,100,502);
    expect(component.canInspect(objectiveDetail.stages[1])).toBeFalse();
    expect(component.objective?.selected?.earnedPoints).toBe(0);
    expect(component.canFinalizeObjective).toBeTrue();
    component.finalizeObjective();
    expect(service.finalizeObjective).not.toHaveBeenCalled();
    component.objectiveConfirmed=true;
    component.finalizeObjective();
    expect(service.finalizeObjective).toHaveBeenCalledOnceWith(11,100,502,null);
    expect(component.notice).toContain('publicação manual');
  });

  it('asks a person to choose when the exam score falls in the intermediate band',()=>{
    service.detail.and.returnValue(of(objectiveDetail));
    service.objectiveGrades.and.returnValue(of({
      ...objectiveSummary,
      policy:{passingPercentage:70,resultStrategy:'BEST',autoApprovePercentage:90},
      selected:{...objectiveSummary.selected!,earnedPoints:80,possiblePoints:100,passed:true}
    }));
    service.finalizeObjective.and.returnValue(of({
      ...receipt,applicationId:100,stageId:502,selectedAttemptId:800,passed:false,
      selectedPercentage:80,applicationStatus:'AWAITING_PUBLICATION',nextStageId:null,nextStageStatus:null
    } as ObjectiveFinalization));
    component.open(applicant);
    expect(component.objectiveInBand).toBeTrue();
    expect(component.canFinalizeObjective).toBeFalse();
    component.objectiveChoice='REJECT';
    component.objectiveReason='curto';
    expect(component.canFinalizeObjective).toBeFalse();
    component.objectiveReason='Perfil não aderente à vaga';
    expect(component.canFinalizeObjective).toBeTrue();
    component.objectiveConfirmed=true;
    component.finalizeObjective();
    expect(service.finalizeObjective).toHaveBeenCalledOnceWith(11,100,502,
      {outcome:'REJECT',reason:'Perfil não aderente à vaga'});
  });

  it('keeps the exam result while staff evidence of another stage is open',()=>{
    service.detail.and.returnValue(of(objectiveDetail));
    service.objectiveGrades.and.returnValue(of(objectiveSummary));
    component.open(applicant);
    component.openEvidence(objectiveDetail.stages[0]);
    expect(component.objective?.selected?.passed).toBeFalse();
    expect(component.displayStatus(objectiveDetail.stages[1])).toBe('AWAITING_CONSOLIDATION');
  });

  it('prevents closing objective stages with opportunities left',()=>{
    service.detail.and.returnValue(of(objectiveDetail));
    service.objectiveGrades.and.returnValue(of({...objectiveSummary,finalizationStatus:'OPEN'}));
    component.open(applicant);
    component.objectiveConfirmed=true;
    component.finalizeObjective();
    expect(component.canFinalizeObjective).toBeFalse();
    expect(service.finalizeObjective).not.toHaveBeenCalled();
  });

  it('clears private objective scores across Community changes and ignores late responses',()=>{
    const pending=new Subject<ObjectiveGradeSummary>();
    service.detail.and.returnValue(of(objectiveDetail));
    service.objectiveGrades.and.returnValue(pending);
    component.open(applicant);
    component.communityId=12;
    component.processId=71;
    component.ngOnChanges();
    pending.next(objectiveSummary);
    expect(component.objective).toBeNull();
    expect(component.canFinalizeObjective).toBeFalse();
  });

  it('displays process-scoped incident and marks own read receipt',()=>{
    incidents.staff.and.returnValue(of([blockNotice]));
    component.refreshExamNotices();
    expect(component.examNotices.length).toBe(1);
    component.readExamNotice(blockNotice);
    expect(incidents.staffRead).toHaveBeenCalledOnceWith(11,70,901);
    expect(component.examNotices[0].read).toBeTrue();
    component.openExamNotice(blockNotice);
    expect(service.detail).toHaveBeenCalledWith(11,70,100);
  });

  it('does not retain stale notice data after switching Community',()=>{
    const pending=new Subject<RecruitmentExamNotice[]>();
    incidents.staff.and.returnValue(pending);
    component.refreshExamNotices();
    incidents.staff.and.returnValue(of([]));
    component.communityId=12;component.processId=71;component.ngOnChanges();
    pending.next([blockNotice]);
    expect(component.examNotices).toEqual([]);
  });



  it('loads a scoped manager queue and detail, and fetches evidence only when a decision depends on it',()=>{
    expect(service.queue).toHaveBeenCalledOnceWith(11,70,undefined);
    component.open(applicant);
    expect(service.detail).toHaveBeenCalledOnceWith(11,70,100);
    expect(component.candidateAnswerEntries[0].value).toBe('Quero ajudar');
    expect(service.evidence).toHaveBeenCalledOnceWith(11,70,100,501);
    expect(component.nextAction.title).toBe('Aprovar ou reprovar nesta etapa');
    expect(component.steps.map(step=>step.status)).toEqual(['AWAITING_DECISION','PENDING']);
    service.evidence.calls.reset();
    service.detail.and.returnValue(of({...detail,stages:[{...detail.stages[0],
      policy:{...detail.stages[0].policy,minimumAssessments:3}},detail.stages[1]]}));
    component.open(applicant);
    expect(service.evidence).not.toHaveBeenCalled();
    expect(component.nextAction).toEqual({title:'Aguardando pareceres',text:'Faltam 2 pareceres da equipe para liberar a decisão.'});
    expect(component.displayStatus(component.currentStage!)).toBe('AWAITING_ASSESSMENTS');
  });

  it('opens only available stages and displays confidential assessments explicitly',()=>{
    component.open(applicant);
    component.openEvidence(detail.stages[1]);
    expect(service.evidence).toHaveBeenCalledOnceWith(11,70,100,501);
    expect(component.assessmentAnswers(component.evidence!.assessments[0].staffAnswers,component.evidence!)[0].value)
      .toBe('Clara');
    expect(component.canDecide).toBeTrue();
  });

  it('localizes statuses, participant names and frozen questions without exposing raw ids',()=>{
    component.open(applicant);
    expect(component.candidateName({...applicant,candidateName:'Patinha'})).toBe('Patinha');
    expect(component.candidateAnswerEntries).toEqual([{question:'Por que deseja participar?',value:'Quero ajudar'},{question:'Tem disponibilidade?',value:'Sim'}]);
    expect(component.applicationStatusLabel('IN_PROGRESS')).toBe('Em andamento');
    expect(component.stageTypeLabel('APPLICATION')).toBe('Inscrição');
    component.openEvidence(detail.stages[0]);
    expect(component.assessmentAnswers(component.evidence!.assessments[0].staffAnswers,component.evidence!)).toEqual([{question:'Comunicação',value:'Clara'}]);
  });

  it('opens past assessments without losing the decision and ignores late responses',()=>{
    const past={...detail.stages[0],stageId:500,internalStatus:'COMPLETED',decisionOutcome:'APPROVE' as const};
    service.detail.and.returnValue(of({...detail,stages:[past,...detail.stages]}));
    component.open(applicant);
    expect(component.pastStages.map(stage=>stage.stageId)).toEqual([500]);
    const pending=new Subject<DecisionStageEvidence>();
    service.evidence.and.returnValue(pending);
    component.togglePast(past);
    expect(component.past[500].loading).toBeTrue();
    expect(component.canDecide).toBeTrue();
    component.togglePast(past);
    pending.next({...evidence,stage:past});
    expect(component.past[500]).toBeUndefined();
    component.togglePast(past);
    component.close();
    pending.next({...evidence,stage:past});
    expect(component.past).toEqual({});
  });

  it('requires deliberate confirmation and rejection justification',()=>{
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    expect(component.canSubmit).toBeFalse();
    component.outcome='REJECT';
    component.reason='curta';
    expect(component.canSubmit).toBeFalse();
    component.reason='Critérios não atendidos';
    expect(component.canSubmit).toBeTrue();
    component.submit();
    expect(service.decide).toHaveBeenCalledOnceWith(
      11,100,501,'REJECT','Critérios não atendidos');
    expect(component.selected).toBeNull();
    expect(component.evidence).toBeNull();
  });

  it('keeps final status private instead of implying candidate publication',()=>{
    service.decide.and.returnValue(of({...receipt,applicationStatus:'AWAITING_PUBLICATION'}));
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    component.outcome='APPROVE';
    component.submit();
    expect(component.notice).toContain('publicação manual pendente');
    expect(component.evidence).toBeNull();
    expect(component.queue.length).toBe(1);
  });

  it('never offers a decision below the frozen minimum or with automated voting',()=>{
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    component.evidence!.stage.policy={
      reviewMode:'COLLECTIVE',decisionMode:'MANUAL',minimumAssessments:3
    };
    expect(component.canDecide).toBeFalse();
    component.evidence!.stage.policy={
      reviewMode:'COLLECTIVE',decisionMode:'AUTOMATIC_VOTE',minimumAssessments:1
    };
    expect(component.canDecide).toBeFalse();
    component.submit();
    expect(service.decide).not.toHaveBeenCalled();
  });

  it('prevents confirmation when the consolidated evidence is truncated',()=>{
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    component.evidence!.truncated=true;
    component.outcome='APPROVE';
    expect(component.canDecide).toBeFalse();
    expect(component.canSubmit).toBeFalse();
    component.submit();
    expect(service.decide).not.toHaveBeenCalled();
  });

  it('wipes candidate and reviewer private data after closing details',()=>{
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    component.reason='Informação sensível';
    component.close();
    expect(component.selected).toBeNull();
    expect(component.evidence).toBeNull();
    expect(component.reason).toBe('');
    expect(component.candidateAnswerEntries).toEqual([]);
  });

  it('drops stale private responses when the Community changes',()=>{
    const pending=new Subject<DecisionApplicationDetail>();
    service.detail.and.returnValue(pending);
    component.open(applicant);
    component.communityId=12;
    component.processId=71;
    component.ngOnChanges();
    pending.next(detail);
    expect(component.selected).toBeNull();
    expect(component.evidence).toBeNull();
    expect(service.queue).toHaveBeenCalledWith(12,71,undefined);
  });

  it('does not claim success after a concurrent stage conflict',()=>{
    service.decide.and.returnValue(throwError(()=>({status:409})));
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    component.outcome='APPROVE';
    component.submit();
    expect(component.detailError).toContain('Reabra');
    expect(component.outcome).toBeNull();
    expect(component.selected).not.toBeNull();
  });

  it('clears the manager-only content when component access is destroyed',()=>{
    component.open(applicant);
    component.openEvidence(detail.stages[0]);
    component.ngOnDestroy();
    expect(component.selected).toBeNull();
    expect(component.evidence).toBeNull();
    expect(component.queue).toEqual([]);
  });

  it('opens only the focused case and limits a decider to its stage',()=>{
    service.detail.and.returnValue(of(detail));
    component.communityId=11;
    component.processId=70;
    component.focusApplicationId=100;
    component.focusStageId=501;
    component.limitedAccess=true;
    service.queue.calls.reset();
    incidents.staff.calls.reset();
    component.ngOnChanges();
    expect(service.queue).not.toHaveBeenCalled();
    expect(incidents.staff).not.toHaveBeenCalled();
    expect(component.selected).toEqual(detail);
    expect(component.canInspect(detail.stages[0])).toBeTrue();
    expect(component.canInspect({...detail.stages[1],internalStatus:'COMPLETED'})).toBeFalse();
    const exam={...detail.stages[0],stageType:'AUTO_EVALUATION',internalStatus:'AWAITING_CANDIDATE'};
    expect(component.canInspectObjective(exam)).toBeTrue();
    expect(component.canInspectObjective({...exam,stageId:999})).toBeFalse();
  });

  it('treats an application ended by a blocked exam as rejected even after earlier approvals',()=>{
    const stage=detail.stages[0];
    component.selected={...detail,application:{...detail.application,internalStatus:'AWAITING_PUBLICATION'},
      stages:[{...stage,internalStatus:'COMPLETED',decisionOutcome:'APPROVE'},
        {...stage,stageId:999,stageType:'AUTO_EVALUATION',internalStatus:'BLOCKED',decisionOutcome:null}]};
    expect(component.pendingResult).toBe('REJECTED');
    expect(component.endedByBlockedExam).toBeTrue();
    component.selected={...component.selected,stages:[{...stage,internalStatus:'COMPLETED',decisionOutcome:'APPROVE'}]};
    expect(component.pendingResult).toBe('APPROVED');
    expect(component.endedByBlockedExam).toBeFalse();
  });

  it('publishes the recorded result only after an explicit confirmation',()=>{
    const awaiting:DecisionApplicationDetail={
      ...detail,application:{...detail.application,internalStatus:'AWAITING_PUBLICATION'},
      stages:[{...detail.stages[0],internalStatus:'COMPLETED',decisionOutcome:'APPROVE'},
        {...detail.stages[1],internalStatus:'BLOCKED',decisionOutcome:'REJECT'}]
    };
    service.detail.and.returnValue(of(awaiting));
    service.publishResult.and.returnValue(of({applicationId:100,status:'REJECTED'}));
    component.open(applicant);
    expect(component.pendingResult).toBe('REJECTED');
    component.publishResult();
    expect(service.publishResult).not.toHaveBeenCalled();
    component.publicationConfirmed=true;
    component.publishResult();
    expect(service.publishResult).toHaveBeenCalledOnceWith(11,70,100,null);
    expect(component.notice).toContain('reprovado');
  });

  it('offers no publication unless the application awaits it',()=>{
    component.open(applicant);
    expect(component.pendingResult).toBeNull();
    component.publicationConfirmed=true;
    component.publishResult();
    expect(service.publishResult).not.toHaveBeenCalled();
  });

  it('publishes an approval as waitlisted when the manager chooses so',()=>{
    const awaiting:DecisionApplicationDetail={
      ...detail,application:{...detail.application,internalStatus:'AWAITING_PUBLICATION'},
      stages:detail.stages.map(x=>({...x,internalStatus:'COMPLETED' as const,decisionOutcome:'APPROVE' as const}))
    };
    service.detail.and.returnValue(of(awaiting));
    service.publishResult.and.returnValue(of({applicationId:100,status:'WAITLISTED'}));
    component.open(applicant);
    expect(component.pendingResult).toBe('APPROVED');
    component.publicationChoice='WAITLISTED';
    component.publicationConfirmed=true;
    component.publishResult();
    expect(service.publishResult).toHaveBeenCalledOnceWith(11,70,100,'WAITLISTED');
    expect(component.notice).toContain('lista de espera');
  });

  it('promotes and reorders waitlist entries through the API',()=>{
    const entry={applicationId:100,candidateUserId:5,candidateName:'A',position:1,waitingSince:null};
    service.promoteWaitlisted.and.returnValue(of({}));
    service.moveWaitlisted.and.returnValue(of({}));
    component.moveWaitlisted(entry,'DOWN');
    expect(service.moveWaitlisted).toHaveBeenCalledOnceWith(11,70,100,'DOWN');
    component.promoteWaitlisted(entry);
    expect(service.promoteWaitlisted).toHaveBeenCalledOnceWith(11,70,100);
    expect(component.notice).toContain('lista de espera');
  });

  it('archives only a rejected application and only after confirmation',()=>{
    service.archiveApplication.and.returnValue(of({}));
    component.open(applicant);
    component.archiveConfirmed=true;
    component.archiveSelected();
    expect(service.archiveApplication).not.toHaveBeenCalled();
    service.detail.and.returnValue(of({...detail,application:{...detail.application,internalStatus:'REJECTED'}}));
    component.open(applicant);
    component.archiveSelected();
    expect(service.archiveApplication).not.toHaveBeenCalled();
    component.archiveConfirmed=true;
    component.archiveSelected();
    expect(service.archiveApplication).toHaveBeenCalledOnceWith(11,70,100);
    expect(component.notice).toContain('arquivada');
  });
});
