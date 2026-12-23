import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { ReviewAnswerQuestion } from './recruitment-tracking.service';
import { RecruitmentDecisionPolicy } from './recruitment-decision-policy.service';

/** Never use these privileged DTOs in candidate or reviewer-facing views. */
export interface DecisionQueueItem {
  id: number;
  processId: number;
  processVersionId: number;
  candidateUserId: number;
  candidateName?: string | null;
  processTitle: string;
  internalStatus: string;
  submittedAt: string;
}
export interface DecisionStageSummary {
  stageId: number;
  position: number;
  publicName: string;
  stageType: string;
  internalStatus: string;
  assessmentCount: number;
  policy: RecruitmentDecisionPolicy;
  decisionOutcome: 'APPROVE' | 'REJECT' | null;
  decisionReason: string | null;
  decidedByUserId: number | null;
  decidedByName?: string | null;
  decidedAt: string | null;
  decisionSource?: string | null;
  decisionActorType?: 'HUMAN' | 'SYSTEM' | null;
}
export interface DecisionApplicationDetail {
  application: DecisionQueueItem;
  stages: DecisionStageSummary[];
  candidateAnswers: Record<string, unknown> | null;
  candidateQuestions?: ReviewAnswerQuestion[];
}
export interface DecisionAssessment {
  id: number;
  evaluatorUserId: number;
  evaluatorName?: string | null;
  score: number | null;
  opinion: string | null;
  staffAnswers: Record<string, unknown> | null;
  submittedAt: string;
}
export interface DecisionStageEvidence {
  stage: DecisionStageSummary;
  assessments: DecisionAssessment[];
  truncated: boolean;
  staffQuestions?: ReviewAnswerQuestion[];
}
export interface DecisionReceipt {
  decision: {
    id: number; applicationId: number; stageId: number;
    decidedByUserId: number | null; outcome: 'APPROVE' | 'REJECT';
    decisionSource?: string | null;
    decisionActorType?: 'HUMAN' | 'SYSTEM' | null;
    reason: string | null; decidedAt: string;
  };
  applicationStatus: string;
  nextStageId: number | null;
  nextStageStatus: string | null;
}

export interface ObjectiveGrade {
  attemptId: number;
  earnedPoints: number;
  possiblePoints: number;
  passingPercentage: number;
  passed: boolean;
  gradedAt: string;
}
export interface ObjectiveGradeSummary {
  applicationId: number;
  stageId: number;
  policy: {passingPercentage: number; resultStrategy: 'LAST'|'BEST'; autoApprovePercentage?: number | null};
  attempts: ObjectiveGrade[];
  selected: ObjectiveGrade | null;
  provisional: boolean;
  attemptsUsed: number;
  maxAttempts: number | null;
  finalizationStatus: 'READY' | 'OPEN' | 'LIVE_ATTEMPT' | 'GRADING_PENDING' | 'UNAVAILABLE' | 'FINALIZED';
  integrityBlocked: boolean;
}
export interface ObjectiveFinalization extends DecisionReceipt {
  applicationId: number;
  stageId: number;
  selectedAttemptId: number | null;
  passed: boolean;
  selectedPercentage: number | null;
}

export interface RecruitmentPublicationResult { applicationId: number; status: 'APPROVED'|'WAITLISTED'|'REJECTED'; }
export interface WaitlistEntry { applicationId: number; candidateUserId: number; candidateName: string|null; position: number; waitingSince: string|null; }

@Injectable({providedIn:'root'})
export class RecruitmentDecisionDeskService {
  constructor(private readonly http: HttpClient) {}

  queue(communityId: number,processId: number,beforeId?: number): Observable<DecisionQueueItem[]> {
    let params=new HttpParams();
    if (beforeId) params=params.set('beforeId',String(beforeId));
    return this.http.get<DecisionQueueItem[]>(
      `${this.base(communityId,processId)}/queue`,{params});
  }

  detail(communityId: number,processId: number,
         applicationId: number): Observable<DecisionApplicationDetail> {
    return this.http.get<DecisionApplicationDetail>(
      `${this.base(communityId,processId)}/applications/${applicationId}`);
  }

  evidence(communityId: number,processId: number,applicationId: number,
           stageId: number): Observable<DecisionStageEvidence> {
    return this.http.get<DecisionStageEvidence>(
      `${this.base(communityId,processId)}/applications/${applicationId}`+
      `/stages/${stageId}/evidence`);
  }

  decide(communityId: number,applicationId: number,stageId: number,
         outcome: 'APPROVE'|'REJECT',reason: string|null): Observable<DecisionReceipt> {
    return this.http.post<DecisionReceipt>(
      `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment`+
      `/applications/${applicationId}/stages/${stageId}/decision`,
      {outcome,reason});
  }

  objectiveGrades(communityId: number,applicationId: number,stageId: number): Observable<ObjectiveGradeSummary> {
    return this.http.get<ObjectiveGradeSummary>(
      `${this.objectiveBase(communityId,applicationId,stageId)}/objective-grades`);
  }

  /** Makes the already-recorded result visible to the candidate. */
  publishResult(communityId: number,processId: number,applicationId: number,
                outcome: 'APPROVED'|'WAITLISTED'|null = null): Observable<RecruitmentPublicationResult> {
    return this.http.post<RecruitmentPublicationResult>(
      `${this.base(communityId,processId)}/applications/${applicationId}/publication`, outcome ? {outcome} : {});
  }

  waitlist(communityId: number,processId: number): Observable<WaitlistEntry[]> {
    return this.http.get<WaitlistEntry[]>(`${this.base(communityId,processId)}/waitlist`);
  }

  promoteWaitlisted(communityId: number,processId: number,applicationId: number): Observable<unknown> {
    return this.http.post(`${this.base(communityId,processId)}/applications/${applicationId}/waitlist/promote`, {});
  }

  moveWaitlisted(communityId: number,processId: number,applicationId: number,direction: 'UP'|'DOWN'): Observable<unknown> {
    return this.http.post(
      `${this.base(communityId,processId)}/applications/${applicationId}/waitlist/move?direction=${direction}`, {});
  }

  /** Only rejected applications can be archived; it frees the candidate to apply again. */
  archiveApplication(communityId: number,processId: number,applicationId: number): Observable<unknown> {
    return this.http.post(`${this.base(communityId,processId)}/applications/${applicationId}/archive`, {});
  }

  /** `choice` is only accepted for a score in the intermediate band. */
  finalizeObjective(communityId: number,applicationId: number,stageId: number,
                    choice: {outcome: 'APPROVE'|'REJECT'; reason: string|null}|null = null): Observable<ObjectiveFinalization> {
    return this.http.post<ObjectiveFinalization>(
      `${this.objectiveBase(communityId,applicationId,stageId)}/objective-finalization`, choice ?? {});
  }

  private objectiveBase(communityId:number,applicationId:number,stageId:number):string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/applications/${applicationId}/stages/${stageId}`;
  }

  private base(communityId: number,processId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment`+
      `/processes/${processId}/decisions`;
  }
}
