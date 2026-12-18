import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, forkJoin, takeUntil } from 'rxjs';
import {
  AccessInvite,
  AccessInviteFilter,
  AccessInviteService,
  CreatorStudioInviteGrant
} from '../../../core/services/access-invite.service';
import {
  PlatformAccess,
  PlatformAccessService,
  PlatformPermissionDefinition,
  PlatformTeamRole
} from '../../../core/services/platform-access.service';

export function utcDateLabel(value: string | null | undefined): string {
  if (!value) return '';
  // The API serializes UTC LocalDateTime values without a zone suffix.
  const iso = /(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`;
  const date = new Date(iso);
  return isNaN(date.getTime()) ? '' : date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

/** Owner-only: single-use registration links with preset access. */
@Component({
  selector: 'app-admin-access-invites',
  standalone: false,
  templateUrl: './admin-access-invites.component.html'
})
export class AdminAccessInvitesComponent implements OnInit, OnDestroy {
  readonly filters: { key: AccessInviteFilter; label: string }[] = [
    { key: 'ACTIVE', label: 'Ativos' },
    { key: 'REDEEMED', label: 'Usados' },
    { key: 'EXPIRED', label: 'Expirados' },
    { key: 'REVOKED', label: 'Cancelados' },
    { key: 'ALL', label: 'Todos' }
  ];
  readonly statusLabels: Record<string, string> = {
    ACTIVE: 'Ativo', REDEEMED: 'Usado', EXPIRED: 'Expirado', REVOKED: 'Cancelado'
  };
  readonly studioLabels: Record<CreatorStudioInviteGrant, string> = {
    FREE: 'Creator Studio Free', PILOT_PRO: 'Creator Studio Pro vitalício'
  };
  readonly pageSize = 25;

  access: PlatformAccess | null = null;
  permissionGroups: { label: string; permissions: PlatformPermissionDefinition[] }[] = [];
  roles: PlatformTeamRole[] = [];
  invites: AccessInvite[] = [];
  filter: AccessInviteFilter = 'ACTIVE';
  page = 1;
  total = 0;

  loading = true;
  loadingList = false;
  saving = false;
  errorMessage = '';
  successMessage = '';

  // Form
  label = '';
  expiresInDays = 7;
  platformApproval = false;
  selectedPermissions = new Set<string>();
  selectedRoles = new Set<number>();
  creatorStudio: CreatorStudioInviteGrant | null = null;

  /** Shown once after creation or renewal; never stored. */
  issuedLink: string | null = null;
  issuedLabel = '';
  copied = false;

  private readonly destroy$ = new Subject<void>();

  constructor(private readonly invitesApi: AccessInviteService,
              private readonly platform: PlatformAccessService) {}

  ngOnInit(): void {
    this.platform.myAccess().pipe(takeUntil(this.destroy$)).subscribe({
      next: access => {
        this.access = access;
        if (!access.enabled || !access.owner) { this.loading = false; return; }
        forkJoin({ catalog: this.platform.permissionCatalog(), roles: this.platform.teamRoles() })
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: ({ catalog, roles }) => {
              this.groupCatalog(catalog);
              this.roles = roles.filter(role => role.active);
              this.loading = false;
              this.loadList(1);
            },
            error: () => { this.loading = false; this.errorMessage = 'Não foi possível carregar permissões e cargos.'; }
          });
      },
      error: () => { this.loading = false; this.access = null; }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private groupCatalog(catalog: PlatformPermissionDefinition[]): void {
    const groups = new Map<string, PlatformPermissionDefinition[]>();
    for (const permission of catalog) {
      const area = permission.area === 'COMMERCE' ? 'Gestão Comercial'
        : permission.area === 'PARTNERS' ? 'Parcerias' : permission.area;
      groups.set(area, [...(groups.get(area) ?? []), permission]);
    }
    this.permissionGroups = Array.from(groups, ([label, permissions]) => ({ label, permissions }));
  }

  // ---------------------------------------------------------------- form

  togglePermission(code: string, checked: boolean): void {
    checked ? this.selectedPermissions.add(code) : this.selectedPermissions.delete(code);
  }

  toggleRole(id: number, checked: boolean): void {
    checked ? this.selectedRoles.add(id) : this.selectedRoles.delete(id);
  }

  /** Permission areas are collapsed by default to keep the form short. */
  expandedAreas = new Set<string>();

  toggleArea(label: string): void {
    this.expandedAreas.has(label) ? this.expandedAreas.delete(label) : this.expandedAreas.add(label);
  }

  selectedIn(group: { permissions: PlatformPermissionDefinition[] }): number {
    return group.permissions.filter(permission => this.selectedPermissions.has(permission.code)).length;
  }

  toggleWholeArea(group: { permissions: PlatformPermissionDefinition[] }): void {
    const all = this.selectedIn(group) === group.permissions.length;
    for (const permission of group.permissions) this.togglePermission(permission.code, !all);
  }

  /** Permissions granted by the chosen roles; only these can take effect. */
  get rolePermissionCodes(): string[] {
    const known = new Set(this.permissionGroups.flatMap(group => group.permissions.map(p => p.code)));
    return [...new Set(this.roles.filter(role => this.selectedRoles.has(role.roleId))
      .flatMap(role => role.permissions))].filter(code => known.has(code));
  }

  useRolePermissions(): void {
    this.selectedPermissions = new Set(this.rolePermissionCodes);
  }

  /** Personal permissions require approval, so the API implies it. */
  get approvalImplied(): boolean {
    return this.selectedPermissions.size > 0;
  }

  /**
   * A platform permission only works when a Team role also grants it.
   * Lists chosen permissions that none of the chosen roles cover.
   */
  get uncoveredPermissions(): string[] {
    const covered = new Set(this.roles.filter(role => this.selectedRoles.has(role.roleId))
      .flatMap(role => role.permissions));
    return this.permissionGroups.flatMap(group => group.permissions)
      .filter(permission => this.selectedPermissions.has(permission.code) && !covered.has(permission.code))
      .map(permission => permission.label);
  }

  get canCreate(): boolean {
    const label = this.label.trim();
    const hasGrant = this.platformApproval || this.selectedPermissions.size > 0
      || this.selectedRoles.size > 0 || this.creatorStudio !== null;
    return !this.saving && label.length > 0 && label.length <= 120 && hasGrant
      && Number.isInteger(this.expiresInDays) && this.expiresInDays >= 1 && this.expiresInDays <= 90;
  }

  create(): void {
    if (!this.canCreate) {
      this.errorMessage = 'Informe para quem é o convite, a validade (1 a 90 dias) e pelo menos um acesso.';
      return;
    }
    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.invitesApi.create({
      label: this.label.trim(),
      expiresInDays: this.expiresInDays,
      platformApproval: this.platformApproval || this.approvalImplied,
      permissions: [...this.selectedPermissions],
      roleIds: [...this.selectedRoles],
      creatorStudio: this.creatorStudio
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: issued => {
        this.saving = false;
        this.showLink(issued.token, issued.invite.label);
        this.resetForm();
        this.filter = 'ACTIVE';
        this.loadList(1);
      },
      error: err => {
        this.saving = false;
        this.errorMessage = err?.error?.message || 'Não foi possível criar o convite.';
      }
    });
  }

  private resetForm(): void {
    this.label = '';
    this.expiresInDays = 7;
    this.platformApproval = false;
    this.selectedPermissions = new Set();
    this.selectedRoles = new Set();
    this.creatorStudio = null;
  }

  private showLink(token: string, label: string): void {
    this.issuedLink = this.invitesApi.linkFor(token);
    this.issuedLabel = label;
    this.copied = false;
  }

  copyLink(): void {
    if (!this.issuedLink) return;
    navigator.clipboard?.writeText(this.issuedLink).then(
      () => { this.copied = true; },
      () => { this.copied = false; this.errorMessage = 'Não foi possível copiar. Selecione o link e copie manualmente.'; }
    );
  }

  dismissLink(): void {
    this.issuedLink = null;
    this.copied = false;
  }

  // ---------------------------------------------------------------- list

  setFilter(filter: AccessInviteFilter): void {
    if (this.filter === filter) return;
    this.filter = filter;
    this.loadList(1);
  }

  loadList(page: number): void {
    this.loadingList = true;
    this.invitesApi.list(this.filter, page, this.pageSize).pipe(takeUntil(this.destroy$)).subscribe({
      next: result => {
        this.invites = result.items;
        this.page = result.page;
        this.total = result.total;
        this.loadingList = false;
      },
      error: () => {
        this.loadingList = false;
        this.errorMessage = 'Não foi possível carregar os convites.';
      }
    });
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  renew(invite: AccessInvite): void {
    if (this.saving || !window.confirm(
      `Gerar um novo link para "${invite.label}"? O link anterior para de funcionar na hora.`)) return;
    this.saving = true;
    this.errorMessage = '';
    this.invitesApi.renewLink(invite.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: issued => {
        this.saving = false;
        this.showLink(issued.token, issued.invite.label);
      },
      error: err => {
        this.saving = false;
        this.errorMessage = err?.error?.message || 'Não foi possível gerar um novo link.';
        this.loadList(this.page);
      }
    });
  }

  revoke(invite: AccessInvite): void {
    if (this.saving || !window.confirm(
      `Cancelar o convite de "${invite.label}"? O link deixa de funcionar e não pode ser reativado.`)) return;
    this.saving = true;
    this.errorMessage = '';
    this.invitesApi.revoke(invite.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.saving = false;
        this.successMessage = `Convite de "${invite.label}" cancelado.`;
        this.loadList(this.page);
      },
      error: err => {
        this.saving = false;
        this.errorMessage = err?.error?.message || 'Não foi possível cancelar o convite.';
        this.loadList(this.page);
      }
    });
  }

  date(value: string | null | undefined): string {
    return utcDateLabel(value);
  }
}
