import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RecruitmentReviewerAssignment, RecruitmentReviewerAssignmentsService } from './recruitment-reviewer-assignments.service';

/** Same stage list and payloads as reviewer assignments, on the deciders resource. */
@Injectable({ providedIn: 'root' })
export class RecruitmentStageDecidersService extends RecruitmentReviewerAssignmentsService {
  override list(communityId: number, stageId: number): Observable<RecruitmentReviewerAssignment[]> {
    return this.http.get<RecruitmentReviewerAssignment[]>(this.deciders(communityId, stageId));
  }

  override assign(
    communityId: number, stageId: number,
    request: {userId: number | null; roleId: number | null}
  ): Observable<RecruitmentReviewerAssignment> {
    return this.http.post<RecruitmentReviewerAssignment>(this.deciders(communityId, stageId), request);
  }

  override revoke(communityId: number, stageId: number, assignmentId: number): Observable<void> {
    return this.http.delete<void>(`${this.deciders(communityId, stageId)}/${assignmentId}`);
  }

  private deciders(communityId: number, stageId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/recruitment/stages/${stageId}/deciders`;
  }
}
