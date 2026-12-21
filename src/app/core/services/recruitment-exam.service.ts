import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface CandidateExam {
  applicationId: number;
  stageId: number;
  publicName: string;
  blocked: boolean;
  availability?: 'AVAILABLE' | 'RESUMABLE' | 'EXHAUSTED' | 'DEADLINE_PASSED' | 'BLOCKED' | 'UNAVAILABLE';
  attemptsUsed?: number;
  maxAttempts?: number | null;
  // Rules shown before the attempt starts; optional so an older API keeps working.
  processTitle?: string | null;
  timeLimitSeconds?: number | null;
  deadlineAt?: string | null;
  hardDeadline?: boolean | null;
  maxFocusLosses?: number | null;
  blockCopy?: boolean | null;
}
export interface ExamQuestion {
  id: string;
  label: string;
  type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'YES_NO' | 'NUMBER' | 'SCALE';
  required: boolean;
  options: {id: string; label: string}[];
  minValue: number | null;
  maxValue: number | null;
}
export interface ExamSession {
  attemptId: number;
  applicationId: number;
  stageId: number;
  attemptNumber: number;
  status: 'STARTED';
  expiresAt: string;
  serverNow: string;
  form: {questions: ExamQuestion[]};
  maxFocusLosses: number | null;
  blockCopy: boolean;
  focusLosses: number;
  acknowledgedFocusLosses?: number;
}
export interface FocusWarningAcknowledgement {
  attemptFocusLosses: number;
  acknowledgedFocusLosses: number;
}
export interface ExamDraft {
  attemptId: number;
  revision: number;
  savedAt: string | null;
  answers: Record<string, unknown>;
}
export interface ExamIntegrityReceipt {
  eventId: string;
  status: 'STARTED' | 'BLOCKED';
  focusLosses: number;
  maxFocusLosses: number | null;
  blocked: boolean;
}
export type ExamIntegrityType = 'FOCUS_LOST' | 'COPY_PREVENTED';
export type ExamIntegritySource =
  'TAB_HIDDEN' | 'WINDOW_BLUR' | 'COPY' | 'CUT' | 'CONTEXT_MENU';

export interface ExamNumericScore {
  attemptId: number;
  earnedPoints: number;
  possiblePoints: number;
  percentage: number;
}
export interface ReleasedExamScoreStage {
  stageId: number;
  publicName: string;
  scores: ExamNumericScore[];
}
export interface ExamSubmissionReceipt {
  attemptId: number;
  applicationId: number;
  stageId: number;
  status: 'SUBMITTED';
  submittedAt: string;
  score: ExamNumericScore | null;
}

export interface AttemptPolicy {
  maxAttempts: number;
  timeLimitSeconds: number;
  deadlineAt: string | null;
  hardDeadline: boolean;
  maxFocusLosses: number | null;
  blockCopy: boolean;
}
export interface GradePolicy {
  passingPercentage: number;
  resultStrategy: 'BEST' | 'LAST';
  scoreVisibility: 'PRIVATE' | 'AFTER_SUBMISSION' | 'AT_TIME';
  scoreReleaseAt: string | null;
  /** null = rigid cut-off; a higher value opens an intermediate band decided by a person. */
  autoApprovePercentage?: number | null;
}
export interface AttemptPolicyResponse {
  stageId: number;
  versionId: number;
  draftRevision: number;
  policy: AttemptPolicy;
}
export interface GradePolicyResponse {
  processVersionId: number;
  stageId: number;
  revision: number;
  policy: GradePolicy;
}

@Injectable({providedIn:'root'})
export class RecruitmentExamService {
  constructor(private readonly http: HttpClient) {}

