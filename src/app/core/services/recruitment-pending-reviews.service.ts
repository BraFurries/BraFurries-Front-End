import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PendingReview {
  applicationId: number;
  processId: number;
  processTitle: string;
  candidateUserId: number;
  /** Optional so an older API keeps working. */
  candidateName?: string | null;
  stageId: number;
  stageName: string;
  submittedAt: string;
  action: 'ASSESS' | 'VOTE';
}
/** A page may hold fewer items than scanned; follow nextBeforeId until it is null. */
export interface PendingReviewPage {
  items: PendingReview[];
  nextBeforeId: number | null;
}

@Injectable({ providedIn: 'root' })
export class RecruitmentPendingReviewsService {
  constructor(private readonly http: HttpClient) {}

  pending(communityId: number, beforeId?: number): Observable<PendingReviewPage> {
    let params = new HttpParams();
    if (beforeId) params = params.set('beforeId', String(beforeId));
    return this.http.get<PendingReviewPage>(
      `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/reviews/pending`, {params});
  }
}
