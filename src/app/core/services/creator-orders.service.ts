import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { CreatorCommissionStatus } from './creator-studio.service';

/** Everything a client can see of an order. Null means the artist does not show it. */
export interface TrackedOrder {
  title: string;
  artistName: string;
  status: CreatorCommissionStatus;
  requestedOn: string; // Civil date YYYY-MM-DD.
  deliveredAtUtc: string | null;
  currentStep: string | null;
  steps: { name: string; state: 'DONE' | 'CURRENT' | 'NEXT' }[] | null;
  dueOn: string | null;
  queuePosition: number | null;
}
export type FollowState = 'OWN_ORDER' | 'NONE' | 'LINKED';
export interface FollowedOrders {
  artists: { id: number; artistName: string }[];
  orders: { id: number; followId: number; order: TrackedOrder }[];
}

export const ORDER_LINK_PATH = '/encomenda';
const TOKEN_PATTERN = /^[0-9a-f]{64}$/;

export function isOrderToken(value: string | null | undefined): value is string { return !!value && TOKEN_PATTERN.test(value); }

/** Link to send to the client. The fragment never reaches servers, logs or Referer headers. */
export function orderLink(token: string): string { return `${environment.brafurriesSiteUrl}${ORDER_LINK_PATH}#${token}`; }

/** The client's side of Creators orders. The API decides what each answer contains. */
@Injectable({ providedIn: 'root' })
export class CreatorOrdersService {
  private readonly mine = `${environment.apiBaseUrl}/user/me/creator-orders`;

  constructor(private readonly http: HttpClient) {}

  view(token: string): Observable<TrackedOrder> {
    return this.http.post<TrackedOrder>(`${environment.apiBaseUrl}/public/creator-orders/view`, { token });
  }

  followState(token: string): Observable<{ state: FollowState }> {
    return this.http.post<{ state: FollowState }>(`${this.mine}/follow-state`, { token });
  }

  /** Links the account for good; the code stops working. */
  redeem(code: string): Observable<{ artistName: string }> {
    return this.http.post<{ artistName: string }>(`${this.mine}/redeem`, { code });
  }

  followed(): Observable<FollowedOrders> { return this.http.get<FollowedOrders>(this.mine); }

  leave(followId: number): Observable<void> { return this.http.delete<void>(`${this.mine}/follows/${followId}`); }
}