  currentExams(communityId: number, applicationId: number): Observable<CandidateExam[]> {
    return this.http.get<CandidateExam[]>(
      `${this.base(communityId,applicationId)}/exams`);
  }
  start(communityId: number, applicationId: number, stageId: number):
    Observable<ExamSession> {
    return this.http.post<ExamSession>(
      `${this.attempts(communityId,applicationId,stageId)}/start`, {});
  }
  draft(communityId: number, applicationId: number, stageId: number,
    attemptId: number): Observable<ExamDraft> {
    return this.http.get<ExamDraft>(
      `${this.attempts(communityId,applicationId,stageId)}/${attemptId}/draft`);
  }
  saveDraft(communityId: number, applicationId: number, stageId: number,
    attemptId: number, expectedRevision: number,
    answers: Record<string, unknown>): Observable<ExamDraft> {
    return this.http.put<ExamDraft>(
      `${this.attempts(communityId,applicationId,stageId)}/${attemptId}/draft`,
      {expectedRevision,answers});
  }
  submit(communityId: number, applicationId: number, stageId: number,
         attemptId: number, answers: Record<string, unknown>): Observable<ExamSubmissionReceipt> {
    return this.http.post<ExamSubmissionReceipt>(
      `${this.attempts(communityId,applicationId,stageId)}/${attemptId}/submit`,
      {answers});
  }
  integrityEvent(communityId: number, applicationId: number, stageId: number,
    attemptId: number, eventId: string, eventType: ExamIntegrityType,
    source: ExamIntegritySource): Observable<ExamIntegrityReceipt> {
    return this.http.post<ExamIntegrityReceipt>(
      `${this.attempts(communityId,applicationId,stageId)}/${attemptId}/integrity-events`,
      {eventId,eventType,source});
  }
  acknowledgeFocusWarning(communityId: number, applicationId: number, stageId: number,
    attemptId: number): Observable<FocusWarningAcknowledgement> {
    return this.http.post<FocusWarningAcknowledgement>(
      `${this.attempts(communityId,applicationId,stageId)}/${attemptId}/focus-warning/ack`, {});
  }
  ownScores(communityId: number, applicationId: number, stageId: number):
    Observable<ExamNumericScore[]> {
    return this.http.get<ExamNumericScore[]>(
      `${this.attempts(communityId,applicationId,stageId)}/scores`);
  }
  releasedScores(communityId:number,applicationId:number):
    Observable<ReleasedExamScoreStage[]> {
    return this.http.get<ReleasedExamScoreStage[]>(
      `${this.base(communityId,applicationId)}/released-scores`);
  }
  attemptPolicy(communityId: number, processId: number, stageId: number):
    Observable<AttemptPolicyResponse> {
    return this.http.get<AttemptPolicyResponse>(
      `${this.admin(communityId,processId,stageId)}/attempt-policy`);
  }
  saveAttemptPolicy(communityId: number, processId: number, stageId: number,
      expectedRevision: number, policy: AttemptPolicy): Observable<AttemptPolicyResponse> {
    return this.http.put<AttemptPolicyResponse>(
      `${this.admin(communityId,processId,stageId)}/attempt-policy`,
      {expectedRevision,...policy});
  }
  gradePolicy(communityId: number, processId: number, stageId: number):
    Observable<GradePolicyResponse> {
    return this.http.get<GradePolicyResponse>(
      `${this.admin(communityId,processId,stageId)}/grade-policy`);
  }
  saveGradePolicy(communityId: number, processId: number, stageId: number,
      expectedRevision: number, policy: GradePolicy): Observable<GradePolicyResponse> {
    return this.http.put<GradePolicyResponse>(
      `${this.admin(communityId,processId,stageId)}/grade-policy`,
      {expectedRevision,...policy});
  }

  private base(communityId:number,applicationId:number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/applications/${applicationId}`;
  }
  private attempts(communityId:number,applicationId:number,stageId:number): string {
    return `${this.base(communityId,applicationId)}/stages/${stageId}/attempts`;
  }
  private admin(communityId:number,processId:number,stageId:number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/processes/${processId}/stages/${stageId}`;
  }
}
