import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface LevelRole { minLevel: number; roleId: string; roleName: string; }

/** LEVEL pays at `level`; EVERY pays at each multiple of it. */
export type LevelRewardTrigger = 'LEVEL' | 'EVERY';

export interface LevelReward {
  id: number;
  trigger: LevelRewardTrigger;
  level: number;
  coins: number;
  roleName: string | null;
  roleHours: number | null;
  storeItemId: number | null;
  itemName: string | null;
  itemAvailable: boolean;
  createdByName: string | null;
}

export interface LevelSetup {
  roles: LevelRole[];
  /** Roles taken out of the list that Coddy is still removing from members. */
  pendingRemoval: number;
  rewards: LevelReward[];
}

export interface LevelRewardRequest {
  trigger: LevelRewardTrigger;
  level: number | null;
  coins: number;
  roleId: string | null;
  roleHours: number | null;
  storeItemId: number | null;
}

@Injectable({ providedIn: 'root' })
export class GuildLevelsService {
  constructor(private readonly http: HttpClient) {}

  get(guildId: string): Observable<LevelSetup> {
    return this.http.get<LevelSetup>(this.url(guildId));
  }

  saveRoles(guildId: string, roles: { minLevel: number; roleId: string }[]): Observable<LevelSetup> {
    return this.http.put<LevelSetup>(`${this.url(guildId)}/roles`, { roles });
  }

  createReward(guildId: string, request: LevelRewardRequest): Observable<LevelReward> {
    return this.http.post<LevelReward>(`${this.url(guildId)}/rewards`, request);
  }

  removeReward(guildId: string, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(guildId)}/rewards/${id}`);
  }

  private url(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/levels`;
  }
}
