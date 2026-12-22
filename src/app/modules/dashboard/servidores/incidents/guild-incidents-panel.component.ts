import { Component, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';

import {
  CoddyIncidentsService,
  INCIDENT_STATUS_LABELS,
  Incident,
  IncidentFilter,
  IncidentGroup,
  IncidentGroupDetail,
  NOTIFICATION_LABELS,
  formatIncidentDate
} from '../../../../core/services/coddy-incidents.service';

/**
 * Read-only list of unexpected Coddy command failures in this server. The
 * BraFurries team handles them (fix, status and DMs) from the platform admin.
 */
@Component({
  selector: 'app-guild-incidents-panel',
  standalone: false,
  templateUrl: './guild-incidents-panel.component.html'
})
export class GuildIncidentsPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';

  readonly filters: { id: IncidentFilter; label: string }[] = [
    { id: 'OPEN', label: 'Em aberto' },
    { id: 'ALL', label: 'Todos' }
  ];
  readonly statusLabels = INCIDENT_STATUS_LABELS;
  readonly notificationLabels = NOTIFICATION_LABELS;
  readonly format = formatIncidentDate;

  filter: IncidentFilter = 'OPEN';
  groups: IncidentGroup[] = [];
  loading = false;
  errorMessage = '';
  selected: IncidentGroupDetail | null = null;

  private readonly destroyed$ = new Subject<void>();
  private sequence = 0;

  constructor(private readonly incidents: CoddyIncidentsService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId']) {
      this.selected = null;
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  setFilter(filter: IncidentFilter): void {
    if (filter === this.filter) return;
    this.filter = filter;
    this.selected = null;
    this.load();
  }

  load(): void {
    if (!this.guildId) return;
    const sequence = ++this.sequence;
    this.loading = true;
    this.errorMessage = '';
    this.incidents.guildGroups(this.guildId, this.filter).pipe(takeUntil(this.destroyed$)).subscribe({
      next: response => {
        if (sequence !== this.sequence) return;
        this.groups = response.groups;
        this.loading = false;
      },
      error: () => {
        if (sequence !== this.sequence) return;
        this.groups = [];
        this.errorMessage = 'Não foi possível carregar os erros do Coddy neste servidor.';
        this.loading = false;
      }
    });
  }

  toggle(group: IncidentGroup): void {
    if (this.selected?.group.fingerprint === group.fingerprint) {
      this.selected = null;
      return;
    }
    const guildId = this.guildId;
    this.incidents.guildGroup(guildId, group.fingerprint).pipe(takeUntil(this.destroyed$)).subscribe({
      next: detail => { if (guildId === this.guildId) this.selected = detail; },
      error: () => { this.errorMessage = 'Não foi possível abrir este erro.'; }
    });
  }

  memberLabel(incident: Incident): string {
    if (incident.memberName) return incident.memberName;
    return incident.discordUserId ? `Discord ${incident.discordUserId}` : 'Sem usuário';
  }
}
