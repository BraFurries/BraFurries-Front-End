import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';

export type RolePanelStyle = 'BUTTONS' | 'SELECT';
/** PUBLISHED: Discord shows the latest version; PENDING: Coddy is publishing; FAILED: last try failed. */
export type RolePanelStatus = 'PUBLISHED' | 'PENDING' | 'FAILED';

export interface RolePanelOption {
  roleId: string;
  roleName: string | null;
  label: string;
  description: string | null;
  emoji: string | null;
}

export interface RolePanel {
  id: number;
  channelId: string;
  messageId: string | null;
  title: string;
  description: string | null;
  style: RolePanelStyle;
  /** null = any number; 1 = only one (picking another swaps); N = up to N. */
  maxChoices: number | null;
  requiredRoleId: string | null;
  requiredRoleName: string | null;
  requiredMinLevel: number | null;
  options: RolePanelOption[];
  status: RolePanelStatus;
  lastError: string | null;
  updatedAt: string | null;
}

export interface RolePanelRequest {
  channelId: string;
  title: string;
  description: string | null;
  style: RolePanelStyle;
  maxChoices: number | null;
  requiredRoleId: string | null;
  requiredMinLevel: number | null;
  options: { roleId: string; label: string | null; description: string | null; emoji: string | null }[];
}

/** Panels where members pick their own roles. The API validates; Coddy publishes and handles clicks. */
@Injectable({ providedIn: 'root' })
export class RolePanelsService {
  constructor(private readonly http: HttpClient) {}

  private url(guildId: string, suffix = ''): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${guildId}/role-panels${suffix}`;
  }

  list(guildId: string): Observable<RolePanel[]> {
    return this.http.get<{ panels: RolePanel[] }>(this.url(guildId)).pipe(map(response => response.panels));
  }

  create(guildId: string, request: RolePanelRequest): Observable<RolePanel> {
    return this.http.post<RolePanel>(this.url(guildId), request);
  }

  update(guildId: string, id: number, request: RolePanelRequest): Observable<RolePanel> {
    return this.http.put<RolePanel>(this.url(guildId, `/${id}`), request);
  }

  republish(guildId: string, id: number): Observable<RolePanel> {
    return this.http.post<RolePanel>(this.url(guildId, `/${id}/republish`), {});
  }

  remove(guildId: string, id: number): Observable<void> {
    return this.http.delete<void>(this.url(guildId, `/${id}`));
  }
}
