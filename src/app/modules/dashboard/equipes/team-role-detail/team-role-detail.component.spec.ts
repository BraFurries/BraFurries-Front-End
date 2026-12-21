import { CommonModule } from '@angular/common';
import { SimpleChange } from '@angular/core';
import { ComponentFixture, TestBed, discardPeriodicTasks, fakeAsync, tick } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { CommunityCapabilityDefinition, CommunityCapabilityService } from '../../../../core/services/community-capability.service';
import { CommunityContextService } from '../../../../core/services/community-context.service';
import { CommunityTeamAssignmentsService, TeamMemberRef } from '../../../../core/services/community-team-assignments.service';
import { CommunityTeamRole, CommunityTeamRolesService } from '../../../../core/services/community-team-roles.service';
import { CommunityTeamDiscordLinksService } from '../../../../core/services/community-team-discord-links.service';
import { GuildRole, ManagedServersService } from '../../../../core/services/managed-servers.service';
import { TeamRoleDetailComponent, TeamRolePermissions } from './team-role-detail.component';

describe('TeamRoleDetailComponent', () => {
  let fixture: ComponentFixture<TeamRoleDetailComponent>;
  let component: TeamRoleDetailComponent;
  let capabilities: jasmine.SpyObj<CommunityCapabilityService>;
  let teamRoles: jasmine.SpyObj<CommunityTeamRolesService>;
  let assignments: jasmine.SpyObj<CommunityTeamAssignmentsService>;
  let context: { refreshActiveAccess: jasmine.Spy; snapshot: unknown };
  let discordLinks: jasmine.SpyObj<CommunityTeamDiscordLinksService>;
  let managedServers: jasmine.SpyObj<ManagedServersService>;
  let linked: Map<number, string[]>;
  let pending: number;
  let calls: string[];
  let roleGrants: Set<string>;

  const role = (id: number, name: string, parentRoleId: number | null = null, active = true): CommunityTeamRole =>
    ({ id, name, parentRoleId, active, description: null, createdAt: '', updatedAt: '' });
  const roles = [role(1, 'Coordenação'), role(2, 'Moderação', 1)];
  const fox: TeamMemberRef = { userId: 7, displayName: 'Fox', username: 'fox', profileImageUrl: null };
  const dragon: TeamMemberRef = { userId: 8, displayName: 'Dragon', username: 'dragon', profileImageUrl: null };
  const catalog: CommunityCapabilityDefinition[] = [
    { code: 'MEMBERS_VIEW', directGrantAllowed: true, roleGrantAllowed: true, hierarchicalTeamScope: false },
    { code: 'RECRUITMENT_MANAGE_PROCESSES', directGrantAllowed: true, roleGrantAllowed: true, hierarchicalTeamScope: false },
    { code: 'COMMUNITY_ADMIN', directGrantAllowed: true, roleGrantAllowed: false, hierarchicalTeamScope: false }
  ];
  const guildRole = (id: string, name: string, extra: Partial<GuildRole> = {}): GuildRole =>
    ({ id, name, position: 1, managed: false, editableByBot: true, sensitive: false, editableByActor: true, ...extra });
  const guildRoles = [
    guildRole('900', 'Staff'), guildRole('901', 'Moderação'),
    guildRole('902', 'Admin', { sensitive: true }), guildRole('903', 'Bot', { managed: true }),
    guildRole('904', 'Acima do Coddy', { editableByBot: false }), guildRole('905', 'Acima de mim', { editableByActor: false })
  ];
  const permissions: TeamRolePermissions = {
    canManage: () => true, canAssign: () => true, canViewMembers: () => true,
    parentOptions: target => roles.filter(item => item.id !== target.id)
  };

  function open(target: CommunityTeamRole, communityId = 10): void {
    const previousRole = component.role;
    component.communityId = communityId;
    component.roles = roles;
    component.role = target;
    component.permissions = permissions;
    component.canEditAccess = true;
    component.ngOnChanges({ role: new SimpleChange(previousRole, target, !previousRole), roles: new SimpleChange([], roles, true) });
    fixture.detectChanges();
  }

  beforeEach(async () => {
    calls = [];
    roleGrants = new Set(['MEMBERS_VIEW']);
    capabilities = jasmine.createSpyObj('CommunityCapabilityService', ['catalog', 'roleGrants', 'grantRole', 'revokeRole']);
    capabilities.catalog.and.returnValue(of({ capabilities: catalog }));
    capabilities.roleGrants.and.callFake((_c, roleId) => of({ roleId, capabilities: [...roleGrants] }));
    capabilities.grantRole.and.callFake((_c, roleId, code) => { calls.push(`grant ${code}`); roleGrants.add(code); return of({ roleId, capabilities: [...roleGrants] }); });
    capabilities.revokeRole.and.callFake((_c, roleId, code) => { calls.push(`revoke ${code}`); roleGrants.delete(code); return of({ roleId, capabilities: [...roleGrants] }); });
    teamRoles = jasmine.createSpyObj('CommunityTeamRolesService', ['updateCommunity', 'setActiveCommunity']);
    teamRoles.updateCommunity.and.callFake((_c, id) => { calls.push('update'); return of(roles.find(item => item.id === id)!); });
    teamRoles.setActiveCommunity.and.callFake((_c, id, active) => { calls.push(`active ${active}`); return of(roles.find(item => item.id === id)!); });
    assignments = jasmine.createSpyObj('CommunityTeamAssignmentsService', ['listMembersCommunity', 'listMemberCandidatesCommunity', 'assignCommunity', 'removeCommunity']);
    assignments.listMembersCommunity.and.returnValue(of([fox]));
    assignments.listMemberCandidatesCommunity.and.returnValue(of({ items: [fox, dragon], pagination: { page: 1, pageSize: 100, totalElements: 2, totalPages: 1 } }));
    assignments.assignCommunity.and.callFake((_c, _r, userId) => { calls.push(`assign ${userId}`); return of({ roleId: 1, userId, createdAt: null }); });
    assignments.removeCommunity.and.callFake((_c, _r, userId) => { calls.push(`remove ${userId}`); return of(void 0); });
    context = {
      refreshActiveAccess: jasmine.createSpy('refreshActiveAccess').and.returnValue(of(null)),
      snapshot: { activeCommunity: { communityId: 10, networks: [{ type: 'DISCORD', externalId: '555', name: 'BF', active: true }] } }
    };
    linked = new Map([[1, ['900']]]);
    pending = 0;
    const linksOf = (roleId: number) => ({
      roleId,
      ambiguousMembers: 0,
      discordRoles: (linked.get(roleId) ?? []).map(id => ({
        guildId: '555', discordRoleId: id, sensitive: id === '902', counts: { applied: 2, pending, failed: 1 }
      }))
    });
    discordLinks = jasmine.createSpyObj('CommunityTeamDiscordLinksService', ['list', 'add', 'remove', 'divergences']);
    discordLinks.list.and.callFake(() => of([...linked.keys()].map(linksOf)));
    discordLinks.add.and.callFake((_c, roleId, id, confirm) => {
      calls.push(`link ${id}${confirm ? ' confirmed' : ''}`); linked.set(roleId, [...(linked.get(roleId) ?? []), id]); return of(linksOf(roleId));
    });
    discordLinks.remove.and.callFake((_c, roleId, id) => {
      calls.push(`unlink ${id}`); linked.set(roleId, (linked.get(roleId) ?? []).filter(item => item !== id)); return of(linksOf(roleId));
    });
    discordLinks.divergences.and.returnValue(of({ guildId: '555', discordRoleId: '900', items: [{ discordUserId: '77', userId: null, displayName: null }] }));
    managedServers = jasmine.createSpyObj('ManagedServersService', ['getResources']);
    managedServers.getResources.and.returnValue(of({ guildId: '555', roles: guildRoles, channels: [], categories: [],
      botCapabilities: { canManageChannels: true, canManageRoles: true, canApply: true, missingPermissions: [] } }));

    await TestBed.configureTestingModule({
      declarations: [TeamRoleDetailComponent],
      imports: [CommonModule, FormsModule],
      providers: [
        { provide: CommunityCapabilityService, useValue: capabilities },
        { provide: CommunityTeamRolesService, useValue: teamRoles },
        { provide: CommunityTeamAssignmentsService, useValue: assignments },
        { provide: CommunityContextService, useValue: context },
        { provide: CommunityTeamDiscordLinksService, useValue: discordLinks },
        { provide: ManagedServersService, useValue: managedServers }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(TeamRoleDetailComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => fixture.destroy());

  it('keeps access switches stable across change detection and shows the save bar on click', () => {
    open(roles[0]);
    component.selectTab('access');
    fixture.detectChanges();
    const firstInput = fixture.nativeElement.querySelector('input[role="switch"]') as HTMLInputElement;
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[role="switch"]')).toBe(firstInput);

    const label = firstInput.closest('label') as HTMLLabelElement;
    const before = firstInput.checked;
    label.click();
    fixture.detectChanges();
    expect(firstInput.checked).toBe(!before);
    expect(component.pendingCount).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('1 alteração pendente');
  });

  it('stages every kind of change and writes nothing until Save', () => {
    open(roles[0]);
    component.draft!.fields.name = 'Coordenação geral';
    component.setActive(false);
    component.toggleGrant(catalog[1]);
    component.addMember(dragon);
    component.removeMember(component.effectiveMembers[0]);
    fixture.detectChanges();

    expect(component.pendingCount).toBe(5);
    expect(component.hasPending(1)).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('5 alterações pendentes');
    expect(calls).toEqual([]);
  });

  it('removes first, then edits, grants and adds, and deactivates last', () => {
    open(roles[0]);
    component.draft!.fields.name = 'Coordenação geral';
    component.setActive(false);
    component.toggleGrant(catalog[1]);
    component.toggleGrant(catalog[0]);
    component.addMember(dragon);
    component.removeMember(component.effectiveMembers[0]);

    component.save();

    expect(calls).toEqual(['revoke MEMBERS_VIEW', 'remove 7', 'update', 'grant RECRUITMENT_MANAGE_PROCESSES', 'assign 8', 'active false']);
    expect(component.pendingCount).toBe(0);
    expect(component.successMessage).toContain('6 alterações salvas');
    expect(context.refreshActiveAccess).toHaveBeenCalledTimes(1);
  });

  it('keeps changes from several roles and saves them together', () => {
    open(roles[0]);
    component.toggleGrant(catalog[1]);
    open(roles[1]);
    component.draft!.fields.description = 'Cuida da comunidade';
    open(roles[0]);

    expect(component.hasGrant('RECRUITMENT_MANAGE_PROCESSES')).toBeTrue();
    expect(component.hasPending(2)).toBeTrue();
    expect(component.pendingCount).toBe(2);

    component.save();

    expect(calls).toEqual(['update', 'grant RECRUITMENT_MANAGE_PROCESSES']);
    expect(component.pendingCount).toBe(0);
  });

  it('keeps unsaved changes pending and reports progress when a step fails', () => {
    open(roles[0]);
    component.toggleGrant(catalog[1]);
    component.addMember(dragon);
    assignments.assignCommunity.and.returnValue(throwError(() => ({ error: { message: 'Cargo inativo' } })));

    component.save();

    expect(component.errorMessage).toContain('1 de 2 alterações confirmadas');
    expect(component.errorMessage).toContain('Cargo inativo');
    expect(component.pendingCount).toBe(1);
  });

  it('discards staged changes and refuses an empty name', () => {
    open(roles[0]);
    component.draft!.fields.name = '   ';
    fixture.detectChanges();
    expect(component.canSave).toBeFalse();

    component.discard();

    expect(component.draft!.fields.name).toBe('Coordenação');
    expect(component.pendingCount).toBe(0);
  });

  it('does not offer access or members to someone without those permissions', () => {
    component.permissions = { ...permissions, canViewMembers: () => false, canManage: () => false };
    component.canEditAccess = false;
    component.communityId = 10;
    component.role = roles[0];
    component.roles = roles;
    component.ngOnChanges({ role: new SimpleChange(undefined, roles[0], true) });
    fixture.detectChanges();

    expect(component.tabs.map(tab => tab.key)).toEqual(['overview']);
    expect(capabilities.roleGrants).not.toHaveBeenCalled();
    expect(assignments.listMembersCommunity).not.toHaveBeenCalled();
    component.setActive(false);
    expect(component.pendingCount).toBe(0);
  });

  it('drops staged work when the Community changes', () => {
    open(roles[0]);
    component.toggleGrant(catalog[1]);
    expect(component.dirty).toBeTrue();

    component.communityId = 11;
    component.role = undefined;
    component.ngOnChanges({ communityId: new SimpleChange(10, 11, false), role: new SimpleChange(roles[0], undefined, false) });

    expect(component.dirty).toBeFalse();
  });

  it('asks before leaving with unsaved changes', () => {
    open(roles[0]);
    expect(component.canDeactivate()).toBeTrue();
    component.toggleGrant(catalog[1]);
    const confirm = spyOn(window, 'confirm').and.returnValue(false);

    expect(component.canDeactivate()).toBeFalse();
    expect(confirm).toHaveBeenCalled();
  });

  it('stages Discord role links in the overview and saves them with the other changes', () => {
    open(roles[0]);
    fixture.detectChanges();

    expect(component.tabs.map(tab => tab.key)).toEqual(['overview', 'members', 'access']);
    expect(component.showDiscordSection).toBeTrue();
    expect(component.effectiveDiscordRoles).toEqual([{ id: '900', state: 'kept' }]);
    // Below Coddy and below the person's own top role; managed roles never.
    expect(component.availableDiscordRoles.map(role => role.id)).toEqual(['901', '902']);
    expect(component.hasHiddenDiscordRoles).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Cargos no Discord');
    expect(fixture.nativeElement.textContent).toContain('@Staff');

    component.discordRoleToAdd = '901';
    component.addDiscordRole();
    component.removeDiscordRole('900');
    component.addMember(dragon);
    fixture.detectChanges();
    expect(component.pendingCount).toBe(3);
    expect(calls).toEqual([]);

    component.save();

    expect(calls).toEqual(['unlink 900', 'link 901', 'assign 8']);
    expect(component.pendingCount).toBe(0);
    expect(component.effectiveDiscordRoles).toEqual([{ id: '901', state: 'kept' }]);
    // Opened once, refreshed after saving.
    expect(discordLinks.list).toHaveBeenCalledTimes(2);
  });

  it('refreshes sync counts after saving members and while something is pending', fakeAsync(() => {
    pending = 1;
    open(roles[0]);
    component.checkDivergences('900');
    expect(component.linkSummary('900')).toContain('1 pendente');
    const opened = discordLinks.list.calls.count();

    component.addMember(dragon);
    component.save();
    expect(discordLinks.list.calls.count()).toBe(opened + 1);
    expect(component.divergence).toBeNull();

    pending = 0;
    tick(10_000);
    expect(discordLinks.list.calls.count()).toBe(opened + 2);
    expect(component.linkSummary('900')).not.toContain('pendente');
    tick(60_000);
    expect(discordLinks.list.calls.count()).toBe(opened + 2);
    discardPeriodicTasks();
  }));

  it('asks for confirmation before linking an administrative Discord role', () => {
    open(roles[0]);
    const confirm = spyOn(window, 'confirm').and.returnValues(false, true);

    component.discordRoleToAdd = '902';
    component.addDiscordRole();
    expect(component.pendingCount).toBe(0);

    component.discordRoleToAdd = '902';
    component.addDiscordRole();
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(component.linkIsSensitive('902')).toBeTrue();

    component.save();
    expect(calls).toEqual(['link 902 confirmed']);
  });

  it('keeps administrative Discord roles and their members to Community admins and owners', () => {
    linked.set(1, ['902']);
    component.canEditAccess = false;
    open(roles[0]);
    component.canEditAccess = false;
    fixture.detectChanges();

    const admin = component.availableDiscordRoles.find(role => role.id === '902');
    expect(admin).toBeUndefined(); // already linked
    expect(component.canPickDiscordRole(guildRoles[2])).toBeFalse();
    expect(component.hasSensitiveLink).toBeTrue();
    expect(component.canAssignRole).toBeFalse();
    component.addMember(dragon);
    expect(component.pendingCount).toBe(0);
  });

  it('discards staged Discord links and reports divergences without changing anything', () => {
    open(roles[0]);
    component.removeDiscordRole('900');
    component.discard();
    expect(component.pendingCount).toBe(0);

    component.checkDivergences('900');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('sem conta no site');
    expect(calls).toEqual([]);
  });

  it('hides the Discord section when the Community has no Discord server or the role cannot be managed', () => {
    context.snapshot = { activeCommunity: { communityId: 10, networks: [] } };
    open(roles[0]);
    expect(component.showDiscordSection).toBeFalse();
    expect(discordLinks.list).not.toHaveBeenCalled();
  });
});
