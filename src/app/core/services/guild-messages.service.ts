import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { WebhookDelivery, WebhookMessageRequest } from './guild-webhooks.service';

export type MessageRecurrence = 'ONCE' | 'DAILY' | 'WEEKLY' | 'MONTHLY';

export interface MessageTemplate { id: number; name: string; message: WebhookMessageRequest; updatedAt: string; }

/** Dates and times are local to America/Sao_Paulo; weekdays go from 1 (Monday) to 7 (Sunday). */
export interface MessageTiming {
  name: string;
  recurrence: MessageRecurrence;
  localDate: string | null;
  localTime: string;
  weekdays: number[];
  dayOfMonth: number | null;
}
export interface MessageScheduleRequest extends MessageTiming { webhookId: string; message: WebhookMessageRequest; }
export interface MessageSchedule extends MessageScheduleRequest {
  id: number;
  channelName: string;
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  nextRunAt: string | null;
  problem: string | null;
  ownerName: string | null;
}
export interface MessageDelivery {
  id: number;
  label: string | null;
  scheduled: boolean;
  channelId: string | null;
  messageId: string | null;
  status: 'SENDING' | 'SENT' | 'REJECTED' | 'UNCONFIRMED' | 'MISSED';
  problem: string | null;
  createdAt: string;
  actorName: string | null;
}
export interface MessageAutomation {
  templates: MessageTemplate[];
  schedules: MessageSchedule[];
  deliveries: MessageDelivery[];
}
export interface SentMessage {
  webhookId: string;
  channelId: string;
  channelName: string;
  messageId: string;
  authorName: string;
  content: string | null;
  embeds: WebhookMessageRequest['embeds'];
}

@Injectable({ providedIn: 'root' })
export class GuildMessagesService {
  constructor(private readonly http: HttpClient) {}

  overview(guildId: string): Observable<MessageAutomation> {
    return this.http.get<MessageAutomation>(this.url(guildId));
  }

  saveTemplate(guildId: string, id: number | null, name: string, message: WebhookMessageRequest): Observable<void> {
    const body = { name, message };
    return id === null
      ? this.http.post<void>(this.url(guildId, 'templates'), body)
      : this.http.put<void>(this.url(guildId, `templates/${id}`), body);
  }

  deleteTemplate(guildId: string, id: number): Observable<void> {
    return this.http.delete<void>(this.url(guildId, `templates/${id}`));
  }

  saveSchedule(guildId: string, id: number | null, request: MessageScheduleRequest): Observable<MessageSchedule> {
    return id === null
      ? this.http.post<MessageSchedule>(this.url(guildId, 'schedules'), request)
      : this.http.put<MessageSchedule>(this.url(guildId, `schedules/${id}`), request);
  }

  changeSchedule(guildId: string, id: number, action: 'pause' | 'resume' | 'send'): Observable<MessageSchedule | WebhookDelivery> {
    return this.http.post<MessageSchedule | WebhookDelivery>(this.url(guildId, `schedules/${id}/${action}`), {});
  }

  deleteSchedule(guildId: string, id: number): Observable<void> {
    return this.http.delete<void>(this.url(guildId, `schedules/${id}`));
  }

  readSent(guildId: string, channelId: string, messageId: string): Observable<SentMessage> {
    return this.http.get<SentMessage>(this.url(guildId, `sent/${channelId}/${messageId}`));
  }

  editSent(guildId: string, channelId: string, messageId: string, request: WebhookMessageRequest): Observable<SentMessage> {
    return this.http.put<SentMessage>(this.url(guildId, `sent/${channelId}/${messageId}`), request);
  }

  private url(guildId: string, path = ''): string {
    const base = `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/messages`;
    return path ? `${base}/${path}` : base;
  }
}
