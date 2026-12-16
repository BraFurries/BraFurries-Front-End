import { of, throwError } from 'rxjs';
import { RecruitmentPendingReviewsService } from '../../../core/services/recruitment-pending-reviews.service';
import { RecruitmentPendingReviewsComponent } from './recruitment-pending-reviews.component';

describe('RecruitmentPendingReviewsComponent', () => {
  let service: jasmine.SpyObj<RecruitmentPendingReviewsService>;
  let component: RecruitmentPendingReviewsComponent;
  const item = {applicationId: 100, processId: 70, processTitle: 'Colaboradores', candidateUserId: 99,
    stageId: 501, stageName: 'Entrevista', submittedAt: '2026-10-22T11:00:00Z', action: 'VOTE' as const};

  beforeEach(() => {
    service = jasmine.createSpyObj('RecruitmentPendingReviewsService', ['pending']);
    service.pending.and.returnValue(of({items: [item], nextBeforeId: 100}));
    component = new RecruitmentPendingReviewsComponent(service);
    component.communityId = 11;
  });

  it('loads the queue and appends the next page', () => {
    component.ngOnChanges();
    component.load(100);
    expect(service.pending.calls.allArgs()).toEqual([[11, undefined], [11, 100]]);
    expect(component.items.length).toBe(2);
  });

  it('stays quiet without permission or without the route', () => {
    for (const status of [403, 404]) {
      service.pending.and.returnValue(throwError(() => ({status})));
      component.ngOnChanges();
      expect(component.items).withContext(String(status)).toEqual([]);
      expect(component.error).toBe('');
    }
  });
});
