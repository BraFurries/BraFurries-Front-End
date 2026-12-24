import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type AntiSpamKind = 'FLOOD' | 'REPEAT' | 'MENTIONS' | 'INVITE';

export interface AntiSpamSettings {
  enabled: boolean;
  floodEnabled: boolean;
  floodMessages: number;
  floodSeconds: number;
  repeatEnabled: boolean;
  repeatMessages: number;
  repeatSeconds: number;
  mentionsEnabled: boolean;
  mentionsMax: number;
  invitesEnabled: boolean;
  timeoutMinutes: number;
  /** Doubles the timeout for each incident of the same person in the last 24 hours. */
  escalate: boolean;
  exemptRoleIds: string[];
  /** Channels or categories. */
  exemptChannelIds: string[];
  /** Invite codes of servers whose invites are allowed. */
  allowedInvites: string[];
}

export interface AntiSpamIncident {
  id: number;
  userId: string;
  userName: string | null;
  kind: AntiSpamKind;
  channelId: string;
  deletedCount: number;
  /** null when the timeout could not be applied (see error). */
  timeoutMinutes: number | null;
  error: string | null;
  createdAt: string;
}

export interface AntiSpam {
  configured: boolean;
  settings: AntiSpamSettings;
  incidents: AntiSpamIncident[];
  updatedAt: string | null;
}

/** Anti-spam settings. The API validates and stores; Coddy detects and acts. */
@Injectable({ providedIn: 'root' })
export class AntiSpamService {
  constructor(private readonly http: HttpClient) {}

  private url(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${guildId}/anti-spam`;
  }

  get(guildId: string): Observable<AntiSpam> {
    return this.http.get<AntiSpam>(this.url(guildId));
  }

  update(guildId: string, settings: AntiSpamSettings): Observable<AntiSpam> {
    return this.http.put<AntiSpam>(this.url(guildId), settings);
  }
}
