import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** A word that, posted in a thread, makes Coddy mention a role (e.g. #arte → @Artistas). */
export interface HashtagMapping { hashtag: string; roleId: string; }

export interface ThreadAutomations {
  hashtagMentions: { enabled: boolean; channelIds: string[]; authorRoleId: string | null; mappings: HashtagMapping[] };
  threadOwnerOnly: { enabled: boolean; forumChannelIds: string[] };
}

export interface BirthdayMessage { message: string | null; defaultMessage: string; }

/** Thread automations and birthday message (API: /user/me/guilds/{guildId}/automations). */
@Injectable({ providedIn: 'root' })
export class ManagedServersAutomationsService {
  constructor(private readonly http: HttpClient) {}

  getThreads(guildId: string): Observable<ThreadAutomations> {
    return this.http.get<ThreadAutomations>(this.url(guildId, 'threads'));
  }

  updateThreads(guildId: string, value: ThreadAutomations): Observable<ThreadAutomations> {
    return this.http.put<ThreadAutomations>(this.url(guildId, 'threads'), value);
  }

  getBirthdayMessage(guildId: string): Observable<BirthdayMessage> {
    return this.http.get<BirthdayMessage>(this.url(guildId, 'birthday-message'));
  }

  updateBirthdayMessage(guildId: string, message: string | null): Observable<BirthdayMessage> {
    return this.http.put<BirthdayMessage>(this.url(guildId, 'birthday-message'), { message });
  }

  private url(guildId: string, path: string): string {
    return `${environment.apiBaseUrl}/user/me/guilds/${encodeURIComponent(guildId)}/automations/${path}`;
  }
}
