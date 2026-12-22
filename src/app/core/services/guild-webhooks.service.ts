import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

export interface GuildWebhook { id: string; name: string; channelId: string; channelName: string; avatarUrl: string | null; }
export interface WebhookChannel { id: string; name: string; canMentionEveryone: boolean; }
export interface GuildWebhooksState {
  guildId: string;
  botCanManage: boolean;
  channels: WebhookChannel[];
  webhooks: GuildWebhook[];
}
export interface CreateWebhookRequest { channelId: string; name: string; avatar: string | null; }

export interface WebhookEmbedField { name: string; value: string; inline: boolean; }
export interface WebhookEmbed {
  title: string;
  description: string;
  url: string;
  color: number | null;
  timestamp: string | null;
  authorName: string;
  authorUrl: string;
  authorIconUrl: string;
  footerText: string;
  footerIconUrl: string;
  thumbnailUrl: string;
  imageUrl: string;
  fields: WebhookEmbedField[];
}
export interface WebhookMessageRequest {
  content: string;
  username: string;
  avatarUrl: string;
  allowMentions: boolean;
  embeds: WebhookEmbed[];
}
export interface WebhookDelivery { webhookId: string; channelId: string; messageId: string; }

/** Webhooks created by Coddy in a guild. Tokens and webhook URLs are never exposed by the API. */
@Injectable({ providedIn: 'root' })
export class GuildWebhooksService {
  constructor(private readonly http: HttpClient) {}

  list(guildId: string): Observable<GuildWebhooksState> {
    return this.http.get<GuildWebhooksState>(this.url(guildId));
  }

  create(guildId: string, request: CreateWebhookRequest): Observable<GuildWebhook> {
    return this.http.post<GuildWebhook>(this.url(guildId), request);
  }

  delete(guildId: string, webhookId: string): Observable<void> {
    return this.http.delete<void>(`${this.url(guildId)}/${encodeURIComponent(webhookId)}`);
  }

  send(guildId: string, webhookId: string, request: WebhookMessageRequest): Observable<WebhookDelivery> {
    return this.http.post<WebhookDelivery>(
      `${this.url(guildId)}/${encodeURIComponent(webhookId)}/messages`, request);
  }

  private url(guildId: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/webhooks`;
  }
}
