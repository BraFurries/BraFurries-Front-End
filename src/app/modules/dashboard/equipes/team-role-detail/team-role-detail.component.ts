import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { EMPTY, Observable, Subject, Subscription, concatMap, finalize, from, takeUntil, tap, timer } from 'rxjs';

import {
  CommunityCapabilityDefinition,
  CommunityCapabilityService
} from '../../../../core/services/community-capability.service';
import { CommunityContextService } from '../../../../core/services/community-context.service';
import {
  CommunityTeamAssignmentsService,
  TeamMemberRef
} from '../../../../core/services/community-team-assignments.service';
import { CommunityTeamRole, CommunityTeamRolesService } from '../../../../core/services/community-team-roles.service';
import {
  CommunityTeamDiscordLinksService,
  TeamDiscordDivergenceReport,
  TeamRoleDiscordLinks
} from '../../../../core/services/community-team-discord-links.service';
import { GuildRole, ManagedServersService } from '../../../../core/services/managed-servers.service';
import { CapabilityGroup, capabilityHelp, capabilityLabel, groupCapabilities } from '../../shared/capability-labels';

export interface TeamRolePermissions {
  canManage(roleId: number): boolean;
  canAssign(roleId: number): boolean;
  canViewMembers(roleId: number): boolean;
  parentOptions(role: CommunityTeamRole): CommunityTeamRole[];
}

interface RoleFields {
  name: string;
  description: string;
  parentRoleId: number | null;
  active: boolean;
}

interface RoleDraft {
  persisted: RoleFields;
  fields: RoleFields;
  grants?: { persisted: Set<string>; selected: Set<string> };
  members?: { persisted: TeamMemberRef[]; added: TeamMemberRef[]; removed: Set<number> };
  /** Linked Discord role IDs; `confirmed` holds sensitive roles confirmed in this session. */
  discord?: { persisted: string[]; selected: string[]; confirmed: Set<string> };
  loadingGrants: boolean;
  loadingMembers: boolean;
}

interface SaveOperation {
  run: () => Observable<unknown>;
  apply: (response: unknown) => void;
  grant?: boolean;
}

export type RoleDetailTab = 'overview' | 'members' | 'access';

export type DiscordLinkState = 'kept' | 'added' | 'removed';

/**
 * One workspace for a team role. Every edit (data, status, members and access) stays staged
 * and is confirmed together with a single save, across as many roles as the person visits.
 */
@Component({
  selector: 'app-team-role-detail',
  standalone: false,
  host: { class: 'block' },
  templateUrl: './team-role-detail.component.html'
})
export class TeamRoleDetailComponent implements OnChanges, OnDestroy {
  @Input() communityId: number | null = null;
  @Input() role?: CommunityTeamRole;
  @Input() roles: CommunityTeamRole[] = [];
  @Input() permissions!: TeamRolePermissions;
  @Input() canEditAccess = false;
  /** With the org chart there is no list to fill the space, so the panel only shows once a role is picked. */
  @Input() hideWhenEmpty = false;
  @Output() saved = new EventEmitter<void>();
  @Output() deleteRequested = new EventEmitter<CommunityTeamRole>();
  @Output() closed = new EventEmitter<void>();

  tab: RoleDetailTab = 'overview';
  catalog: CommunityCapabilityDefinition[] = [];
  candidates: TeamMemberRef[] = [];
  candidateTotal = 0;
  candidateSearch = '';
  candidatesSearched = false;
  searchingCandidates = false;
  saving = false;
  errorMessage = '';
  successMessage = '';
  guildRoles: GuildRole[] = [];
  guildRolesLoading = false;
  guildRolesError = '';
  discordRoleToAdd = '';
  divergence: { discordRoleId: string; loading: boolean; report?: TeamDiscordDivergenceReport; error?: string } | null = null;

