import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { GuildResources, ManagedServersService, RoleClonePreview, RoleToolOperation } from '../../../core/services/managed-servers.service';
import { RoleClonePanelComponent } from './role-clone-panel.component';

describe('RoleClonePanelComponent', () => {
  let fixture: ComponentFixture<RoleClonePanelComponent>;
  let component: RoleClonePanelComponent;
  let service: jasmine.SpyObj<ManagedServersService>;

  const role = (id: string, name: string, position: number, managed = false, editableByBot = true) =>
    ({ id, name, position, managed, editableByBot, sensitive: false, editableByActor: true });
  const resources = { roles: [role('1', 'Moderador', 5), role('2', 'Trainee', 2), role('3', 'Bot', 3, true), role('4', 'Dono', 9, false, false)] } as unknown as GuildResources;
  const preview = (overrides: Partial<RoleClonePreview> = {}): RoleClonePreview => ({
    guildId: '10', sourceRoleId: '1', sourceRoleName: 'Moderador', targetRoleId: null, targetRoleName: null,
    targetMembers: 0, permissionCount: 4, administrator: false, channels: [{ name: 'geral', action: 'SET' }],
    automodRules: [], issues: [], blockers: [], missingPermissions: [], steps: 2, fingerprint: 'a'.repeat(64), ...overrides
  });
  const operation = (status: RoleToolOperation['status'], overrides: Partial<RoleToolOperation> = {}) =>
    ({ id: 7, type: 'ROLE_CLONE', status, expectedCount: 2, progressCurrent: 0, progressTotal: 2, errorCode: null, cloneIssues: [], ...overrides }) as RoleToolOperation;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => {
    service = jasmine.createSpyObj<ManagedServersService>('ManagedServersService',
      ['previewRoleClone', 'startRoleClone', 'getRoleToolOperation', 'listRoleToolOperations']);
    service.listRoleToolOperations.and.returnValue(of([]));
    service.previewRoleClone.and.returnValue(of(preview()));
    TestBed.configureTestingModule({
      declarations: [RoleClonePanelComponent], imports: [FormsModule],
      providers: [{ provide: ManagedServersService, useValue: service }]
    });
    fixture = TestBed.createComponent(RoleClonePanelComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('resources', resources);
    fixture.componentRef.setInput('guildId', '10');
    fixture.detectChanges();
    component.sourceRoleId = '1';
    component.selectSource();
  });

  it('offers any role as model, but only editable ones as destination', () => {
    expect(component.sourceRoles.map(item => item.id)).toEqual(['4', '1', '3', '2']);
    expect(component.targetRoles.map(item => item.id)).toEqual(['2']);
    expect(component.newRoleName).toBe('Moderador (cópia)');
  });

  it('clones into a new role and refreshes the role lists when it ends', fakeAsync(() => {
    const cloned = jasmine.createSpy('cloned');
    component.cloned.subscribe(cloned);
    service.startRoleClone.and.returnValue(of(operation('PENDING')));
    service.getRoleToolOperation.and.returnValues(of(operation('RUNNING')), of(operation('PARTIAL', {
      cloneIssues: [{ kind: 'CHANNEL', name: 'staff', reason: 'NO_CHANNEL_ACCESS' }]
    })));
    component.loadPreview();
    expect(service.previewRoleClone).toHaveBeenCalledWith('10', '1', null);
    component.start();
    expect(service.startRoleClone.calls.mostRecent().args[1]).toEqual(
      { sourceRoleId: '1', targetRoleId: null, newRoleName: 'Moderador (cópia)', fingerprint: 'a'.repeat(64) });
    tick(0);
    expect(component.running).toBeTrue();
    expect(cloned).not.toHaveBeenCalled();
    tick(2000);
    fixture.detectChanges();
    expect(cloned).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Cargo clonado em parte');
    expect(text()).toContain('Canal staff');
  }));

  it('requires confirmation before replacing an existing role and says who is affected', () => {
    service.previewRoleClone.and.returnValue(of(preview({ targetRoleId: '2', targetRoleName: 'Trainee', targetMembers: 12 })));
    component.destination = 'existing';
    component.targetRoleId = '2';
    component.loadPreview();
    fixture.detectChanges();
    expect(service.previewRoleClone).toHaveBeenCalledWith('10', '1', '2');
    expect(text()).toContain('12');
    expect(component.canStart).toBeFalse();
    component.confirmed = true;
    expect(component.canStart).toBeTrue();
  });

  it('shows the anti-spam exemption and counts its removal', () => {
    service.previewRoleClone.and.returnValue(of(preview({ channels: [], antispam: 'REMOVE',
      issues: [{ kind: 'ANTISPAM', name: '', reason: 'ANTISPAM_LIMIT' }] })));
    component.loadPreview();
    fixture.detectChanges();
    expect(text()).toContain('Anti-spam do Coddy · deixa de ser isento');
    expect(text()).toContain('Anti-spam do Coddy: já há 50 cargos');
    expect(component.removals).toBe(1);
  });

  it('does not start when the Coddy lacks permissions, and names them', () => {
    service.previewRoleClone.and.returnValue(of(preview({ blockers: ['BOT_MISSING_PERMISSIONS'], missingPermissions: ['ban_members'] })));
    component.loadPreview();
    fixture.detectChanges();
    expect(text()).toContain('Banir membros');
    component.start();
    expect(service.startRoleClone).not.toHaveBeenCalled();
  });

  it('drops a stale preview and resumes a running clone after a reload', () => {
    component.loadPreview();
    service.startRoleClone.and.returnValue(throwError(() => ({ status: 409, error: { message: 'refaça a prévia' } })));
    component.start();
    expect(component.preview).toBeNull();
    expect(component.errorMessage).toBe('refaça a prévia');

    service.listRoleToolOperations.and.returnValue(of([operation('RUNNING')]));
    service.getRoleToolOperation.and.returnValue(of(operation('SUCCEEDED')));
    fixture.componentRef.setInput('guildId', '20');
    fixture.detectChanges();
    expect(component.operation?.id).toBe(7);
  });
});
