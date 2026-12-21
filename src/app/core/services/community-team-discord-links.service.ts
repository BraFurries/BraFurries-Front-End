import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TeamDiscordSyncCounts {
  applied: number;
  pending: number;
  failed: number;
}

export interface LinkedDiscordRole {
  guildId: string;
  discordRoleId: string;
  /** Administrative Discord permissions, confirmed by a Community admin or the owner. */
  sensitive: boolean;
  counts: TeamDiscordSyncCounts;
}

export interface TeamRoleDiscordLinks {
  roleId: number;
  discordRoles: LinkedDiscordRole[];
  /** Assignees with more than one Discord account on the same user: they receive nothing. */
  ambiguousMembers: number;
}

/** Discord members holding a linked role without any internal role that requires it. Report only. */
export interface TeamDiscordDivergence {
  discordUserId: string;
  userId: number | null;
  displayName: string | null;
}

export interface TeamDiscordDivergenceReport {
  guildId: string;
  discordRoleId: string;
  items: TeamDiscordDivergence[];
}

export interface TeamMemberDiscordSync {
  guildId: string;
  discordUserId: string;
  discordRoleId: string;
  desired: boolean;
  syncStatus: 'PENDING' | 'PROCESSING' | 'APPLIED' | 'FAILED';
  lastErrorCode: string | null;
  appliedAt: string | null;
  updatedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class CommunityTeamDiscordLinksService {
  constructor(private readonly http: HttpClient) { }

  list(communityId: number): Observable<TeamRoleDiscordLinks[]> {
    return this.http.get<TeamRoleDiscordLinks[]>(`${this.teamUrl(communityId)}/discord-links`);
  }

  add(communityId: number, roleId: number, discordRoleId: string, confirmSensitive = false): Observable<TeamRoleDiscordLinks> {
    return this.http.post<TeamRoleDiscordLinks>(this.roleUrl(communityId, roleId), { discordRoleId, confirmSensitive });
  }

  remove(communityId: number, roleId: number, discordRoleId: string): Observable<TeamRoleDiscordLinks> {
    return this.http.delete<TeamRoleDiscordLinks>(
      `${this.roleUrl(communityId, roleId)}/${encodeURIComponent(discordRoleId)}`);
  }

  divergences(communityId: number, roleId: number, discordRoleId: string): Observable<TeamDiscordDivergenceReport> {
    return this.http.get<TeamDiscordDivergenceReport>(
      `${this.roleUrl(communityId, roleId)}/${encodeURIComponent(discordRoleId)}/divergences`);
  }

  memberStatus(communityId: number, userId: number): Observable<TeamMemberDiscordSync[]> {
    return this.http.get<TeamMemberDiscordSync[]>(`${this.teamUrl(communityId)}/members/${userId}/discord-sync`);
  }

  private teamUrl(communityId: number): string {
    return `${environment.apiBaseUrl}/user/me/communities/${communityId}/team`;
  }

  private roleUrl(communityId: number, roleId: number): string {
    return `${this.teamUrl(communityId)}/roles/${roleId}/discord-roles`;
  }
}
