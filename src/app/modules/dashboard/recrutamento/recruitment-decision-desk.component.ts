import { recruitmentAnswerEntries, recruitmentApplicationStatusLabel, recruitmentStageStatusLabel, recruitmentStageTypeLabel,
  recruitmentApplicationStatusClass, recruitmentStageStatusClass } from './recruitment-labels';
import { RecruitmentStageStep } from './recruitment-stage-steps.component';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { Observable, Subject, takeUntil } from 'rxjs';
import { RecruitmentVotingDecision } from '../../../core/services/recruitment-collective-voting.service';
import { RecruitmentExamNotice, RecruitmentExamNoticesService } from '../../../core/services/recruitment-exam-notices.service';
import {
  RecruitmentDecisionDeskService, DecisionQueueItem, DecisionApplicationDetail,
  DecisionStageEvidence, DecisionStageSummary, ObjectiveGradeSummary, WaitlistEntry
} from '../../../core/services/recruitment-decision-desk.service';

/** Manager-only experience; the API enforces capability, membership and decision rules. */
@Component({
  selector:'app-recruitment-decision-desk',
  standalone:false,
  templateUrl:'./recruitment-decision-desk.component.html'
})
export class RecruitmentDecisionDeskComponent implements OnChanges,OnDestroy {
  @Input() communityId: number|null=null;
  @Input() processId: number|null=null;
  /** Focused mode: a single pending case, without the process queue or incidents. */
  @Input() focusApplicationId: number|null=null;
  @Input() focusStageId: number|null=null;
  /** A designated decider without process management: only the focused stage is readable. */
  @Input() limitedAccess=false;
  @Output() readonly closed=new EventEmitter<void>();
  @Output() readonly resolved=new EventEmitter<string>();

  get focused():boolean { return this.focusApplicationId!==null; }

  queue: DecisionQueueItem[]=[];
  examNotices: RecruitmentExamNotice[]=[];

  get unreadExamNoticeCount(): number { return this.examNotices.filter(item => !item.read).length; }
  noticesLoading=false;
  noticesError='';
  selected: DecisionApplicationDetail|null=null;
  evidence: DecisionStageEvidence|null=null;
  /** Exam results by stage, loaded with the case so they show without a click. */
  exams: Record<number,{summary:ObjectiveGradeSummary|null;loading:boolean;error:string}>={};
  closingError='';
  objectiveConfirmed=false;
  publicationConfirmed=false;
  publicationChoice:'APPROVED'|'WAITLISTED'='APPROVED';
  waitlistEntries:WaitlistEntry[]=[];
  waitlistError='';
  archiveConfirmed=false;
  publicationError='';
  objectiveChoice: 'APPROVE'|'REJECT'|null=null;
  objectiveReason='';
  /** Assessments of finished stages, opened one by one from the history. */
  past:Record<number,{data:DecisionStageEvidence|null;loading:boolean;error:string}>={};
  readonly applicationStatusLabel=recruitmentApplicationStatusLabel;
  readonly stageStatusLabel=recruitmentStageStatusLabel;
  readonly stageTypeLabel=recruitmentStageTypeLabel;
  readonly applicationStatusClass=recruitmentApplicationStatusClass;
  readonly stageStatusClass=recruitmentStageStatusClass;

  /** The stage the case is stopped at. Null once the selection ended for this person. */
  get currentStage():DecisionStageSummary|null {
    if (!this.selected || !['IN_PROGRESS','ON_HOLD'].includes(this.selected.application.internalStatus)) return null;
    return this.selected.stages.find(stage=>!['COMPLETED','SKIPPED'].includes(stage.internalStatus)) ?? null;
  }

  get pastStages():DecisionStageSummary[] {
    const current=this.currentStage?.stageId;
    return this.selected?.stages.filter(stage=>stage.stageId!==current && stage.internalStatus!=='PENDING') ?? [];
  }

  get steps():RecruitmentStageStep[] {
    return this.selected?.stages.map(stage=>({stageId:stage.stageId,position:stage.position,
      publicName:stage.publicName,status:this.displayStatus(stage)})) ?? [];
  }

