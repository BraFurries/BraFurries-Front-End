import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Public-facing status deliberately does not reveal internal decisions. */
export interface OwnRecruitmentApplication {
  id: number;
  processId: number;
  processTitle: string;
  submittedAt: string;
  publicStatus: 'RECEIVED'|'APPROVED'|'WAITLISTED'|'REJECTED';
  /** Set only for rejected applications of a process with a re-application cool-down. */
  reapplyAvailableAt?: string | null;
  /** Optional so an older API keeps working. */
  resultPublishedAt?: string | null;
  stages?: OwnRecruitmentStage[];
}

/** A decision still waiting for publication arrives as IN_REVIEW. */
export interface OwnRecruitmentStage {
  position: number;
  publicName: string;
  stageType: string;
  status: 'APPROVED'|'REJECTED'|'IN_PROGRESS'|'IN_REVIEW'|'UPCOMING'|'NOT_REACHED';
  completedAt: string | null;
}

export interface ReviewableRecruitmentProcess {
  id: number;
  title: string;
}

export interface ReviewQueueItem {
  id: number;
  processId: number;
  processVersionId: number;
  candidateUserId: number;
  processTitle: string;
  internalStatus: string;
  submittedAt: string;
  /** Optional so an older API keeps working. */
  candidateName?: string | null;
}

export interface ReviewStage {
  stageId: number;
  position: number;
  publicName: string;
  stageType: string;
  internalStatus: string;
  enteredAt: string | null;
  completedAt: string | null;
}

export interface ReviewStageProgress {
  examClosed?: boolean;
  stageId: number;
  position: number;
  publicName: string;
  internalStatus: string | null;
}

export interface ReviewAnswerQuestion {
  id: string;
  label: string;
  type: string;
  options: {id: string; label: string}[];
}

/** Internal history of closed stages; evaluators are anonymous and exam content is never included. */
export type StaffVerdict = 'APPROVE' | 'REJECT';

export interface HistoryAssessment {
  number: number;
  score: number | null;
  opinion: string | null;
  staffAnswers: Record<string, unknown> | null;
  submittedAt: string;
  verdict?: StaffVerdict | null;
}

export interface HistoryExamResult {
  earnedPoints: number;
  possiblePoints: number;
  correctQuestions: number;
  totalQuestions: number;
  passed: boolean;
}

export interface HistoryStage {
  stageId: number;
  position: number;
  publicName: string;
  stageType: string;
  internalStatus: string;
  content: 'ASSESSMENTS' | 'WITHHELD_OWN_PENDING' | 'EXAM_RESULT' | 'NOT_CLOSED';
  assessments: HistoryAssessment[];
  staffQuestions: ReviewAnswerQuestion[];
  examResult?: HistoryExamResult | null;
}

/** Staff-only response: never pass it to candidate UI. */
export interface ReviewApplication {
  application: ReviewQueueItem;
  stages: ReviewStage[];
  submittedStageId: number | null;
  candidateAnswers: Record<string, unknown> | null;
  candidateQuestions?: ReviewAnswerQuestion[];
  stageProgress?: ReviewStageProgress[];
}

export interface StaffReviewQuestion {
  id: string;
  label: string;
  type: 'SHORT_TEXT' | 'LONG_TEXT' | 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE'
    | 'YES_NO' | 'NUMBER' | 'SCALE' | 'DATE' | 'LINK' | 'CONSENT';
  required: boolean;
  options: { id: string; label: string }[];
  minValue: number | null;
  maxValue: number | null;
}

export interface StaffAssessmentForm {
  questions: StaffReviewQuestion[];
  /** What the stage rule needs from each reviewer: the score, an approve/reject verdict, or nothing. */
  decisionInput?: 'SCORE' | 'VERDICT' | 'NONE';
}

export interface OwnStaffAssessment {
  id: number;
  applicationId: number;
  stageId: number;
  evaluatorUserId: number;
  score: number | null;
  opinion: string | null;
  staffAnswers: Record<string, unknown> | null;
  submittedAt: string;
  verdict?: StaffVerdict | null;
}

export interface SubmitStaffAssessment {
  score: number | null;
  opinion: string | null;
  staffAnswers: Record<string, unknown>;
  verdict?: StaffVerdict | null;
}

@Injectable({ providedIn: 'root' })
export class RecruitmentTrackingService {
  constructor(private readonly http: HttpClient) {}

  mine(communityId: number, beforeId?: number): Observable<OwnRecruitmentApplication[]> {
    return this.http.get<OwnRecruitmentApplication[]>(
      `${this.base(communityId)}/mine`,
      { params: beforeId ? { beforeId: String(beforeId) } : {} }
    );
  }

  ownDetail(communityId: number, applicationId: number): Observable<OwnRecruitmentApplication> {
    return this.http.get<OwnRecruitmentApplication>(
      `${this.base(communityId)}/mine/${applicationId}`
    );
  }

  reviewProcesses(communityId: number): Observable<ReviewableRecruitmentProcess[]> {
    return this.http.get<ReviewableRecruitmentProcess[]>(
      `${this.base(communityId)}/review/processes`
    );
  }

  queue(communityId: number, processId: number, beforeId?: number): Observable<ReviewQueueItem[]> {
    let params = new HttpParams().set('processId', String(processId));
    if (beforeId) params = params.set('beforeId', String(beforeId));
    return this.http.get<ReviewQueueItem[]>(`${this.base(communityId)}/review`, { params });
  }

  reviewDetail(communityId: number, applicationId: number): Observable<ReviewApplication> {
    return this.http.get<ReviewApplication>(
      `${this.base(communityId)}/review/${applicationId}`
    );
  }

  reviewHistory(communityId: number, applicationId: number): Observable<HistoryStage[]> {
    return this.http.get<HistoryStage[]>(
      `${this.base(communityId)}/review/${applicationId}/history`
    );
  }

  assessmentForm(
    communityId: number, applicationId: number, stageId: number
  ): Observable<StaffAssessmentForm> {
    return this.http.get<StaffAssessmentForm>(
      `${this.reviewBase(communityId, applicationId, stageId)}/form`
    );
  }

  submitAssessment(
    communityId: number, applicationId: number, stageId: number,
    payload: SubmitStaffAssessment
  ): Observable<OwnStaffAssessment> {
    return this.http.post<OwnStaffAssessment>(
      `${this.reviewBase(communityId, applicationId, stageId)}/mine`, payload
    );
  }

  ownAssessment(
    communityId: number, applicationId: number, stageId: number
  ): Observable<OwnStaffAssessment> {
    return this.http.get<OwnStaffAssessment>(
      `${this.reviewBase(communityId, applicationId, stageId)}/mine`
    );
  }

  private reviewBase(communityId: number, applicationId: number, stageId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment` +
      `/applications/${applicationId}/stages/${stageId}/assessments`;
  }

  private base(communityId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/applications`;
  }
}
