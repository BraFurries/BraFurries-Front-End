import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export type FormQuestionType = 'SHORT' | 'LONG' | 'CHOICE';
export type FormSubmitLimit = 'NONE' | 'ONCE' | 'COOLDOWN';
export type FormResponseStatus = 'RECEIVED' | 'PENDING' | 'APPROVED' | 'REJECTED';

export interface FormQuestion {
  id: string | null;
  type: FormQuestionType;
  label: string;
  hint: string | null;
  required: boolean;
  options: string[] | null;
  maxChoices: number | null;
}
/** closesAt is local to America/Sao_Paulo. Null means "none" in optional values. */
export interface GuildFormRequest {
  title: string;
  description: string | null;
  buttonLabel: string;
  channelId: string;
  responsesChannelId: string | null;
  review: boolean;
  notifyDecision: boolean;
  approvedRoleId: string | null;
  requiredRoleId: string | null;
  submitLimit: FormSubmitLimit;
  cooldownHours: number | null;
  closesAt: string | null;
  questions: FormQuestion[];
}
export interface GuildForm extends GuildFormRequest {
  id: number;
  channelName: string;
  messageId: string | null;
  responsesChannelName: string | null;
  approvedRoleName: string | null;
  requiredRoleName: string | null;
  status: 'DRAFT' | 'PUBLISHING' | 'OPEN' | 'CLOSED';
  problem: string | null;
  responseCount: number;
  pendingCount: number;
  updatedByName: string | null;
}
export interface FormResponse {
  id: number;
  personName: string | null;
  username: string | null;
  questions: FormQuestion[];
  answers: Record<string, string[]>;
  status: FormResponseStatus;
  decisionReason: string | null;
  decidedByName: string | null;
  decidedAt: string | null;
  roleStatus: 'NONE' | 'PENDING' | 'DONE' | 'FAILED';
  noticeStatus: 'NONE' | 'PENDING' | 'SENDING' | 'DONE' | 'FAILED' | 'UNCONFIRMED';
  problem: string | null;
  createdAt: string;
}
export interface FormResponsePage { responses: FormResponse[]; next: number | null; }

@Injectable({ providedIn: 'root' })
export class GuildFormsService {
  constructor(private readonly http: HttpClient) {}

  list(guildId: string): Observable<GuildForm[]> {
    return this.http.get<GuildForm[]>(this.url(guildId));
  }

  save(guildId: string, id: number | null, request: GuildFormRequest): Observable<GuildForm> {
    return id === null
      ? this.http.post<GuildForm>(this.url(guildId), request)
      : this.http.put<GuildForm>(`${this.url(guildId)}/${id}`, request);
  }

  change(guildId: string, id: number, action: 'publish' | 'close'): Observable<GuildForm> {
    return this.http.post<GuildForm>(`${this.url(guildId)}/${id}/${action}`, {});
  }

  delete(guildId: string, id: number): Observable<void> {
    return this.http.delete<void>(`${this.url(guildId)}/${id}`);
  }

  responses(guildId: string, id: number, status: FormResponseStatus | '', before: number | null): Observable<FormResponsePage> {
    let params = new HttpParams();
    if (status) params = params.set('status', status);
    if (before !== null) params = params.set('before', before);
    return this.http.get<FormResponsePage>(`${this.url(guildId)}/${id}/responses`, { params });
  }

  decide(guildId: string, id: number, responseId: number, approve: boolean, reason: string): Observable<FormResponse> {
    return this.http.post<FormResponse>(`${this.url(guildId)}/${id}/responses/${responseId}/decision`, { approve, reason });
  }

  retryRole(guildId: string, id: number, responseId: number): Observable<FormResponse> {
    return this.http.post<FormResponse>(`${this.url(guildId)}/${id}/responses/${responseId}/role`, {});
  }

  private url(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/forms`;
  }
}
