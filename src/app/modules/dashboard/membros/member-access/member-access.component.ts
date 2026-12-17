import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { EMPTY, Observable, Subject, concatMap, finalize, forkJoin, from, takeUntil, tap } from 'rxjs';

import {
  CommunityCapabilityDefinition,
  CommunityCapabilityService
} from '../../../../core/services/community-capability.service';
import { CommunityContextService } from '../../../../core/services/community-context.service';
import { CapabilityGroup, capabilityHelp, capabilityLabel, groupCapabilities } from '../../shared/capability-labels';

/** Direct access of one member. Changes stay staged until the single Save. */
@Component({
  selector: 'app-member-access',
  standalone: false,
  host: { class: 'block' },
  templateUrl: './member-access.component.html'
})
export class MemberAccessComponent implements OnChanges, OnDestroy {
  @Input() communityId: number | null = null;
  @Input() userId: number | null = null;
  @Input() displayName = '';
  @Input() inheritedRoles: string[] | null = null;
  @Input() canManageAdmins = false;
  @Output() saved = new EventEmitter<void>();

  catalog: CommunityCapabilityDefinition[] = [];
  persisted = new Set<string>();
  selected = new Set<string>();
  loading = false;
  loaded = false;
  saving = false;
  errorMessage = '';
  successMessage = '';

  private readonly destroy$ = new Subject<void>();
  private reset$ = new Subject<void>();

  constructor(
    private readonly capabilities: CommunityCapabilityService,
    private readonly context: CommunityContextService
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['communityId'] || changes['userId']) this.load();
  }

  ngOnDestroy(): void {
    this.reset$.next();
    this.destroy$.next();
    this.destroy$.complete();
  }

  get groups(): CapabilityGroup[] {
    return groupCapabilities(this.catalog.filter(definition =>
      definition.directGrantAllowed && (definition.code !== 'COMMUNITY_ADMIN' || this.canManageAdmins)));
  }

  get pendingCount(): number {
    return [...new Set([...this.persisted, ...this.selected])]
      .filter(code => this.selected.has(code) !== this.persisted.has(code)).length;
  }

  get dirty(): boolean { return this.pendingCount > 0; }
  get canSave(): boolean { return this.dirty && !this.saving && !this.loading && this.communityId !== null && this.userId !== null; }

  canDeactivate(): boolean {
    if (this.saving) return false;
    return !this.dirty || typeof window === 'undefined'
      || window.confirm('Há alterações de acesso não salvas. Deseja sair e descartá-las?');
  }

  isPending(code: string): boolean { return this.selected.has(code) !== this.persisted.has(code); }
  has(code: string): boolean { return this.selected.has(code); }
  label(code: string): string { return capabilityLabel(code); }
  help(definition: CommunityCapabilityDefinition): string { return capabilityHelp(definition); }

  toggle(definition: CommunityCapabilityDefinition): void {
    if (this.saving || this.loading || !this.loaded || !definition.directGrantAllowed) return;
    if (definition.code === 'COMMUNITY_ADMIN' && !this.canManageAdmins) return;
    if (this.selected.has(definition.code)) this.selected.delete(definition.code);
    else this.selected.add(definition.code);
    this.errorMessage = '';
    this.successMessage = '';
  }

  discard(): void {
    if (this.saving) return;
    this.selected = new Set(this.persisted);
    this.errorMessage = '';
    this.successMessage = 'Alterações não salvas descartadas.';
  }

  save(): void {
    if (!this.canSave) return;
    const communityId = this.communityId!;
    const userId = this.userId!;
    const changes = [...new Set([...this.persisted, ...this.selected])]
      .filter(code => this.selected.has(code) !== this.persisted.has(code))
      .map(code => ({ code, granted: this.selected.has(code) }))
      .sort((a, b) => Number(a.granted) - Number(b.granted));
    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';
    let done = 0;

    from(changes).pipe(
      concatMap(change => {
        if (communityId !== this.communityId || userId !== this.userId) return EMPTY;
        const request: Observable<{ capabilities: string[] }> = change.granted
          ? this.capabilities.grantDirect(communityId, userId, change.code)
          : this.capabilities.revokeDirect(communityId, userId, change.code);
        return request.pipe(tap(response => { this.persisted = new Set(response.capabilities); done++; }));
      }),
      takeUntil(this.reset$),
      takeUntil(this.destroy$),
      finalize(() => { this.saving = false; })
    ).subscribe({
      complete: () => {
        this.afterSave(done);
        this.successMessage = `${done} ${done === 1 ? 'alteração salva' : 'alterações salvas'} com sucesso.`;
      },
      error: error => {
        this.afterSave(done);
        this.errorMessage = `${done} de ${changes.length} alterações confirmadas. `
          + (error?.error?.message || 'Não foi possível concluir o salvamento. O restante continua pendente.');
      }
    });
  }

  private afterSave(done: number): void {
    if (!done) return;
    this.context.refreshActiveAccess().pipe(takeUntil(this.destroy$), takeUntil(this.reset$)).subscribe({
      error: () => { this.errorMessage ||= 'Alterações salvas, mas não foi possível atualizar o acesso da sessão.'; }
    });
    this.saved.emit();
  }

  private load(): void {
    this.reset$.next();
    this.persisted = new Set<string>();
    this.selected = new Set<string>();
    this.loaded = false;
    this.errorMessage = '';
    this.successMessage = '';
    const communityId = this.communityId;
    const userId = this.userId;
    if (communityId === null || userId === null) { this.loading = false; return; }
    this.loading = true;
    forkJoin({
      catalog: this.capabilities.catalog(communityId),
      grants: this.capabilities.directGrants(communityId, userId)
    }).pipe(takeUntil(this.reset$), takeUntil(this.destroy$)).subscribe({
      next: ({ catalog, grants }) => {
        this.catalog = catalog.capabilities;
        this.persisted = new Set(grants.capabilities);
        this.selected = new Set(grants.capabilities);
        this.loading = false;
        this.loaded = true;
      },
      error: error => {
        this.loading = false;
        this.errorMessage = error?.error?.message || 'Não foi possível carregar os acessos deste membro.';
      }
    });
  }
}