  /** What the person looking at the case has to do now, in one sentence. */
  get nextAction():{title:string;text:string} {
    const stage=this.currentStage;
    if (!stage) return {title:'Nada a fazer agora',text:'A seleção já terminou para esta pessoa.'};
    if (this.selected?.application.internalStatus==='ON_HOLD')
      return {title:'Candidatura em espera',text:'Nenhuma ação está disponível enquanto ela estiver pausada.'};
    if (stage.stageType==='AUTO_EVALUATION') {
      const exam=this.exams[stage.stageId];
      if (this.objectiveInBand && exam?.summary?.finalizationStatus==='READY')
        return {title:'Aprovar ou reprovar na prova',text:'A nota não decide sozinha: escolha o resultado desta etapa.'};
      if (exam?.summary?.finalizationStatus==='READY') return this.closesSelection
        ? {title:'Encerrar a candidatura',text:'A seleção termina aqui para esta pessoa. Ela só vê o resultado quando for publicado.'}
        : {title:'Confirmar o avanço',text:'A pessoa passou na prova. Confirme para liberar a próxima etapa.'};
      if (exam?.loading || exam?.error) return {title:'Prova',text:'O resultado aparece abaixo.'};
      return {title:'Aguardando a prova',text:'A prova ainda não terminou. Nada a fazer por enquanto.'};
    }
    if (stage.internalStatus==='AWAITING_CANDIDATE')
      return {title:'Aguardando a pessoa',text:'A etapa depende de quem se candidatou. Nada a fazer por enquanto.'};
    const missing=stage.policy.minimumAssessments-stage.assessmentCount;
    if (missing>0) return {title:'Aguardando pareceres',
      text:(missing===1?'Falta 1 parecer':'Faltam '+missing+' pareceres')+' da equipe para liberar a decisão.'};
    if (stage.policy.decisionMode==='AUTOMATIC_VOTE')
      return {title:'Encerrar a votação',text:'Confira os votos e confirme o resultado desta etapa.'};
    if (stage.internalStatus==='AWAITING_REVIEW')
      return {title:'Aprovar ou reprovar nesta etapa',text:'Leia os pareceres e as respostas e registre a decisão.'};
    return {title:'Etapa em andamento',text:'Ainda não há decisão a tomar.'};
  }

  candidateName(item:DecisionQueueItem):string { return item.candidateName?.trim() || 'Pessoa #'+item.candidateUserId; }
  decisionAuthorLabel(stage:DecisionStageSummary):string {
    if (stage.decisionActorType==='SYSTEM') return 'Sistema';
    if (stage.decidedByName?.trim()) return stage.decidedByName.trim();
    if (stage.decidedByUserId!=null) return 'Usuário #'+stage.decidedByUserId;
    return 'Autoria não informada';
  }

  decisionSourceLabel(stage:DecisionStageSummary):string|null {
    switch (stage.decisionSource) {
      case 'MANUAL': return 'Decisão manual';
      case 'OBJECTIVE_GRADE': return 'Nota da prova';
      case 'VOTE_MAJORITY': return 'Maioria dos votos';
      case 'VOTE_TIE_REJECT': return 'Empate na votação';
      case 'VOTE_TIE_OVERRIDE': return 'Desempate manual';
      default: return null;
    }
  }

  loading=false;
  detailLoading=false;
  evidenceLoading=false;
  deciding=false;
  hasMore=false;
  error='';
  detailError='';
  evidenceError='';
  notice='';
  outcome: 'APPROVE'|'REJECT'|null=null;
  reason='';

  private readonly destroyed$=new Subject<void>();
  private contextGeneration=0;
  private detailGeneration=0;
  private evidenceGeneration=0;
  private queueGeneration=0;

  constructor(private readonly service: RecruitmentDecisionDeskService,
    private readonly incidentService: RecruitmentExamNoticesService) {}

  ngOnChanges(): void {
    this.contextGeneration++;
    this.queueGeneration++;
    this.detailGeneration++;
    this.evidenceGeneration++;
    this.queue=[];
    this.examNotices=[];
    this.noticesLoading=false;
    this.noticesError='';
    this.loading=false;
    this.hasMore=false;
    this.error='';
    this.notice='';
    this.clearDetail();
    if (this.communityId!==null && this.processId!==null) {
      if (this.focusApplicationId!==null) this.open({id:this.focusApplicationId});
      else {
        this.loadQueue();
        this.loadWaitlist();
        this.refreshExamNotices();
      }
    }
  }

