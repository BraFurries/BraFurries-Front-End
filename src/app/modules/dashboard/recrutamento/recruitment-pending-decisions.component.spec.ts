import { of, throwError } from 'rxjs';
import { RecruitmentPendingDecisionsService } from '../../../core/services/recruitment-pending-decisions.service';
import { RecruitmentPendingDecisionsComponent } from './recruitment-pending-decisions.component';

describe('RecruitmentPendingDecisionsComponent', () => {
  let service: jasmine.SpyObj<RecruitmentPendingDecisionsService>;
  let component: RecruitmentPendingDecisionsComponent;
  const item = {applicationId: 100, processId: 70, processTitle: 'Colaboradores', candidateUserId: 99,
    candidateName: null, stageId: 501, stageName: 'Entrevista', submittedAt: '2026-10-22T11:00:00Z'};

  beforeEach(() => {
    service = jasmine.createSpyObj('RecruitmentPendingDecisionsService', ['pending']);
    service.pending.and.returnValue(of({items: [item], nextBeforeId: null}));
    component = new RecruitmentPendingDecisionsComponent(service);
    component.communityId = 11;
  });

  it('lists the pending cases of the community', () => {
    component.ngOnChanges();
    expect(service.pending).toHaveBeenCalledWith(11, undefined);
    expect(component.items).toEqual([item]);
    expect(component.visible).toBeTrue();
  });

  it('stays hidden without permission or without the route', () => {
    for (const status of [403, 404]) {
      service.pending.and.returnValue(throwError(() => ({status})));
      component.ngOnChanges();
      expect(component.visible).withContext(String(status)).toBeFalse();
    }
  });

  it('keeps the next page reachable when a page is filtered to nothing', () => {
    service.pending.and.returnValue(of({items: [], nextBeforeId: 40}));
    component.ngOnChanges();
    expect(component.visible).toBeTrue();
  });

  it('returns to a fresh list after a decision', () => {
    component.ngOnChanges();
    const open: boolean[] = [];
    component.caseOpen.subscribe(value => open.push(value));
    component.open(item);
    service.pending.and.returnValue(of({items: [], nextBeforeId: null}));
    component.resolved('Decisão registrada.');
    expect(open).toEqual([true, false]);
    expect(component.selected).toBeNull();
    expect(component.items).toEqual([]);
    expect(component.notice).toBe('Decisão registrada.');
  });
});
