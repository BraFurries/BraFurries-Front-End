import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

/** endsAt is local to America/Sao_Paulo. Null means "none" in optional values. */
export interface RaffleRequest {
  title: string;
  description: string | null;
  channelId: string;
  prize: string;
  prizeCoins: number;
  prizeRoleId: string | null;
  prizeRoleHours: number | null;
  winnerCount: number;
  entryPrice: number;
  requiredRoleId: string | null;
  minLevel: number | null;
  minMemberDays: number | null;
  endsAt: string;
}
export interface RaffleWinner {
  id: number;
  name: string | null;
  username: string | null;
  replaced: boolean;
  replaceReason: string | null;
  replacedByName: string | null;
}
export interface Raffle {
  id: number;
  title: string;
  description: string | null;
  channelId: string;
  channelName: string;
  messageId: string | null;
  prize: string;
  prizeCoins: number;
  prizeRoleName: string | null;
  prizeRoleHours: number | null;
  winnerCount: number;
  entryPrice: number;
  requiredRoleName: string | null;
  minLevel: number | null;
  minMemberDays: number | null;
  endsAt: string;
  status: 'PUBLISHING' | 'OPEN' | 'DRAWN' | 'CANCELLED';
  problem: string | null;
  entryCount: number;
  createdByName: string | null;
  winners: RaffleWinner[];
}

@Injectable({ providedIn: 'root' })
export class GuildRafflesService {
  constructor(private readonly http: HttpClient) {}

  list(guildId: string): Observable<Raffle[]> {
    return this.http.get<Raffle[]>(this.url(guildId));
  }

  create(guildId: string, request: RaffleRequest): Observable<Raffle> {
    return this.http.post<Raffle>(this.url(guildId), request);
  }

  finish(guildId: string, id: number, action: 'draw' | 'cancel'): Observable<Raffle> {
    return this.http.post<Raffle>(`${this.url(guildId)}/${id}/${action}`, {});
  }

  redraw(guildId: string, id: number, winnerId: number, reason: string): Observable<Raffle> {
    return this.http.post<Raffle>(`${this.url(guildId)}/${id}/redraw`, { winnerId, reason });
  }

  private url(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/raffles`;
  }
}
