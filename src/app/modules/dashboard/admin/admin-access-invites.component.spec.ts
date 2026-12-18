import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, throwError } from 'rxjs';
import { AccessInvite, AccessInviteService } from '../../../core/services/access-invite.service';
import { PlatformAccessService } from '../../../core/services/platform-access.service';
import { AdminAccessInvitesComponent, utcDateLabel } from './admin-access-invites.component';

describe('AdminAccessInvitesComponent', () => {
  let fixture: ComponentFixture<AdminAccessInvitesComponent>;
  let component: AdminAccessInvitesComponent;
  let platform: jasmine.SpyObj<PlatformAccessService>;
  let invites: jasmine.SpyObj<AccessInviteService>;

  const invite: AccessInvite = {
    id: 5, label: 'Ana do meet', status: 'ACTIVE', platformApproval: true,
    permissions: [{ code: 'PARTNERS_MANAGE', label: 'Gerenciar parceiros' }],
    roles: [{ id: 42, name: 'Staff meet' }], creatorStudio: 'PILOT_PRO',
    createdAtUtc: '2026-12-18T17:00:00', expiresAtUtc: '2026-12-25T17:00:00',
    issuedBy: { userId: 1, name: 'Owner' }, redeemedBy: null, redeemedAtUtc: null,
    revokedAtUtc: null, membershipCreated: false
  };
  const token = 'a'.repeat(64);

  async function init(owner = true): Promise<void> {
    platform = jasmine.createSpyObj<PlatformAccessService>('PlatformAccessService',
      ['myAccess', 'permissionCatalog', 'teamRoles']);
    platform.myAccess.and.returnValue(of({ enabled: owner, owner, permissions: [] }));
    platform.permissionCatalog.and.returnValue(of([
      { code: 'PARTNERS_MANAGE', area: 'PARTNERS', label: 'Gerenciar parceiros', description: 'Parcerias' },
      { code: 'FINANCE_VIEW', area: 'COMMERCE', label: 'Consultar financeiro', description: 'Caixa' }
    ]));
    platform.teamRoles.and.returnValue(of([
      { roleId: 42, name: 'Staff meet', active: true, permissions: ['PARTNERS_MANAGE'] },
      { roleId: 43, name: 'Antigo', active: false, permissions: [] }
    ]));
    invites = jasmine.createSpyObj<AccessInviteService>('AccessInviteService',
      ['list', 'create', 'revoke', 'renewLink', 'linkFor']);
    invites.list.and.returnValue(of({ items: [invite], page: 1, pageSize: 25, total: 1 }));
    invites.create.and.returnValue(of({ invite, token }));
    invites.renewLink.and.returnValue(of({ invite, token: 'b'.repeat(64) }));
    invites.revoke.and.returnValue(of(void 0));
    invites.linkFor.and.callFake((value: string) => `https://brafurries.test/convite#${value}`);

    await TestBed.configureTestingModule({
      declarations: [AdminAccessInvitesComponent],
      imports: [CommonModule, FormsModule],
      providers: [
        { provide: PlatformAccessService, useValue: platform },
        { provide: AccessInviteService, useValue: invites }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAccessInvitesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('blocks everyone except the platform owner', async () => {
    await init(false);
    expect(text()).toContain('Somente o proprietário');
    expect(platform.permissionCatalog).not.toHaveBeenCalled();
    expect(invites.list).not.toHaveBeenCalled();
  });

  it('lists active roles only and active invites by default', async () => {
    await init();
    expect(component.roles.map(role => role.roleId)).toEqual([42]);
    expect(invites.list).toHaveBeenCalledWith('ACTIVE', 1, 25);
    expect(text()).toContain('Ana do meet');
    expect(text()).toContain('Creator Studio Pro vitalício');
  });

  it('creates with implied approval and shows the link once', async () => {
    await init();
    component.label = '  Ana do meet ';
    component.togglePermission('PARTNERS_MANAGE', true);
    component.toggleRole(42, true);
    component.creatorStudio = 'PILOT_PRO';
    component.create();
    expect(invites.create).toHaveBeenCalledWith({
      label: 'Ana do meet', expiresInDays: 7, platformApproval: true,
      permissions: ['PARTNERS_MANAGE'], roleIds: [42], creatorStudio: 'PILOT_PRO'
    });
    expect(component.issuedLink).toBe(`https://brafurries.test/convite#${token}`);
    expect(component.label).toBe('');
    fixture.detectChanges();
    expect(text()).toContain('não aparece de novo');
    component.dismissLink();
    expect(component.issuedLink).toBeNull();
  });

  it('refuses to create without a label or any access', async () => {
    await init();
    component.label = 'Ana';
    expect(component.canCreate).toBeFalse();
    component.creatorStudio = 'FREE';
    expect(component.canCreate).toBeTrue();
    component.expiresInDays = 91;
    expect(component.canCreate).toBeFalse();
    component.create();
    expect(invites.create).not.toHaveBeenCalled();
  });

  it('warns when a chosen permission has no chosen role granting it', async () => {
    await init();
    component.togglePermission('FINANCE_VIEW', true);
    component.togglePermission('PARTNERS_MANAGE', true);
    expect(component.uncoveredPermissions).toEqual(['Gerenciar parceiros', 'Consultar financeiro']);
    component.toggleRole(42, true);
    expect(component.uncoveredPermissions).toEqual(['Consultar financeiro']);
  });

  it('keeps permission areas collapsed and offers role-based shortcuts', async () => {
    await init();
    const buttons = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
      .map(button => button.textContent?.trim());
    expect(buttons()).toContain('Staff meet');
    expect(buttons()).not.toContain('Gerenciar parceiros');

    const commerce = component.permissionGroups.find(group => group.label === 'Gestão Comercial')!;
    component.toggleArea('Gestão Comercial');
    fixture.detectChanges();
    expect(buttons()).toContain('Consultar financeiro');

    component.toggleWholeArea(commerce);
    expect(component.selectedIn(commerce)).toBe(1);
    component.toggleWholeArea(commerce);
    expect(component.selectedIn(commerce)).toBe(0);

    expect(component.rolePermissionCodes).toEqual([]);
    component.toggleRole(42, true);
    expect(component.rolePermissionCodes).toEqual(['PARTNERS_MANAGE']);
    component.togglePermission('FINANCE_VIEW', true);
    component.useRolePermissions();
    expect([...component.selectedPermissions]).toEqual(['PARTNERS_MANAGE']);
    expect(component.uncoveredPermissions).toEqual([]);
  });

  it('confirms before renewing or revoking', async () => {
    await init();
    const confirm = spyOn(window, 'confirm').and.returnValue(false);
    component.revoke(invite);
    component.renew(invite);
    expect(invites.revoke).not.toHaveBeenCalled();
    expect(invites.renewLink).not.toHaveBeenCalled();

    confirm.and.returnValue(true);
    component.renew(invite);
    expect(component.issuedLink).toContain('b'.repeat(64));
    component.revoke(invite);
    expect(invites.revoke).toHaveBeenCalledWith(5);
    expect(component.successMessage).toContain('cancelado');
  });

  it('surfaces API errors on create', async () => {
    await init();
    invites.create.and.returnValue(throwError(() => ({ error: { message: 'Cargo do Time inválido ou inativo' } })));
    component.label = 'Ana';
    component.creatorStudio = 'FREE';
    component.create();
    // No checkbox: approval only goes along with personal permissions.
    expect(invites.create.calls.mostRecent().args[0].platformApproval).toBeFalse();
    expect((fixture.nativeElement as HTMLElement).querySelector('input[name="platformApproval"]')).toBeNull();
    expect(component.errorMessage).toBe('Cargo do Time inválido ou inativo');
    expect(component.saving).toBeFalse();
  });

  it('reads API timestamps as UTC', () => {
    expect(utcDateLabel('2026-12-18T15:00:00')).toBe(utcDateLabel('2026-12-18T15:00:00Z'));
    expect(utcDateLabel(null)).toBe('');
  });
});
