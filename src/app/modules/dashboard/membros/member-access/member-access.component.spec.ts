import { CommonModule } from '@angular/common';
import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { CommunityCapabilityDefinition, CommunityCapabilityService } from '../../../../core/services/community-capability.service';
import { CommunityContextService } from '../../../../core/services/community-context.service';
import { MemberAccessComponent } from './member-access.component';

describe('MemberAccessComponent', () => {
  let fixture: ComponentFixture<MemberAccessComponent>;
  let component: MemberAccessComponent;
  let capabilities: jasmine.SpyObj<CommunityCapabilityService>;
  let context: { refreshActiveAccess: jasmine.Spy };
  let calls: string[];
  let server: Set<string>;

  const def = (code: string, direct = true): CommunityCapabilityDefinition =>
    ({ code, directGrantAllowed: direct, roleGrantAllowed: true, hierarchicalTeamScope: false });
  const catalog = [def('COMMUNITY_ADMIN'), def('MEMBERS_VIEW'), def('MEMBER_NOTES_VIEW'), def('TEAM_MANAGE_STRUCTURE', false)];

  function open(userId = 7, canManageAdmins = true): void {
    component.communityId = 10;
    component.userId = userId;
    component.displayName = 'Fox';
    component.canManageAdmins = canManageAdmins;
    component.ngOnChanges({ userId: new SimpleChange(null, userId, true) });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    calls = [];
    server = new Set(['MEMBERS_VIEW']);
    capabilities = jasmine.createSpyObj('CommunityCapabilityService', ['catalog', 'directGrants', 'grantDirect', 'revokeDirect']);
    capabilities.catalog.and.returnValue(of({ capabilities: catalog }));
    capabilities.directGrants.and.callFake((_c, userId) => of({ userId, capabilities: [...server] }));
    capabilities.grantDirect.and.callFake((_c, userId, code) => { calls.push(`grant ${code}`); server.add(code); return of({ userId, capabilities: [...server] }); });
    capabilities.revokeDirect.and.callFake((_c, userId, code) => { calls.push(`revoke ${code}`); server.delete(code); return of({ userId, capabilities: [...server] }); });
    context = { refreshActiveAccess: jasmine.createSpy('refreshActiveAccess').and.returnValue(of(null)) };
    await TestBed.configureTestingModule({
      declarations: [MemberAccessComponent],
      imports: [CommonModule],
      providers: [
        { provide: CommunityCapabilityService, useValue: capabilities },
        { provide: CommunityContextService, useValue: context }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(MemberAccessComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  it('shows only direct capabilities and hides administrator for non-owners', () => {
    open(7, false);

    expect(component.groups.flatMap(group => group.definitions.map(item => item.code))).toEqual(['MEMBERS_VIEW', 'MEMBER_NOTES_VIEW']);
    open(7, true);
    expect(component.groups.flatMap(group => group.definitions.map(item => item.code))).toContain('COMMUNITY_ADMIN');
  });

  it('keeps switches stable across change detection', () => {
    open();
    const first = fixture.nativeElement.querySelector('input[role="switch"]') as HTMLInputElement;
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[role="switch"]')).toBe(first);
    first.closest('label')!.click();
    fixture.detectChanges();
    expect(component.pendingCount).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 alteração pendente');
  });

  it('stages toggles and writes only on Save, revoking before granting', () => {
    open();
    component.toggle(catalog[1]);
    component.toggle(catalog[2]);
    fixture.detectChanges();

    expect(component.pendingCount).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('2 alterações pendentes');
    expect(calls).toEqual([]);

    component.save();

    expect(calls).toEqual(['revoke MEMBERS_VIEW', 'grant MEMBER_NOTES_VIEW']);
    expect(component.pendingCount).toBe(0);
    expect(context.refreshActiveAccess).toHaveBeenCalledTimes(1);
  });

  it('keeps the remainder pending when a step fails', () => {
    open();
    component.toggle(catalog[1]);
    component.toggle(catalog[2]);
    capabilities.grantDirect.and.returnValue(throwError(() => ({ error: { message: 'Sem permissão' } })));

    component.save();

    expect(component.errorMessage).toContain('1 de 2 alterações confirmadas');
    expect(component.pendingCount).toBe(1);
  });

  it('discards staged changes and reloads when another member is opened', () => {
    open();
    component.toggle(catalog[2]);
    component.discard();
    expect(component.pendingCount).toBe(0);

    component.toggle(catalog[2]);
    open(8);
    expect(component.pendingCount).toBe(0);
    expect(capabilities.directGrants).toHaveBeenCalledWith(10, 8);
  });

  it('asks before leaving with unsaved changes', () => {
    open();
    component.toggle(catalog[2]);
    const confirm = spyOn(window, 'confirm').and.returnValue(false);

    expect(component.canDeactivate()).toBeFalse();
    expect(confirm).toHaveBeenCalled();
  });
});