  ngOnDestroy(): void {
    this.contextGeneration++;
    this.queueGeneration++;
    this.detailGeneration++;
    this.evidenceGeneration++;
    this.clearDetail();
    this.queue=[];
    this.examNotices=[];
    this.noticesLoading=false;
    this.noticesError='';
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  refreshExamNotices(): void {
    if(this.communityId===null || this.processId===null)return;
    const context=this.contextGeneration,communityId=this.communityId,
      processId=this.processId;
    this.noticesLoading=true;
    this.noticesError='';
    this.incidentService.staff(communityId,processId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next:items=>{
          if(context!==this.contextGeneration)return;
          this.examNotices=items;
          this.noticesLoading=false;
        },
        error:()=>{
          if(context!==this.contextGeneration)return;
          this.noticesLoading=false;
          this.noticesError='Não foi possível consultar os incidentes das provas.';
        }
      });
  }

  readExamNotice(item: RecruitmentExamNotice): void {
    if(item.read || this.communityId===null || this.processId===null)return;
    const context=this.contextGeneration,communityId=this.communityId,
      processId=this.processId;
    this.incidentService.staffRead(communityId,processId,item.id)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next:()=>{
          if(context!==this.contextGeneration)return;
          this.examNotices=this.examNotices.map(n=>n.id===item.id?{...n,read:true}:n);
        },
        error:()=>{
          if(context===this.contextGeneration)
            this.noticesError='Não foi possível marcar o incidente como lido.';
        }
      });
  }

  openExamNotice(item: RecruitmentExamNotice): void {
    // Detail API still authorizes the process and application before revealing data.
    this.open({id:item.applicationId});
  }

  loadQueue(beforeId?: number): void {
    // Every caller reloads after a transition; in focused mode the case is done.
    if (this.focused) { this.resolved.emit(this.notice); return; }
    if (this.communityId===null || this.processId===null) return;
    const communityId=this.communityId;
    const processId=this.processId;
    const context=this.contextGeneration;
    const request=++this.queueGeneration;
    this.loading=true;
    this.error='';
    this.service.queue(communityId,processId,beforeId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: data => {
          if (context!==this.contextGeneration || request!==this.queueGeneration) return;
          this.queue=beforeId?[...this.queue,...data]:data;
          this.hasMore=data.length===100;
          this.loading=false;
        },
        error: err => {
          if (context!==this.contextGeneration || request!==this.queueGeneration) return;
          this.loading=false;
          this.error=this.failure(err);
        }
      });
  }

  loadMore(): void {
    if (this.loading || !this.hasMore || !this.queue.length) return;
    this.loadQueue(this.queue[this.queue.length-1].id);
  }

  open(item: Pick<DecisionQueueItem,'id'>): void {
    if (this.communityId===null || this.processId===null || this.deciding) return;
    const communityId=this.communityId;
    const processId=this.processId;
    const context=this.contextGeneration;
    const request=++this.detailGeneration;
    this.evidenceGeneration++;
    this.clearDetail();
    this.detailLoading=true;
    this.service.detail(communityId,processId,item.id)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: data => {
          if (context!==this.contextGeneration || request!==this.detailGeneration) return;
          this.selected=data;
          this.detailLoading=false;
          data.stages.filter(stage=>this.canInspectObjective(stage))
            .forEach(stage=>this.openObjective(stage));
          // Loaded without a click only when the decision depends on reading it.
          const current=this.currentStage;
          if (current && this.displayStatus(current)==='AWAITING_DECISION') this.openEvidence(current);
        },
        error: err => {
          if (context!==this.contextGeneration || request!==this.detailGeneration) return;
          this.detailLoading=false;
          this.detailError=this.failure(err);
        }
      });
  }

  close(): void {
    if (this.deciding) return;
    this.detailGeneration++;
    this.evidenceGeneration++;
    this.clearDetail();
    if (this.focused) this.closed.emit();
  }

  togglePast(stage:DecisionStageSummary):void {
    if (this.past[stage.stageId]) { delete this.past[stage.stageId]; return; }
    this.loadPast(stage);
  }

  loadPast(stage:DecisionStageSummary):void {
    if (this.communityId===null || this.processId===null || !this.selected || !this.canInspect(stage)) return;
    const detail=this.detailGeneration,entry={data:null as DecisionStageEvidence|null,loading:true,error:''};
    this.past[stage.stageId]=entry;
    this.service.evidence(this.communityId,this.processId,this.selected.application.id,stage.stageId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: data=>{
          if (detail!==this.detailGeneration) return;
          entry.loading=false;
          if (data.stage.stageId===stage.stageId) entry.data=data;
          else entry.error='Pareceres indisponíveis para esta etapa.';
        },
        error: err=>{
          if (detail!==this.detailGeneration) return;
          entry.loading=false;
          entry.error=this.failure(err);
        }
      });
  }

  openEvidence(stage: DecisionStageSummary): void {
    if (this.communityId===null || this.processId===null ||
        !this.selected || this.deciding || !this.canInspect(stage)) return;
    const communityId=this.communityId;
    const processId=this.processId;
    const applicationId=this.selected.application.id;
    const context=this.contextGeneration;
    const detail=this.detailGeneration;
    const request=++this.evidenceGeneration;
    this.clearEvidence();
    this.evidenceLoading=true;
    this.service.evidence(communityId,processId,applicationId,stage.stageId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: result => {
          if (context!==this.contextGeneration ||
              detail!==this.detailGeneration || request!==this.evidenceGeneration) return;
          this.evidenceLoading=false;
          if (result.stage.stageId!==stage.stageId) { this.evidenceError='Pareceres indisponíveis para esta etapa.'; return; }
          this.evidence=result;
        },
        error: err => {
          if (context!==this.contextGeneration ||
              detail!==this.detailGeneration || request!==this.evidenceGeneration) return;
          this.evidenceLoading=false;
          this.evidenceError=this.failure(err);
        }
      });
  }

  canInspect(stage: DecisionStageSummary): boolean {
    return (!this.limitedAccess || stage.stageId===this.focusStageId) &&
      stage.stageType!=='AUTO_EVALUATION' &&
      ['IN_PROGRESS','AWAITING_REVIEW','COMPLETED','AWAITING_PUBLICATION'].includes(stage.internalStatus);
  }

  canInspectObjective(stage:DecisionStageSummary):boolean {
    return (!this.limitedAccess || stage.stageId===this.focusStageId) &&
      stage.stageType==='AUTO_EVALUATION' &&
      ['AWAITING_CANDIDATE','IN_PROGRESS','COMPLETED','BLOCKED','AWAITING_PUBLICATION'].includes(stage.internalStatus);
  }

  openObjective(stage:DecisionStageSummary):void {
    const selected=this.selected;
    if(!selected || this.communityId===null || this.deciding ||
      !selected.stages.some(s=>s.stageId===stage.stageId && this.canInspectObjective(s))) return;
    const communityId=this.communityId,applicationId=selected.application.id;
    const context=this.contextGeneration,detail=this.detailGeneration;
    const current=()=>context===this.contextGeneration && detail===this.detailGeneration;
    const exam={summary:null as ObjectiveGradeSummary|null,loading:true,error:''};
    this.exams[stage.stageId]=exam;
    this.service.objectiveGrades(communityId,applicationId,stage.stageId)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: summary=>{
          if(!current()) return;
          exam.loading=false;
          if(summary.applicationId!==applicationId || summary.stageId!==stage.stageId) {
            exam.error='Notas indisponíveis para esta etapa.';
            return;
          }
          exam.summary=summary;
        },
        error: err=>{
          if(!current()) return;
          exam.loading=false;
          exam.error=this.failure(err);
        }
      });
  }

  /** Result of the exam the application is currently on: the one that can be closed. */
  get objective():ObjectiveGradeSummary|null {
    const stage=this.selected?.stages.find(s=>s.stageType==='AUTO_EVALUATION'
      && s.internalStatus==='AWAITING_CANDIDATE');
    return stage ? this.exams[stage.stageId]?.summary ?? null : null;
  }

  displayStatus(stage:DecisionStageSummary):string {
    return this.exams[stage.stageId]?.summary?.finalizationStatus==='READY'
      ? 'AWAITING_CONSOLIDATION'
      : stage.internalStatus!=='AWAITING_REVIEW' || stage.stageType==='AUTO_EVALUATION' ? stage.internalStatus
      : stage.assessmentCount<stage.policy.minimumAssessments ? 'AWAITING_ASSESSMENTS' : 'AWAITING_DECISION';
  }

  objectiveStatusLabel(status:string):string {
    switch(status) {
      case 'READY': return 'Aguardando consolidação';
      case 'OPEN': return 'Ainda há tentativas disponíveis';
      case 'LIVE_ATTEMPT': return 'Tentativa em andamento';
      case 'GRADING_PENDING': return 'Aguardando correção';
      case 'FINALIZED': return 'Consolidada';
      default: return 'Consolidação indisponível';
    }
  }

  /** Score between the cut-off and the automatic approval: a person must pick the outcome. */
  get objectiveInBand():boolean {
    const objective=this.objective,grade=objective?.selected;
    const approve=objective?.policy.autoApprovePercentage;
    if(!objective || !grade || approve==null || grade.possiblePoints<=0) return false;
    const percentage=grade.earnedPoints*100/grade.possiblePoints;
    return percentage>=objective.policy.passingPercentage && percentage<approve;
  }

  get objectiveChoiceValid():boolean {
    if(!this.objectiveInBand) return true;
    return this.objectiveChoice==='APPROVE' ||
      (this.objectiveChoice==='REJECT' && this.objectiveReason.trim().length>=10 &&
        this.objectiveReason.trim().length<=1500);
  }

  get canFinalizeObjective():boolean {
    const objective=this.objective,selected=this.selected;
    if(!objective || !selected || this.deciding || !this.objectiveChoiceValid ||
       !objective.provisional || objective.finalizationStatus!=='READY' ||
       objective.applicationId!==selected.application.id ||
       selected.application.internalStatus!=='IN_PROGRESS') return false;
    const index=selected.stages.findIndex(s=>s.stageId===objective.stageId);
    if(index<0) return false;
    const stage=selected.stages[index];
    return stage.stageType==='AUTO_EVALUATION' && stage.internalStatus==='AWAITING_CANDIDATE'
      && stage.decisionOutcome===null
      && selected.stages.slice(0,index).every(s=>s.internalStatus==='COMPLETED')
      && selected.stages.slice(index+1).every(s=>s.internalStatus==='PENDING');
  }

  /** Result recorded by the stage decisions: any rejection closes the application as rejected. */
  get pendingResult(): 'APPROVED'|'REJECTED'|null {
    const selected=this.selected;
    if(!selected || selected.application.internalStatus!=='AWAITING_PUBLICATION') return null;
    return this.endedByBlockedExam || selected.stages.some(s=>s.decisionOutcome==='REJECT') ? 'REJECTED' : 'APPROVED';
  }

  /** The focus-loss block ends the application without a decision; publishing records the rejection. */
  get endedByBlockedExam(): boolean {
    const stages=this.selected?.stages ?? [];
    return stages.some(s=>s.internalStatus==='BLOCKED') && !stages.some(s=>s.decisionOutcome==='REJECT');
  }

  publishResult():void {
    if(!this.pendingResult || !this.publicationConfirmed || !this.selected ||
       this.deciding || this.communityId===null || this.processId===null) return;
    const communityId=this.communityId,processId=this.processId,application=this.selected.application,
      context=this.contextGeneration,detail=this.detailGeneration;
    this.deciding=true;
    this.publicationError='';
    const outcome=this.pendingResult==='APPROVED' ? this.publicationChoice : null;
    this.service.publishResult(communityId,processId,application.id,outcome)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: result=>{
          if(context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false;
          this.publicationConfirmed=false;
          this.notice=result.status==='APPROVED' ? 'Resultado publicado: candidato aprovado.'
            : result.status==='WAITLISTED' ? 'Resultado publicado: candidato na lista de espera.'
            : 'Resultado publicado: candidato reprovado.';
          this.publicationChoice='APPROVED';
          this.open(application);
          this.loadQueue();
          this.loadWaitlist();
        },
        error: err=>{
          if(context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false;
          this.publicationConfirmed=false;
          this.publicationError=err.status===409
            ? 'A situação da candidatura mudou. Atualize antes de publicar.' : this.failure(err);
        }
      });
  }

  loadWaitlist():void {
    if(this.communityId===null || this.processId===null) return;
    const communityId=this.communityId,processId=this.processId,context=this.contextGeneration;
    this.service.waitlist(communityId,processId).pipe(takeUntil(this.destroyed$)).subscribe({
      next: list=>{ if(context===this.contextGeneration){ this.waitlistEntries=list; this.waitlistError=''; } },
      error: ()=>{ if(context===this.contextGeneration) this.waitlistError='Não foi possível consultar a lista de espera.'; }
    });
  }

  promoteWaitlisted(entry:WaitlistEntry):void { this.waitlistAction(this.service.promoteWaitlisted.bind(this.service),entry,
    'Candidato aprovado a partir da lista de espera.'); }
  moveWaitlisted(entry:WaitlistEntry,direction:'UP'|'DOWN'):void {
    this.waitlistAction((c,p,a)=>this.service.moveWaitlisted(c,p,a,direction),entry,'Ordem da lista atualizada.'); }

  private waitlistAction(call:(c:number,p:number,a:number)=>Observable<unknown>,entry:WaitlistEntry,notice:string):void {
    if(this.deciding || this.communityId===null || this.processId===null) return;
    const context=this.contextGeneration;
    this.deciding=true; this.waitlistError='';
    call(this.communityId,this.processId,entry.applicationId).pipe(takeUntil(this.destroyed$)).subscribe({
      next: ()=>{ if(context!==this.contextGeneration) return; this.deciding=false; this.notice=notice;
        this.loadWaitlist(); this.loadQueue(); },
      error: err=>{ if(context!==this.contextGeneration) return; this.deciding=false;
        this.waitlistError=err.status===409 ? 'A lista mudou. Atualize e tente novamente.' : this.failure(err);
        this.loadWaitlist(); }
    });
  }

  archiveSelected():void {
    const selected=this.selected;
    if(!selected || selected.application.internalStatus!=='REJECTED' || !this.archiveConfirmed || this.deciding ||
       this.communityId===null || this.processId===null) return;
    const context=this.contextGeneration,detail=this.detailGeneration;
    this.deciding=true; this.publicationError='';
    this.service.archiveApplication(this.communityId,this.processId,selected.application.id)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: ()=>{ if(context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false; this.archiveConfirmed=false;
          this.notice='Candidatura arquivada. A pessoa já pode se inscrever novamente.';
          this.close(); this.loadQueue(); },
        error: err=>{ if(context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false; this.archiveConfirmed=false;
          this.publicationError=err.status===409 ? 'Só candidaturas reprovadas podem ser arquivadas.' : this.failure(err); }
      });
  }

  finalizeObjective():void {
    if(!this.canFinalizeObjective || !this.objectiveConfirmed || !this.selected ||
       !this.objective || this.communityId===null) return;
    const communityId=this.communityId,application=this.selected.application,
      stageId=this.objective.stageId,context=this.contextGeneration,detail=this.detailGeneration;
    this.deciding=true;
    this.detailError='';
    this.closingError='';
    const choice=this.objectiveInBand && this.objectiveChoice
      ? {outcome:this.objectiveChoice,reason:this.objectiveReason.trim()||null} : null;
    this.service.finalizeObjective(communityId,application.id,stageId,choice)
      .pipe(takeUntil(this.destroyed$)).subscribe({
        next: result=>{
          if(context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false;
          this.notice=result.applicationStatus==='AWAITING_PUBLICATION'
            ? 'Candidatura encerrada. Resultado privado até publicação manual.'
            : 'Próxima etapa liberada.';
          this.open(application);
          this.loadQueue();
        },
        error: err=>{
          if(context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false;
          this.objectiveConfirmed=false;
          this.closingError=err.status===409
            ? 'A situação da prova mudou. Atualize as notas antes de encerrar.'
            : this.failure(err);
        }
      });
  }

  get canDecide(): boolean {
    const current=this.evidence?.stage;
    // The manager must be able to inspect every assessment before deciding.
    if (!current || !this.selected || this.deciding || this.evidenceLoading ||
        this.evidence?.truncated) return false;
    if (this.selected.application.internalStatus!=='IN_PROGRESS' ||
        current.internalStatus!=='AWAITING_REVIEW' ||
        current.stageType==='AUTO_EVALUATION' ||
        current.policy.decisionMode!=='MANUAL' ||
        current.assessmentCount<current.policy.minimumAssessments ||
        current.decisionOutcome!==null) return false;
    const stages=this.selected.stages;
    const index=stages.findIndex(s=>s.stageId===current.stageId);
    return index>=0 &&
      stages.slice(0,index).every(s=>s.internalStatus==='COMPLETED') &&
      stages.slice(index+1).every(s=>s.internalStatus==='PENDING');
  }

  get canSubmit(): boolean {
    return this.canDecide && this.outcome!==null &&
      (this.outcome==='APPROVE' || this.reason.trim().length>=10) &&
      this.reason.trim().length<=2000;
  }

  submit(): void {
    if (!this.canSubmit || !this.outcome || !this.selected || !this.evidence ||
        this.communityId===null || this.processId===null) return;
    const communityId=this.communityId;
    const context=this.contextGeneration;
    const detail=this.detailGeneration;
    const stageId=this.evidence.stage.stageId;
    const applicationId=this.selected.application.id;
    this.deciding=true;
    this.detailError='';
    this.service.decide(communityId,applicationId,stageId,this.outcome,
      this.reason.trim() || null).pipe(takeUntil(this.destroyed$)).subscribe({
        next: result => {
          if (context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false;
          this.detailGeneration++;
          this.evidenceGeneration++;
          this.clearDetail();
          this.notice=result.applicationStatus==='AWAITING_PUBLICATION'
            ? 'Decisão registrada. Resultado ainda privado: publicação manual pendente.'
            : 'Decisão registrada. A próxima etapa foi liberada quando aplicável.';
          this.loadQueue();
        },
        error: err => {
          if (context!==this.contextGeneration || detail!==this.detailGeneration) return;
          this.deciding=false;
          this.outcome=null;
          this.detailError=err.status===409
            ? 'Etapa alterada ou pareceres insuficientes. Reabra a candidatura para atualizar.'
            : this.failure(err);
        }
      });
  }

  examRestored(): void {
    if(!this.selected || this.deciding)return;
    const application=this.selected.application;
    this.open(application);
    this.notice='Reabertura da prova registrada. Tentativa liberada; resultado da seleção permanece privado.';
    this.refreshExamNotices();
  }

  voteFinalized(result: RecruitmentVotingDecision): void {
    // Refresh all private data after the stage transition; do not keep a stale tally.
    this.detailGeneration++;
    this.evidenceGeneration++;
    this.clearDetail();
    this.notice = result.receipt.applicationStatus === 'AWAITING_PUBLICATION'
      ? 'Votação consolidada. Resultado privado até publicação manual.'
      : 'Votação consolidada. Próxima etapa atualizada quando aplicável.';
    this.loadQueue();
  }

  /** A failed exam, or the last stage, ends the selection for this person. */
  get closesSelection():boolean {
    const stages=this.selected?.stages??[];
    const position=Math.max(0,...stages.map(stage=>stage.position));
    const current=stages.find(stage=>stage.stageId===this.objective?.stageId);
    // A decider may only receive their own stage, so "last" is only known to managers.
    return !this.objective?.selected?.passed || !this.limitedAccess && current?.position===position;
  }

  get objectiveActionLabel():string {
    if(this.objectiveInBand) return 'Registrar minha decisão';
    if(!this.closesSelection) return this.limitedAccess?'Aprovar nesta etapa':'Avançar para a próxima etapa';
    return this.objective?.selected?.passed?'Encerrar candidatura como aprovada':'Encerrar candidatura como reprovada';
  }

  get candidateAnswerEntries(): {question:string;value:string}[] {
    return recruitmentAnswerEntries(this.selected?.candidateAnswers,this.selected?.candidateQuestions);
  }

  assessmentAnswers(answers: Record<string,unknown>|null,from:DecisionStageEvidence): {question:string;value:string}[] {
    return recruitmentAnswerEntries(answers,from.staffQuestions);
  }

  private clearEvidence(): void {
    this.evidence=null;
    this.evidenceLoading=false;
    this.evidenceError='';
    this.outcome=null;
    this.reason='';
  }

  private clearDetail(): void {
    this.selected=null;
    this.detailLoading=false;
    this.detailError='';
    this.deciding=false;
    this.exams={};
    this.past={};
    this.closingError='';
    this.objectiveConfirmed=false;
    this.archiveConfirmed=false;
    this.publicationChoice='APPROVED';
    this.objectiveChoice=null;
    this.objectiveReason='';
    this.clearEvidence();
  }

  private failure(err: {status?:number}): string {
    if (err.status===403 || err.status===404)
      return 'Conteúdo indisponível ou sua permissão de gestão foi revogada.';
    if (err.status===409) return 'Etapa alterada durante a operação. Recarregue.';
    if (err.status===400) return 'Revise os dados informados.';
    return 'Não foi possível consultar ou atualizar a mesa de decisões.';
  }
}
