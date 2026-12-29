import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface PublicEvent {
  id: number;
  eventName: string;
  city: string;
  localeAbbrev: string;
  localeName: string;
  pointName: string | null;
  startingDatetime: string | null;
  endingDatetime: string | null;
  price: number | null;
  maxPrice: number | null;
  priceConfirmed: boolean | null;
  outOfTickets: boolean | null;
  salesEnded: boolean | null;
  eventLogoUrl: string | null;
}

export interface PublicEventDetail extends PublicEvent {
  description: string | null;
  hostName: string | null;
  website: string | null;
  ticketUrl: string | null;
  hasGroupChat: boolean;
  ended: boolean;
}

/** Approved events only, without the data the API reserves for accounts. */
@Injectable({ providedIn: 'root' })
export class PublicEventsService {
  private readonly endpoint = `${environment.apiBaseUrl}/public/events`;

  constructor(private readonly http: HttpClient) {}

  getUpcoming(): Observable<PublicEvent[]> {
    return this.http.get<PublicEvent[]>(this.endpoint, { params: { upcoming: true } });
  }

  getById(id: number): Observable<PublicEventDetail> {
    return this.http.get<PublicEventDetail>(`${this.endpoint}/${id}`);
  }
}
