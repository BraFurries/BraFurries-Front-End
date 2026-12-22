import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { AdminCoddyPresenceSort, AdminService } from '../../../../../core/services/admin.service';
import { AdminCoddyPresenceResponse, AdminCoddyPresenceServer } from '../../../../../shared/models/api/admin/admin';

@Component({
  selector: 'app-admin-coddy-presence',
  standalone: false,
  templateUrl: './coddy-presence.component.html',
  styleUrls: []
})
export class AdminCoddyPresenceComponent implements OnInit, OnDestroy {
  presence: AdminCoddyPresenceResponse | null = null;
  loading = true;
  errorMessage = '';
  search = '';
  status: '' | 'active' | 'inactive' = '';
  communityIdInput: number | null = null;
  sort: AdminCoddyPresenceSort = 'joined';
  direction: 'asc' | 'desc' = 'desc';
  readonly columns: readonly { sort: AdminCoddyPresenceSort; label: string }[] = [
    { sort: 'name', label: 'Servidor / comunidade' },
    { sort: 'members', label: 'Membros observados (Discord)' },
    { sort: 'status', label: 'Presença' },
    { sort: 'joined', label: 'Última entrada' },
    { sort: 'left', label: 'Última saída' }
  ];
  private readonly destroyed$ = new Subject<void>();
  private requestSequence = 0;

  constructor(private readonly admin: AdminService) {}

  ngOnInit(): void { this.load(1); }

  ngOnDestroy(): void {
    this.requestSequence++;
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  load(page = this.presence?.pagination.page ?? 1): void {
    const communityId = this.communityIdInput;
    if (communityId != null && (!Number.isInteger(communityId) || communityId < 1)) {
      this.errorMessage = 'Informe um ID de comunidade válido ou deixe o campo vazio.';
      return;
    }
    const sequence = ++this.requestSequence;
    this.loading = true;
    this.errorMessage = '';
    this.admin.getCoddyPresence({
      page, pageSize: 20, search: this.search.trim(), status: this.status,
      communityId: communityId ?? undefined, sort: this.sort, direction: this.direction
    }).pipe(takeUntil(this.destroyed$)).subscribe({
      next: data => {
        if (sequence !== this.requestSequence) return;
        this.presence = data;
        this.loading = false;
      },
      error: () => {
        if (sequence !== this.requestSequence) return;
        this.errorMessage = 'Não foi possível consultar a presença do Coddy.';
        this.loading = false;
      }
    });
  }

  applyFilters(): void { this.load(1); }

  /** Names start from A; numbers, states and dates start from the highest. The same column inverts. */
  sortBy(sort: AdminCoddyPresenceSort): void {
    this.direction = sort === this.sort ? (this.direction === 'asc' ? 'desc' : 'asc') : (sort === 'name' ? 'asc' : 'desc');
    this.sort = sort;
    this.load(1);
  }

  ariaSort(sort: AdminCoddyPresenceSort): 'ascending' | 'descending' | 'none' {
    if (sort !== this.sort) return 'none';
    return this.direction === 'asc' ? 'ascending' : 'descending';
  }

  previousPage(): void {
    const page = this.presence?.pagination.page ?? 1;
    if (page > 1 && !this.loading) this.load(page - 1);
  }

  nextPage(): void {
    const pagination = this.presence?.pagination;
    if (pagination && pagination.page < pagination.totalPages && !this.loading) {
      this.load(pagination.page + 1);
    }
  }

  statusLabel(server: AdminCoddyPresenceServer): string {
    return server.active ? 'Ativo' : 'Inativo';
  }

  formatUtc(value: string | null): string {
    if (!value) return 'Não registrado';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Não registrado';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed);
  }

}
