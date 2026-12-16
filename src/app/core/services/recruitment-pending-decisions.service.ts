import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PendingDecision {
  applicationId: number;
  processId: number;
  processTitle: string;
  candidateUserId: number;
  candidateName: string | null;
  stageId: number;
  stageName: string;
  submittedAt: string;
  /** A closed exam that was not consolidated automatically. */
  objective?: boolean;
}
/** A page may hold fewer items than scanned; follow nextBeforeId until it is null. */
export interface PendingDecisionPage {
  items: PendingDecision[];
  nextBeforeId: number | null;
}

@Injectable({ providedIn: 'root' })
export class RecruitmentPendingDecisionsService {
  constructor(private readonly http: HttpClient) {}

  pending(communityId: number, beforeId?: number): Observable<PendingDecisionPage> {
    let params = new HttpParams();
    if (beforeId) params = params.set('beforeId', String(beforeId));
    return this.http.get<PendingDecisionPage>(
      `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/decisions/pending`, {params});
  }
}
