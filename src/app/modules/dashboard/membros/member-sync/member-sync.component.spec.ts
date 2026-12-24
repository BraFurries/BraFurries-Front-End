import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CommunityAccessService, CommunitySyncRun } from '../../../../core/services/community-access.service';
import { MemberSyncComponent } from './member-sync.component';

describe('MemberSyncComponent', () => {
  let fixture: ComponentFixture<MemberSyncComponent>;
  let component: MemberSyncComponent;
  let service: jasmine.SpyObj<CommunityAccessService>;
  let synced: jasmine.Spy;

  const run = (status: CommunitySyncRun['status'], completedAt: string | null = null): CommunitySyncRun => ({
    runId: 1, communityId: 10, networkType: 'DISCORD', externalNetworkId: '123', trigger: 'MANUAL', status,
    startedAt: null, completedAt, observedMembers: null, updatedMembers: null, errorCode: null
  });

  beforeEach(() => {
    service = jasmine.createSpyObj<CommunityAccessService>('CommunityAccessService', ['getLatestSync', 'requestSync']);
    service.getLatestSync.and.returnValue(of(null));
    service.requestSync.and.returnValue(of({ runIds: [1], queuedNetworks: 1 }));
    TestBed.configureTestingModule({
      imports: [MemberSyncComponent],
      providers: [{ provide: CommunityAccessService, useValue: service }]
    });
    fixture = TestBed.createComponent(MemberSyncComponent);
    component = fixture.componentInstance;
    synced = jasmine.createSpy('synced');
    component.synced.subscribe(synced);
  });

  function open(communityId = 10): void {
    fixture.componentRef.setInput('communityId', communityId);
    fixture.detectChanges();
  }
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('shows the last result without asking the directory to reload', () => {
    service.getLatestSync.and.returnValue(of(run('SUCCESS', '2026-12-24T13:00:00')));
    open();
    expect(text()).toContain('Sincronizado em');
    expect(component.completedAt).toBe('2026-12-24T13:00:00Z');
    expect(synced).not.toHaveBeenCalled();
  });

  it('follows a requested run until it ends and then asks the directory to reload once', fakeAsync(() => {
    open();
    service.getLatestSync.and.returnValues(of(run('QUEUED')), of(run('SUCCESS', '2026-12-24T13:00:00')));
    component.sync();
    tick(0);
    fixture.detectChanges();
    expect(service.requestSync).toHaveBeenCalledOnceWith(10);
    expect(text()).toContain('Sincronizando');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    component.sync();
    expect(service.requestSync).toHaveBeenCalledTimes(1);

    tick(3000);
    fixture.detectChanges();
    expect(component.inProgress).toBeFalse();
    expect(synced).toHaveBeenCalledTimes(1);
  }));

  it('offers a retry after a failed run and explains a refused request', () => {
    service.getLatestSync.and.returnValue(of(run('FAILED')));
    open();
    expect(text()).toContain('Tentar novamente');

    service.requestSync.and.returnValue(throwError(() => ({ error: { message: 'indisponível' } })));
    component.sync();
    fixture.detectChanges();
    expect(text()).toContain('indisponível');
    expect(component.inProgress).toBeFalse();
  });

  it('stops following the previous Community when the active one changes', fakeAsync(() => {
    service.getLatestSync.and.returnValue(of(run('RUNNING')));
    open();
    tick(0);
    service.getLatestSync.calls.reset();
    service.getLatestSync.and.returnValue(of(null));
    open(20);
    tick(6000);
    expect(service.getLatestSync).toHaveBeenCalledOnceWith(20);
    expect(component.inProgress).toBeFalse();
  }));
});
