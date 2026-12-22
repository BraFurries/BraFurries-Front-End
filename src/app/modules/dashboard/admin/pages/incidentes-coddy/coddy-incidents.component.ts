import { Component, OnDestroy, OnInit } from '@angular/core';
import { Observable, Subject, takeUntil } from 'rxjs';

import {
  CoddyIncidentsService,
  INCIDENT_STATUS_LABELS,
  Incident,
  IncidentFilter,
  IncidentGroup,
  IncidentGroupDetail,
  IncidentStatus,
  NOTIFICATION_ERRORS,
  NOTIFICATION_LABELS,
  formatIncidentDate
} from '../../../../../core/services/coddy-incidents.service';

/**
 * Admin → Coddy → Incidentes: failures of every server grouped by cause. The
 * platform admin marks a group as fixed or ignored and, once fixed, can ask
 * Coddy to send one DM to each affected member (never automatic).
 */
@Component({
  selector: 'app-admin-coddy-incidents',
  standalone: false,
  templateUrl: './coddy-incidents.component.html'
})
export class AdminCoddyIncidentsComponent implements OnInit, OnDestroy {
  readonly filters: { id: IncidentFilter; label: string }[] = [
    { id: 'OPEN', label: 'Abertos' },
    { id: 'RESOLVED', label: 'Corrigidos' },
    { id: 'IGNORED', label: 'Ignorados' },
    { id: 'ALL', label: 'Todos' }
  ];
  readonly statusLabels = INCIDENT_STATUS_LABELS;
  readonly notificationLabels = NOTIFICATION_LABELS;
  readonly format = formatIncidentDate;

  filter: IncidentFilter = 'OPEN';
  groups: IncidentGroup[] = [];
  loading = true;
  errorMessage = '';
  message = '';

  selected: IncidentGroupDetail | null = null;
  detailLoading = false;
  note = '';
  notifyText = '';
  acting = false;
  actionError = '';

  private readonly destroyed$ = new Subject<void>();
  private sequence = 0;

  constructor(private readonly incidents: CoddyIncidentsService) {}

  ngOnInit(): void {
    this.load();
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
    const sequence = ++this.sequence;
    this.loading = true;
    this.errorMessage = '';
    this.incidents.adminGroups(this.filter).pipe(takeUntil(this.destroyed$)).subscribe({
      next: response => {
        if (sequence !== this.sequence) return;
        this.groups = response.groups;
        this.loading = false;
      },
      error: () => {
        if (sequence !== this.sequence) return;
        this.errorMessage = 'Não foi possível carregar os incidentes do Coddy.';
        this.loading = false;
      }
    });
  }

  open(group: IncidentGroup): void {
    if (this.selected?.group.fingerprint === group.fingerprint) {
      this.selected = null;
      return;
    }
    this.detailLoading = true;
    this.actionError = '';
    this.message = '';
    this.note = '';
    this.notifyText = this.defaultNotice(group);
    this.incidents.adminGroup(group.fingerprint).pipe(takeUntil(this.destroyed$)).subscribe({
      next: detail => { this.selected = detail; this.detailLoading = false; },
      error: () => { this.actionError = 'Não foi possível abrir este incidente.'; this.detailLoading = false; }
    });
  }

  setStatus(status: IncidentStatus): void {
    const group = this.selected?.group;
    if (!group || this.acting) return;
    this.run(this.incidents.setStatus(group.fingerprint, status, this.note.trim() || null), result => {
      const verb = status === 'RESOLVED' ? 'marcados como corrigidos' : status === 'IGNORED' ? 'ignorados' : 'reabertos';
      this.message = `${result.incidents} ${result.incidents === 1 ? 'incidente' : 'incidentes'} do /${group.commandName} ${verb}.`;
    });
  }

  notify(): void {
    const group = this.selected?.group;
    const text = this.notifyText.trim();
    if (!group || this.acting || text.length < 10 || text.length > 1000) return;
    if (!window.confirm(`Enviar esta mensagem por DM a ${group.notifiableMembers} ${group.notifiableMembers === 1 ? 'membro' : 'membros'}?`)) return;
    this.run(this.incidents.notifyMembers(group.fingerprint, text), result => {
      this.message = `Aviso enviado para a fila: ${result.members} ${result.members === 1 ? 'membro' : 'membros'}. O Coddy entrega em até 1 minuto.`;
    });
  }

  memberLabel(incident: Incident): string {
    if (incident.memberName) return incident.memberName;
    return incident.discordUserId ? `Discord ${incident.discordUserId}` : 'Sem usuário';
  }

  notificationLabel(incident: Incident): string {
    const label = this.notificationLabels[incident.notificationStatus];
    const reason = incident.notificationError ? NOTIFICATION_ERRORS[incident.notificationError] ?? incident.notificationError : '';
    return reason && incident.notificationStatus !== 'SENT' ? `${label} (${reason})` : label;
  }

  private defaultNotice(group: IncidentGroup): string {
    return `Oi! Você encontrou um erro ao usar o /${group.commandName} do Coddy. Já corrigimos o problema, então pode tentar de novo. Obrigado pela paciência!`;
  }

  private run(call: Observable<{ incidents: number; members: number }>, done: (result: { incidents: number; members: number }) => void): void {
    const fingerprint = this.selected!.group.fingerprint;
    this.acting = true;
    this.actionError = '';
    this.message = '';
    call.pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        this.acting = false;
        done(result);
        this.load();
        this.incidents.adminGroup(fingerprint).pipe(takeUntil(this.destroyed$)).subscribe({
          next: detail => { if (this.selected?.group.fingerprint === fingerprint) this.selected = detail; }
        });
      },
      error: error => {
        this.acting = false;
        this.actionError = error?.error?.message || error?.error?.detail || 'Não foi possível concluir a ação.';
      }
    });
  }
}