  /** Persisted links of every role in the Community, with their sync counts. */
  private links: Map<number, TeamRoleDiscordLinks> | null = null;
  private linksLoading = false;
  /** While something is pending, refresh the sync counts for a few minutes. */
  private linksPoll?: Subscription;
  private linksPollsLeft = 0;
  private static readonly LINKS_POLL_MS = 10_000;
  private static readonly LINKS_POLL_MAX = 18;
  private readonly drafts = new Map<number, RoleDraft>();
  private readonly destroy$ = new Subject<void>();
  private reset$ = new Subject<void>();
  private catalogLoading = false;
  private candidateGeneration = 0;

  constructor(
    private readonly capabilities: CommunityCapabilityService,
    private readonly teamRoles: CommunityTeamRolesService,
    private readonly assignments: CommunityTeamAssignmentsService,
    private readonly context: CommunityContextService,
    private readonly discordLinks: CommunityTeamDiscordLinksService,
    private readonly managedServers: ManagedServersService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['communityId'] && !changes['communityId'].firstChange) this.resetAll();
    if (changes['roles']) this.syncWithRoles();
    if (changes['role'] || changes['communityId'] || changes['canEditAccess']) this.openRole();
  }

  ngOnDestroy(): void {
    this.reset$.next();
    this.destroy$.next();
    this.destroy$.complete();
  }

  get cardClass(): string {
    const base = 'min-w-0 rounded-xl border border-gray-200 bg-white p-4';
    if (this.role) return base;
    return base + (this.hideWhenEmpty ? ' hidden' : ' hidden lg:block');
  }

  get draft(): RoleDraft | undefined {
    return this.role ? this.drafts.get(this.role.id) : undefined;
  }

  get canManageRole(): boolean { return !!this.role && this.permissions.canManage(this.role.id); }
  /** Members of a role linked to an administrative Discord role: Community admin or owner only. */
  get canAssignRole(): boolean {
    return !!this.role && this.permissions.canAssign(this.role.id) && (this.canEditAccess || !this.hasSensitiveLink);
  }
  get hasSensitiveLink(): boolean {
    const roleId = this.role?.id;
    return roleId !== undefined && !!this.links?.get(roleId)?.discordRoles.some(link => link.sensitive);
  }
  /** The Discord section lives in the overview, for whoever manages the role. */
  get showDiscordSection(): boolean { return this.canManageRole && !!this.discordGuildId; }
  get ambiguousMembers(): number {
    const roleId = this.role?.id;
    return roleId === undefined ? 0 : this.links?.get(roleId)?.ambiguousMembers ?? 0;
  }
  get canViewRoleMembers(): boolean { return !!this.role && this.permissions.canViewMembers(this.role.id); }
  get parentOptions(): CommunityTeamRole[] { return this.role ? this.permissions.parentOptions(this.role) : []; }
  get tabs(): { key: RoleDetailTab; label: string }[] {
    return [
      { key: 'overview', label: 'Visão geral' },
      ...(this.canViewRoleMembers ? [{ key: 'members' as const, label: 'Membros' }] : []),
      ...(this.canEditAccess ? [{ key: 'access' as const, label: 'Acessos' }] : [])
    ];
  }

  /** The Community's active Discord server, if any. */
  get discordGuildId(): string | null {
    const community = this.context.snapshot?.activeCommunity;
    if (!community || community.communityId !== this.communityId) return null;
    const network = community.networks?.find(item => item.type === 'DISCORD' && item.active !== false);
    return network?.externalId ?? null;
  }

  private groupsCache: { catalog: CommunityCapabilityDefinition[]; value: CapabilityGroup[] } | null = null;

  /** Memoized: a fresh array on every change detection would make *ngFor rebuild the switches and swallow clicks. */
  get accessGroups(): CapabilityGroup[] {
    if (this.groupsCache?.catalog === this.catalog) return this.groupsCache.value;
    const value = groupCapabilities(this.catalog.filter(definition => definition.roleGrantAllowed));
    this.groupsCache = { catalog: this.catalog, value };
    return value;
  }

  trackByTitle(_index: number, group: CapabilityGroup): string { return group.title; }
  trackByCode(_index: number, definition: CommunityCapabilityDefinition): string { return definition.code; }

  get pendingCount(): number {
    let total = 0;
    for (const draft of this.drafts.values()) total += this.countPending(draft);
    return total;
  }

  get dirty(): boolean { return this.pendingCount > 0; }

  get canSave(): boolean {
    return this.dirty && !this.saving && this.communityId !== null
      && [...this.drafts.values()].every(draft => this.countPending(draft) === 0 || !!draft.fields.name.trim());
  }

  hasPending(roleId: number): boolean {
    const draft = this.drafts.get(roleId);
    return !!draft && this.countPending(draft) > 0;
  }

  /** Blocks leaving the screen with unsaved changes. */
  canDeactivate(): boolean {
    if (this.saving) return false;
    if (!this.dirty) return true;
    return typeof window === 'undefined'
      || window.confirm('Há alterações de cargos não salvas. Deseja sair e descartá-las?');
  }

  selectTab(tab: RoleDetailTab): void {
    this.tab = tab;
  }

  // ----- overview -----
  fieldPending(field: keyof RoleFields): boolean {
    const draft = this.draft;
    return !!draft && this.normalized(draft.fields, field) !== this.normalized(draft.persisted, field);
  }

  setActive(active: boolean): void {
    const draft = this.draft;
    if (!draft || !this.canManageRole || this.saving) return;
    if (active && !draft.persisted.active && this.hasSensitiveLink && !this.canEditAccess) {
      this.errorMessage = 'Só o administrador da comunidade ou o dono pode reativar um cargo com cargos administrativos do Discord.';
      return;
    }
    draft.fields.active = active;
  }

  // ----- members -----
  get effectiveMembers(): { member: TeamMemberRef; state: 'kept' | 'added' | 'removed' }[] {
    const members = this.draft?.members;
    if (!members) return [];
    return [
      ...members.persisted.map(member => ({ member, state: members.removed.has(member.userId) ? 'removed' as const : 'kept' as const })),
      ...members.added.map(member => ({ member, state: 'added' as const }))
    ];
  }

  get availableCandidates(): TeamMemberRef[] {
    const members = this.draft?.members;
    if (!members) return this.candidates;
    const present = new Set([
      ...members.persisted.filter(member => !members.removed.has(member.userId)).map(member => member.userId),
      ...members.added.map(member => member.userId)
    ]);
    return this.candidates.filter(candidate => !present.has(candidate.userId));
  }

  searchCandidates(): void {
    const role = this.role;
    if (!role || this.communityId === null || !this.canAssignRole || !this.candidateSearch.trim()) return;
    const communityId = this.communityId;
    const generation = ++this.candidateGeneration;
    this.searchingCandidates = true;
    this.assignments.listMemberCandidatesCommunity(communityId, role.id, 1, 100, this.candidateSearch)
      .pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
        next: response => {
          if (generation !== this.candidateGeneration || this.role?.id !== role.id) return;
          this.candidates = response.items;
          this.candidateTotal = response.pagination.totalElements;
          this.candidatesSearched = true;
          this.searchingCandidates = false;
        },
        error: error => {
          if (generation !== this.candidateGeneration) return;
          this.searchingCandidates = false;
          this.errorMessage = error?.error?.message || 'Não foi possível carregar os candidatos deste cargo.';
        }
      });
  }

  addMember(member: TeamMemberRef): void {
    const members = this.draft?.members;
    if (!members || !this.canAssignRole || this.saving) return;
    if (members.removed.has(member.userId)) {
      members.removed.delete(member.userId);
    } else if (!members.persisted.some(item => item.userId === member.userId)
      && !members.added.some(item => item.userId === member.userId)) {
      members.added = [...members.added, member];
    }
    this.clearMessages();
  }

  removeMember(entry: { member: TeamMemberRef; state: 'kept' | 'added' | 'removed' }): void {
    const members = this.draft?.members;
    if (!members || !this.canAssignRole || this.saving) return;
    if (entry.state === 'added') {
      members.added = members.added.filter(item => item.userId !== entry.member.userId);
    } else {
      members.removed.add(entry.member.userId);
    }
    this.clearMessages();
  }

  undoRemoval(member: TeamMemberRef): void {
    this.draft?.members?.removed.delete(member.userId);
  }

  // ----- access -----
  hasGrant(code: string): boolean {
    return this.draft?.grants?.selected.has(code) === true;
  }

  grantPending(code: string): boolean {
    const grants = this.draft?.grants;
    return !!grants && grants.selected.has(code) !== grants.persisted.has(code);
  }

  toggleGrant(definition: CommunityCapabilityDefinition): void {
    const grants = this.draft?.grants;
    if (!grants || !this.canEditAccess || this.saving || !definition.roleGrantAllowed) return;
    if (grants.selected.has(definition.code)) grants.selected.delete(definition.code);
    else grants.selected.add(definition.code);
    this.clearMessages();
  }

  label(code: string): string { return capabilityLabel(code); }
  help(definition: CommunityCapabilityDefinition): string { return capabilityHelp(definition); }

  // ----- discord -----
  get effectiveDiscordRoles(): { id: string; state: DiscordLinkState }[] {
    const state = this.draft?.discord;
    if (!state) return [];
    return [
      ...state.persisted.map(id => ({ id, state: state.selected.includes(id) ? 'kept' as const : 'removed' as const })),
      ...state.selected.filter(id => !state.persisted.includes(id)).map(id => ({ id, state: 'added' as const }))
    ];
  }

  /**
   * Roles Coddy can assign, not integration-managed and below the person's own top role on
   * Discord. Administrative ones are listed, but only admins/owners can pick them.
   */
  get availableDiscordRoles(): GuildRole[] {
    const selected = new Set(this.draft?.discord?.selected ?? []);
    return this.guildRoles.filter(role => role.editableByBot && !role.managed && role.editableByActor === true
      && !selected.has(role.id));
  }

  isSensitiveRole(role: GuildRole): boolean { return role.sensitive !== false; }

  canPickDiscordRole(role: GuildRole): boolean { return !this.isSensitiveRole(role) || this.canEditAccess; }

  get hasHiddenDiscordRoles(): boolean {
    return this.guildRoles.some(role => role.editableByBot && !role.managed && role.editableByActor !== true);
  }

  linkIsSensitive(id: string): boolean {
    const roleId = this.role?.id;
    const saved = roleId === undefined ? undefined
      : this.links?.get(roleId)?.discordRoles.find(link => link.discordRoleId === id);
    if (saved) return saved.sensitive;
    const live = this.guildRoles.find(role => role.id === id);
    return !!live && this.isSensitiveRole(live);
  }

  discordRoleName(id: string): string {
    return this.guildRoles.find(role => role.id === id)?.name ?? (this.guildRolesLoading ? '…' : 'Cargo não encontrado no servidor');
  }

  /** Sync state of a saved link, e.g. "2 aplicados · 1 aguardando (fora do servidor ou erro)". */
  linkSummary(id: string): string {
    const roleId = this.role?.id;
    const counts = roleId === undefined ? null
      : this.links?.get(roleId)?.discordRoles.find(link => link.discordRoleId === id)?.counts;
    if (!counts) return '';
    const parts = [`${counts.applied} ${counts.applied === 1 ? 'aplicado' : 'aplicados'}`];
    if (counts.pending) parts.push(`${counts.pending} ${counts.pending === 1 ? 'pendente' : 'pendentes'}`);
    if (counts.failed) parts.push(`${counts.failed} aguardando (fora do servidor ou erro)`);
    return parts.join(' · ');
  }

  addDiscordRole(): void {
    const state = this.draft?.discord;
    const id = this.discordRoleToAdd;
    if (!state || !id || !this.canManageRole || this.saving || state.selected.includes(id)) return;
    const role = this.guildRoles.find(item => item.id === id);
    if (!role || !this.canPickDiscordRole(role)) return;
    if (this.isSensitiveRole(role)) {
      const confirmed = typeof window !== 'undefined' && window.confirm(
        `O cargo @${role.name} tem permissões administrativas no Discord. `
        + 'Todos que receberem este cargo interno ganharão essas permissões no servidor. Deseja vincular mesmo assim?');
      if (!confirmed) return;
      state.confirmed.add(id);
    }
    state.selected = [...state.selected, id];
    this.discordRoleToAdd = '';
    this.clearMessages();
  }

  removeDiscordRole(id: string): void {
    const state = this.draft?.discord;
    if (!state || !this.canManageRole || this.saving) return;
    state.selected = state.selected.filter(item => item !== id);
    state.confirmed.delete(id);
    if (this.divergence?.discordRoleId === id) this.divergence = null;
    this.clearMessages();
  }

  undoDiscordRemoval(id: string): void {
    const state = this.draft?.discord;
    if (state && !state.selected.includes(id)) state.selected = [...state.selected, id];
  }

  checkDivergences(id: string): void {
    const role = this.role;
    if (!role || this.communityId === null) return;
    const report = { discordRoleId: id, loading: true } as NonNullable<TeamRoleDetailComponent['divergence']>;
    this.divergence = report;
    this.discordLinks.divergences(this.communityId, role.id, id)
      .pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
        next: result => { if (this.divergence === report) this.divergence = { discordRoleId: id, loading: false, report: result }; },
        error: error => {
          if (this.divergence === report) {
            this.divergence = { discordRoleId: id, loading: false,
              error: error?.error?.message || 'Não foi possível consultar o servidor agora.' };
          }
        }
      });
  }

  // ----- save -----
  discard(): void {
    if (this.saving) return;
    for (const draft of this.drafts.values()) {
      draft.fields = { ...draft.persisted };
      if (draft.grants) draft.grants.selected = new Set(draft.grants.persisted);
      if (draft.members) draft.members = { ...draft.members, added: [], removed: new Set<number>() };
      if (draft.discord) draft.discord = { ...draft.discord, selected: [...draft.discord.persisted], confirmed: new Set<string>() };
    }
    this.errorMessage = '';
    this.successMessage = 'Alterações não salvas descartadas.';
  }

  save(): void {
    if (!this.canSave || this.communityId === null) return;
    const communityId = this.communityId;
    const operations = this.buildOperations(communityId);
    if (!operations.length) return;
    this.saving = true;
    this.clearMessages();
    let done = 0;
    let grantsDone = false;

    from(operations).pipe(
      concatMap(operation => {
        if (communityId !== this.communityId) return EMPTY;
        return operation.run().pipe(tap(response => {
          operation.apply(response);
          done++;
          if (operation.grant) grantsDone = true;
        }));
      }),
      takeUntil(this.reset$),
      takeUntil(this.destroy$),
      finalize(() => { this.saving = false; })
    ).subscribe({
      complete: () => {
        if (communityId !== this.communityId) return;
        this.afterSave(done, grantsDone);
        this.successMessage = `${done} ${done === 1 ? 'alteração salva' : 'alterações salvas'} com sucesso.`;
      },
      error: error => {
        if (communityId !== this.communityId) return;
        this.afterSave(done, grantsDone);
        this.errorMessage = `${done} de ${operations.length} alterações confirmadas. `
          + (error?.error?.message || 'Não foi possível concluir o salvamento. O restante continua pendente.');
      }
    });
  }

  private afterSave(done: number, grantsDone: boolean): void {
    if (grantsDone) {
      this.context.refreshActiveAccess().pipe(takeUntil(this.destroy$), takeUntil(this.reset$)).subscribe({
        error: () => { this.errorMessage ||= 'Alterações salvas, mas não foi possível atualizar o acesso da sessão.'; }
      });
    }
    if (done) {
      // Assignments and links change who must hold each Discord role: show fresh state.
      this.divergence = null;
      this.linksPollsLeft = TeamRoleDetailComponent.LINKS_POLL_MAX;
      this.loadLinks(true);
      this.saved.emit();
    }
  }

  private buildOperations(communityId: number): SaveOperation[] {
    const removals: SaveOperation[] = [];
    const updates: SaveOperation[] = [];
    const activations: SaveOperation[] = [];
    const grants: SaveOperation[] = [];
    const additions: SaveOperation[] = [];
    const deactivations: SaveOperation[] = [];
    const discordLinks: SaveOperation[] = [];

    for (const [roleId, draft] of this.drafts) {
      const { fields, persisted } = draft;
      if (this.normalized(fields, 'name') !== this.normalized(persisted, 'name')
        || this.normalized(fields, 'description') !== this.normalized(persisted, 'description')
        || fields.parentRoleId !== persisted.parentRoleId) {
        const next = { ...fields, name: fields.name.trim(), description: fields.description.trim() };
        updates.push({
          run: () => this.teamRoles.updateCommunity(communityId, roleId, {
            name: next.name, description: next.description || null, parentRoleId: next.parentRoleId
          }),
          apply: () => {
            draft.persisted = { ...draft.persisted, name: next.name, description: next.description, parentRoleId: next.parentRoleId };
          }
        });
      }
      if (fields.active !== persisted.active) {
        const target = fields.active;
        const operation: SaveOperation = {
          run: () => this.teamRoles.setActiveCommunity(communityId, roleId, target),
          apply: () => { draft.persisted = { ...draft.persisted, active: target }; }
        };
        (target ? activations : deactivations).push(operation);
      }
      if (draft.grants) {
        const state = draft.grants;
        for (const code of new Set([...state.persisted, ...state.selected])) {
          const granted = state.selected.has(code);
          if (granted === state.persisted.has(code)) continue;
          const operation: SaveOperation = {
            grant: true,
            run: () => granted
              ? this.capabilities.grantRole(communityId, roleId, code)
              : this.capabilities.revokeRole(communityId, roleId, code),
            apply: response => { state.persisted = new Set((response as { capabilities: string[] }).capabilities); }
          };
          (granted ? grants : removals).push(operation);
        }
      }
      if (draft.discord) {
        const state = draft.discord;
        const applyLinks = (response: unknown) => {
          const result = response as TeamRoleDiscordLinks;
          this.links?.set(roleId, result);
          const ids = result.discordRoles.map(link => link.discordRoleId);
          // Keep unsaved choices of this role; only the confirmed set moves.
          const pendingAdds = state.selected.filter(id => !state.persisted.includes(id) && !ids.includes(id));
          const pendingRemovals = state.persisted.filter(id => !state.selected.includes(id) && ids.includes(id));
          state.persisted = ids;
          state.selected = [...ids.filter(id => !pendingRemovals.includes(id)), ...pendingAdds];
        };
        for (const id of state.persisted.filter(item => !state.selected.includes(item))) {
          removals.push({ run: () => this.discordLinks.remove(communityId, roleId, id), apply: applyLinks });
        }
        for (const id of state.selected.filter(item => !state.persisted.includes(item))) {
          discordLinks.push({
            run: () => this.discordLinks.add(communityId, roleId, id, state.confirmed.has(id)), apply: applyLinks
          });
        }
      }
      if (draft.members) {
        const state = draft.members;
        for (const member of state.persisted.filter(item => state.removed.has(item.userId))) {
          removals.push({
            run: () => this.assignments.removeCommunity(communityId, roleId, member.userId),
            apply: () => {
              state.persisted = state.persisted.filter(item => item.userId !== member.userId);
              state.removed.delete(member.userId);
            }
          });
        }
        for (const member of state.added) {
          additions.push({
            run: () => this.assignments.assignCommunity(communityId, roleId, member.userId),
            apply: () => {
              state.persisted = [...state.persisted, member];
              state.added = state.added.filter(item => item.userId !== member.userId);
            }
          });
        }
      }
    }
    // Remove first so a failure never leaves broader access; deactivate only after new members land.
    return [...removals, ...updates, ...activations, ...grants, ...discordLinks, ...additions, ...deactivations];
  }

  // ----- loading -----
  private openRole(): void {
    const role = this.role;
    this.errorMessage = '';
    this.candidates = [];
    this.candidateTotal = 0;
    this.candidateSearch = '';
    this.candidatesSearched = false;
    if (!role || this.communityId === null) return;
    const draft = this.drafts.get(role.id) ?? this.createDraft(role);
    if (!this.tabs.some(item => item.key === this.tab)) this.tab = 'overview';
    this.loadMembers(role, draft);
    this.loadGrants(role, draft);
    this.loadCatalog();
    if (this.divergence) this.divergence = null;
    this.discordRoleToAdd = '';
    this.linksPollsLeft = TeamRoleDetailComponent.LINKS_POLL_MAX;
    this.loadLinks(true);
    if (this.showDiscordSection) this.loadGuildRoles();
  }

  /** {@code refresh}: fetch current sync counts even when links are already known. */
  private loadLinks(refresh = false): void {
    const communityId = this.communityId;
    const role = this.role;
    if (communityId === null || !role || !this.permissions.canManage(role.id) || !this.discordGuildId) return;
    if (this.links && !refresh) { this.ensureDiscordDraft(); return; }
    if (this.linksLoading) return;
    this.linksLoading = true;
    this.linksPoll?.unsubscribe();
    this.discordLinks.list(communityId).pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
      next: items => {
        this.linksLoading = false;
        if (communityId !== this.communityId) return;
        this.links = new Map(items.map(item => [item.roleId, item]));
        this.ensureDiscordDraft();
        this.pollWhilePending();
      },
      error: error => {
        this.linksLoading = false;
        this.errorMessage = error?.error?.message || 'Não foi possível carregar os cargos do Discord vinculados.';
      }
    });
  }

  private pollWhilePending(): void {
    const roleId = this.role?.id;
    const pending = roleId !== undefined
      && !!this.links?.get(roleId)?.discordRoles.some(link => link.counts.pending > 0);
    if (!pending || this.linksPollsLeft <= 0) return;
    this.linksPollsLeft--;
    this.linksPoll = timer(TeamRoleDetailComponent.LINKS_POLL_MS)
      .pipe(takeUntil(this.reset$), takeUntil(this.destroy$))
      .subscribe(() => this.loadLinks(true));
  }

  private ensureDiscordDraft(): void {
    const draft = this.draft;
    const role = this.role;
    if (!draft || !role || draft.discord || !this.links) return;
    const ids = (this.links.get(role.id)?.discordRoles ?? []).map(link => link.discordRoleId);
    draft.discord = { persisted: ids, selected: [...ids], confirmed: new Set<string>() };
  }

  private loadGuildRoles(): void {
    const guildId = this.discordGuildId;
    if (!guildId || this.guildRoles.length || this.guildRolesLoading) return;
    this.guildRolesLoading = true;
    this.guildRolesError = '';
    this.managedServers.getResources(guildId).pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
      next: resources => {
        this.guildRolesLoading = false;
        this.guildRoles = resources.roles ?? [];
      },
      error: error => {
        this.guildRolesLoading = false;
        this.guildRolesError = error?.error?.message
          || 'Não foi possível carregar os cargos do servidor. É preciso gerenciar o servidor no Discord.';
      }
    });
  }

  private createDraft(role: CommunityTeamRole): RoleDraft {
    const persisted = this.fieldsOf(role);
    const draft: RoleDraft = { persisted, fields: { ...persisted }, loadingGrants: false, loadingMembers: false };
    this.drafts.set(role.id, draft);
    return draft;
  }

  private loadMembers(role: CommunityTeamRole, draft: RoleDraft): void {
    const communityId = this.communityId;
    if (communityId === null || draft.members || draft.loadingMembers || !this.permissions.canViewMembers(role.id)) return;
    draft.loadingMembers = true;
    this.assignments.listMembersCommunity(communityId, role.id)
      .pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
        next: members => {
          draft.loadingMembers = false;
          draft.members = { persisted: members, added: [], removed: new Set<number>() };
        },
        error: error => {
          draft.loadingMembers = false;
          this.errorMessage = error?.error?.message || 'Não foi possível carregar os membros do cargo.';
        }
      });
  }

  private loadGrants(role: CommunityTeamRole, draft: RoleDraft): void {
    const communityId = this.communityId;
    if (communityId === null || !this.canEditAccess || draft.grants || draft.loadingGrants) return;
    draft.loadingGrants = true;
    this.capabilities.roleGrants(communityId, role.id)
      .pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
        next: response => {
          draft.loadingGrants = false;
          draft.grants = { persisted: new Set(response.capabilities), selected: new Set(response.capabilities) };
        },
        error: error => {
          draft.loadingGrants = false;
          this.errorMessage = error?.error?.message || 'Não foi possível carregar os acessos deste cargo.';
        }
      });
  }

  private loadCatalog(): void {
    const communityId = this.communityId;
    if (communityId === null || !this.canEditAccess || this.catalog.length || this.catalogLoading) return;
    this.catalogLoading = true;
    this.capabilities.catalog(communityId).pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
      next: response => { this.catalogLoading = false; this.catalog = response.capabilities; },
      error: () => { this.catalogLoading = false; this.errorMessage = 'Não foi possível carregar o catálogo de acessos.'; }
    });
  }

  private syncWithRoles(): void {
    const byId = new Map(this.roles.map(role => [role.id, role]));
    for (const [id, draft] of this.drafts) {
      const fresh = byId.get(id);
      if (!fresh) { this.drafts.delete(id); continue; }
      if (this.countPending(draft) === 0) {
        draft.persisted = this.fieldsOf(fresh);
        draft.fields = { ...draft.persisted };
      } else {
        draft.persisted = { ...draft.persisted, active: fresh.active };
      }
    }
  }

  private resetAll(): void {
    this.reset$.next();
    this.drafts.clear();
    this.catalog = [];
    this.catalogLoading = false;
    this.links = null;
    this.linksLoading = false;
    this.guildRoles = [];
    this.guildRolesLoading = false;
    this.guildRolesError = '';
    this.divergence = null;
    this.candidates = [];
    this.saving = false;
    this.clearMessages();
  }

  // ----- helpers -----
  private fieldsOf(role: CommunityTeamRole): RoleFields {
    return { name: role.name, description: role.description ?? '', parentRoleId: role.parentRoleId, active: role.active };
  }

  private normalized(fields: RoleFields, field: keyof RoleFields): string | number | boolean | null {
    const value = fields[field];
    return typeof value === 'string' ? value.trim() : value;
  }

  private countPending(draft: RoleDraft): number {
    let total = 0;
    for (const field of ['name', 'description', 'parentRoleId', 'active'] as (keyof RoleFields)[]) {
      if (this.normalized(draft.fields, field) !== this.normalized(draft.persisted, field)) total++;
    }
    if (draft.grants) {
      total += [...new Set([...draft.grants.persisted, ...draft.grants.selected])]
        .filter(code => draft.grants!.selected.has(code) !== draft.grants!.persisted.has(code)).length;
    }
    if (draft.members) total += draft.members.added.length + draft.members.removed.size;
    if (draft.discord) {
      const { persisted, selected } = draft.discord;
      total += selected.filter(id => !persisted.includes(id)).length + persisted.filter(id => !selected.includes(id)).length;
    }
    return total;
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }
}
