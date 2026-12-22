import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type IncidentStatus = 'OPEN' | 'RESOLVED' | 'IGNORED';
export type IncidentFilter = IncidentStatus | 'ALL';

/** One failure kind: same command, exception class and normalized message (API #126). */
export interface IncidentGroup {
  fingerprint: string;
  commandName: string;
  errorType: string;
  latestSummary: string | null;
  status: IncidentStatus;
  occurrences: number;
  affectedMembers: number;
  communities: number;
  firstAt: string;
  lastAt: string;
  openCount: number;
  notificationPending: number;
  notificationSent: number;
  notificationFailed: number;
  notifiableMembers: number;
}

export interface Incident {
  id: number;
  reference: string;
  communityId: number | null;
  communityName: string | null;
  guildId: string | null;
  channelId: string | null;
  discordUserId: string | null;
  memberName: string | null;
  memberUsername: string | null;
  commandName: string;
  errorType: string;
  summary: string | null;
  occurredAt: string;
  status: IncidentStatus;
  resolvedAt: string | null;
  resolutionNote: string | null;
  notificationStatus: 'NOT_REQUESTED' | 'PENDING' | 'SENDING' | 'SENT' | 'FAILED';
  notifiedAt: string | null;
  notificationError: string | null;
}

export interface IncidentGroupDetail { group: IncidentGroup; incidents: Incident[]; }
export interface IncidentActionResult { incidents: number; members: number; }

/** Coddy command incidents: platform admin (all servers) and read-only per server. */
@Injectable({ providedIn: 'root' })
export class CoddyIncidentsService {
  private readonly admin = `${environment.apiBaseUrl}/admin/coddy/incidents`;

  constructor(private readonly http: HttpClient) {}

  adminGroups(status: IncidentFilter, communityId?: number | null): Observable<{ groups: IncidentGroup[] }> {
    let params = new HttpParams().set('status', status);
    if (communityId) params = params.set('communityId', communityId);
    return this.http.get<{ groups: IncidentGroup[] }>(this.admin, { params });
  }

  adminGroup(fingerprint: string): Observable<IncidentGroupDetail> {
    return this.http.get<IncidentGroupDetail>(`${this.admin}/${fingerprint}`);
  }

  setStatus(fingerprint: string, status: IncidentStatus, note: string | null): Observable<IncidentActionResult> {
    return this.http.post<IncidentActionResult>(`${this.admin}/${fingerprint}/status`, { status, note });
  }

  notifyMembers(fingerprint: string, message: string): Observable<IncidentActionResult> {
    return this.http.post<IncidentActionResult>(`${this.admin}/${fingerprint}/notify`, { message });
  }

  guildGroups(guildId: string, status: IncidentFilter): Observable<{ groups: IncidentGroup[] }> {
    return this.http.get<{ groups: IncidentGroup[] }>(this.guild(guildId), { params: new HttpParams().set('status', status) });
  }

  guildGroup(guildId: string, fingerprint: string): Observable<IncidentGroupDetail> {
    return this.http.get<IncidentGroupDetail>(`${this.guild(guildId)}/${fingerprint}`);
  }

  private guild(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/incidents`;
  }
}

export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = {
  OPEN: 'Aberto',
  RESOLVED: 'Corrigido',
  IGNORED: 'Ignorado'
};

export const NOTIFICATION_LABELS: Record<Incident['notificationStatus'], string> = {
  NOT_REQUESTED: 'Não avisado',
  PENDING: 'Aviso na fila',
  SENDING: 'Enviando aviso',
  SENT: 'Avisado',
  FAILED: 'Aviso não entregue'
};

export const NOTIFICATION_ERRORS: Record<string, string> = {
  DM_CLOSED: 'DM fechada',
  USER_NOT_FOUND: 'conta não encontrada',
  DISCORD_ERROR: 'erro do Discord',
  DISCORD_RETRY: 'tentando de novo'
};

export function formatIncidentDate(value: string | null): string {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—'
    : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(parsed);
}
