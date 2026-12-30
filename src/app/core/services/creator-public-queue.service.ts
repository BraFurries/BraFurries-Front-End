import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** An order as anyone sees it. Without a title it is anonymous, and kind is the type of art, if any. */
export interface PublicOrder {
  title: string | null;
  kind: string | null;
  queue: string | null;
  step: string | null;
  stepsDone: number | null;
  stepsTotal: number | null;
  finishedOn: string | null;
}
export interface PublicQueue {
  artistName: string;
  message: string | null;
  working: PublicOrder[];
  /** One entry per queue, already in order; the main queue has no name. */
  waiting: { name: string | null; orders: PublicOrder[] }[];
  paused: PublicOrder[];
  finished: PublicOrder[];
}

export function publicQueueLink(handle: string): string { return `${environment.brafurriesSiteUrl}/fila/${handle}`; }

@Injectable({ providedIn: 'root' })
export class CreatorPublicQueueService {
  constructor(private readonly http: HttpClient) {}

  open(handle: string): Observable<PublicQueue> {
    return this.http.get<PublicQueue>(`${environment.apiBaseUrl}/public/creator-queues/${encodeURIComponent(handle)}`);
  }
}
