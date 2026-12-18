import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { EMPTY, Observable, Subject, concatMap, finalize, from, takeUntil, tap } from 'rxjs';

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
  loadingGrants: boolean;
  loadingMembers: boolean;
}

interface SaveOperation {
  run: () => Observable<unknown>;
  apply: (response: unknown) => void;
  grant?: boolean;
}

export type RoleDetailTab = 'overview' | 'members' | 'access';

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

  private readonly drafts = new Map<number, RoleDraft>();
  private readonly destroy$ = new Subject<void>();
  private reset$ = new Subject<void>();
  private catalogLoading = false;
  private candidateGeneration = 0;

  constructor(
    private readonly capabilities: CommunityCapabilityService,
    private readonly teamRoles: CommunityTeamRolesService,
    private readonly assignments: CommunityTeamAssignmentsService,
    private readonly context: CommunityContextService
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
  get canAssignRole(): boolean { return !!this.role && this.permissions.canAssign(this.role.id); }
  get canViewRoleMembers(): boolean { return !!this.role && this.permissions.canViewMembers(this.role.id); }
  get parentOptions(): CommunityTeamRole[] { return this.role ? this.permissions.parentOptions(this.role) : []; }
  get tabs(): { key: RoleDetailTab; label: string }[] {
    return [
      { key: 'overview', label: 'Visão geral' },
      ...(this.canViewRoleMembers ? [{ key: 'members' as const, label: 'Membros' }] : []),
      ...(this.canEditAccess ? [{ key: 'access' as const, label: 'Acessos' }] : [])
    ];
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
    if (draft && this.canManageRole && !this.saving) draft.fields.active = active;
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

  // ----- save -----
  discard(): void {
    if (this.saving) return;
    for (const draft of this.drafts.values()) {
      draft.fields = { ...draft.persisted };
      if (draft.grants) draft.grants.selected = new Set(draft.grants.persisted);
      if (draft.members) draft.members = { ...draft.members, added: [], removed: new Set<number>() };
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
    if (done) this.saved.emit();
  }

  private buildOperations(communityId: number): SaveOperation[] {
    const removals: SaveOperation[] = [];
    const updates: SaveOperation[] = [];
    const activations: SaveOperation[] = [];
    const grants: SaveOperation[] = [];
    const additions: SaveOperation[] = [];
    const deactivations: SaveOperation[] = [];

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
    return [...removals, ...updates, ...activations, ...grants, ...additions, ...deactivations];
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
    return total;
  }

  private clearMessages(): void {
    this.errorMessage = '';
    this.successMessage = '';
  }
}
