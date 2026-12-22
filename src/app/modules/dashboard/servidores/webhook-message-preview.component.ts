import { Component, Input } from '@angular/core';

import { WebhookEmbed } from '../../../core/services/guild-webhooks.service';
import { renderDiscordMarkdown } from './discord-markdown';

@Component({
  selector: 'app-webhook-message-preview',
  standalone: false,
  templateUrl: './webhook-message-preview.component.html',
  styleUrl: './webhook-message-preview.component.scss'
})
export class WebhookMessagePreviewComponent {
  @Input() name = '';
  @Input() avatarUrl = '';
  @Input() content = '';
  @Input() embeds: WebhookEmbed[] = [];

  readonly now = new Date();

  render(text: string, blocks = true): string { return renderDiscordMarkdown(text, blocks); }

  color(embed: WebhookEmbed): string {
    return embed.color === null ? '#d1d5db' : `#${embed.color.toString(16).padStart(6, '0')}`;
  }

  /** Images are only loaded from complete http(s) links, not on every typed letter. */
  image(url: string): string | null { return /^https?:\/\/[^\s/]+\.[^\s/]+\/\S+$/.test(url.trim()) ? url.trim() : null; }

  isEmpty(embed: WebhookEmbed): boolean {
    return ![embed.title, embed.description, embed.authorName, embed.footerText, embed.imageUrl, embed.thumbnailUrl]
      .some(value => value.trim()) && !embed.fields.length;
  }
}
