import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** Percent chance (0–100) of each roulette multiplier; the rest is a loss. */
export interface EconomyBetOdds { triple: number; doubled: number; single: number; }

export interface EconomyMessageRewards { coinsPerMessage: number; dailyCap: number; cooldownSeconds: number; }

export interface EconomyConfig {
  enabled: boolean;
  currencyName: string;
  currencySymbol: string;
  birthdayCoins: number;
  transferTaxPercent: number;
  betOdds: EconomyBetOdds;
  messageRewards: EconomyMessageRewards;
  /** /eco diario (coins = 0 is off). Optional while the API rolls out. */
  dailyReward?: EconomyDailyReward;
}

export interface EconomyDailyReward { coins: number; streakBonus: number; streakMaxDays: number; }

export type StoreItemKind = 'ITEM' | 'TEMPORARY_ROLE' | 'EQUIPPABLE_ROLE' | 'LEGACY_SERVICE';

export interface StoreItem {
  id: number;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  stockTotal: number | null;
  stockAvailable: number | null;
  allowMultiple: boolean;
  active: boolean;
  kind: StoreItemKind;
  roleId: string | null;
  durationSeconds: number | null;
  ownersCount: number;
  /** Absent while an older API is live. */
  requiredMinLevel?: number | null;
  requiredRoleId?: string | null;
  requiredRoleName?: string | null;
}

export interface StoreItemRequest {
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  stockTotal: number | null;
  allowMultiple: boolean;
  active: boolean;
  kind: StoreItemKind;
  roleId: string | null;
  durationSeconds: number | null;
  /** Optional requirements to buy: XP level in the server of the purchase and a role of this server. */
  requiredMinLevel: number | null;
  requiredRoleId: string | null;
}

export interface MemberBalance { userId: number; displayName: string; username: string | null; balance: number; rank: number; }

export interface BalancesPage { items: MemberBalance[]; page: number; pageSize: number; total: number; circulating: number; }

export type BalanceOperation = 'SET' | 'ADD';

export interface BalanceAdjustment { userId: number; previousBalance: number; balance: number; }

/** Coddy economy managed from the site: /user/me/guilds/{guildId}/economy. */
@Injectable({ providedIn: 'root' })
export class ManagedServersEconomyService {
  constructor(private readonly http: HttpClient) {}

  getConfig(guildId: string): Observable<EconomyConfig> {
    return this.http.get<EconomyConfig>(this.url(guildId));
  }

  updateConfig(guildId: string, config: EconomyConfig): Observable<EconomyConfig> {
    return this.http.put<EconomyConfig>(this.url(guildId), config);
  }

  listStore(guildId: string): Observable<{ items: StoreItem[] }> {
    return this.http.get<{ items: StoreItem[] }>(this.url(guildId, '/store'));
  }

  createItem(guildId: string, request: StoreItemRequest): Observable<StoreItem> {
    return this.http.post<StoreItem>(this.url(guildId, '/store'), request);
  }

  updateItem(guildId: string, itemId: number, request: StoreItemRequest): Observable<StoreItem> {
    return this.http.put<StoreItem>(this.url(guildId, `/store/${itemId}`), request);
  }

  archiveItem(guildId: string, itemId: number): Observable<void> {
    return this.http.delete<void>(this.url(guildId, `/store/${itemId}`));
  }

  listBalances(guildId: string, query: string, page: number): Observable<BalancesPage> {
    let params = new HttpParams().set('page', page);
    if (query.trim()) params = params.set('query', query.trim());
    return this.http.get<BalancesPage>(this.url(guildId, '/balances'), { params });
  }

  adjustBalance(guildId: string, userId: number, operation: BalanceOperation, amount: number, reason: string): Observable<BalanceAdjustment> {
    return this.http.post<BalanceAdjustment>(this.url(guildId, `/balances/${userId}`), { operation, amount, reason });
  }

  private url(guildId: string, path = ''): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/economy${path}`;
  }
}

/** "🪙 100 moedas" with the guild's currency. */
export function formatCoins(config: Pick<EconomyConfig, 'currencyName' | 'currencySymbol'> | null | undefined, value: number): string {
  const number = new Intl.NumberFormat('pt-BR').format(value);
  const name = config?.currencyName || 'moedas';
  const symbol = config?.currencySymbol ?? '🪙';
  return `${symbol ? symbol + ' ' : ''}${number} ${name}`;
}
