import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Observable } from 'rxjs';

import {
  GuildWebhook,
  GuildWebhooksService,
  GuildWebhooksState,
  WebhookChannel,
  WebhookEmbed,
  WebhookMessageRequest
} from '../../../core/services/guild-webhooks.service';

const AVATAR_SIZE = 256;

@Component({
  selector: 'app-webhooks-panel',
  standalone: false,
  templateUrl: './webhooks-panel.component.html',
  styleUrl: './webhooks-panel.component.scss'
})
export class WebhooksPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() savingChange = new EventEmitter<boolean>();

  readonly limits = { content: 2000, embeds: 10, embedText: 6000, fields: 25 };

  state?: GuildWebhooksState;
  loading = false;
  busy = false;
  error = '';
  success = '';
  deliveredUrl = '';

  creating = false;
  newWebhook = this.emptyWebhook();
  selectedId = '';
  deletingId = '';
  message = this.emptyMessage();
  openEmbed = 0;

  private generation = 0;

  constructor(private readonly service: GuildWebhooksService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) {
      this.creating = false;
      this.newWebhook = this.emptyWebhook();
      this.selectedId = '';
      this.message = this.emptyMessage();
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.generation++;
    this.dirtyChange.emit(false);
    this.savingChange.emit(false);
  }

  get selected(): GuildWebhook | undefined { return this.state?.webhooks.find(item => item.id === this.selectedId); }
  get selectedChannel(): WebhookChannel | undefined {
    return this.state?.channels.find(item => item.id === this.selected?.channelId);
  }

  get dirty(): boolean {
    return JSON.stringify(this.message) !== JSON.stringify(this.emptyMessage())
      || JSON.stringify(this.newWebhook) !== JSON.stringify(this.emptyWebhook());
  }

  get embedTextLength(): number {
    return this.message.embeds.reduce((total, embed) => total
      + embed.title.length + embed.description.length + embed.authorName.length + embed.footerText.length
      + embed.fields.reduce((sum, field) => sum + field.name.length + field.value.length, 0), 0);
  }

  /** Only what blocks sending; the API remains the authority for the full validation. */
  get blockedReason(): string {
    if (!this.message.content.trim() && !this.message.embeds.length) return 'Escreva uma mensagem ou adicione um embed.';
    if (this.message.content.length > this.limits.content) return 'A mensagem passou do limite de caracteres.';
    if (this.embedTextLength > this.limits.embedText) return 'Os textos dos embeds passaram do limite de caracteres.';
    if (this.message.embeds.some(embed => embed.fields.some(field => !field.name.trim() || !field.value.trim()))) {
      return 'Preencha o nome e o valor de cada campo.';
    }
    return '';
  }

  changed(): void {
    this.error = '';
    this.success = '';
    this.deliveredUrl = '';
    this.dirtyChange.emit(this.dirty);
  }

  load(selectId = this.selectedId): void {
    const generation = ++this.generation;
    this.loading = true;
    this.state = undefined;
    this.error = '';
    this.service.list(this.guildId).subscribe({
      next: state => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.state = state;
        this.select(state.webhooks.find(item => item.id === selectId) ?? state.webhooks[0]);
        this.creating = state.botCanManage && !state.webhooks.length;
      },
      error: error => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.error = this.messageOf(error, 'Não foi possível carregar os webhooks.');
      }
    });
  }

  select(webhook: GuildWebhook | undefined): void {
    this.selectedId = webhook?.id ?? '';
    this.deletingId = '';
    if (!this.selectedChannel?.canMentionEveryone) this.message.allowMentions = false;
  }

  cancelCreate(): void {
    this.creating = false;
    this.newWebhook = this.emptyWebhook();
    this.changed();
  }

  async pickAvatar(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      this.newWebhook.avatar = await this.resizeAvatar(file);
      this.changed();
    } catch {
      this.error = 'Não foi possível ler esta imagem. Use PNG, JPEG ou GIF.';
    }
  }

  create(): void {
    if (this.busy || !this.newWebhook.name.trim() || !this.newWebhook.channelId) return;
    this.run(this.service.create(this.guildId, { ...this.newWebhook, name: this.newWebhook.name.trim() }),
      'Não foi possível criar o webhook.', webhook => {
        this.state?.webhooks.push(webhook);
        this.cancelCreate();
        this.select(webhook);
        this.success = `Webhook ${webhook.name} criado em #${webhook.channelName}.`;
      });
  }

  remove(webhook: GuildWebhook): void {
    if (this.busy) return;
    this.run(this.service.delete(this.guildId, webhook.id), 'Não foi possível excluir o webhook.', () => {
      if (this.state) this.state.webhooks = this.state.webhooks.filter(item => item.id !== webhook.id);
      if (this.selectedId === webhook.id) this.select(this.state?.webhooks[0]);
      this.deletingId = '';
      this.success = `Webhook ${webhook.name} excluído.`;
    });
  }

  send(): void {
    const webhook = this.selected;
    if (!webhook || this.busy || this.blockedReason) return;
    const sentAt = new Date().toISOString();
    const request: WebhookMessageRequest = {
      ...this.message,
      embeds: this.message.embeds.map(embed => ({ ...embed, timestamp: embed.timestamp ? sentAt : null }))
    };
    this.run(this.service.send(this.guildId, webhook.id, request), 'Não foi possível enviar a mensagem.', delivery => {
      this.message = this.emptyMessage();
      this.openEmbed = 0;
      this.dirtyChange.emit(this.dirty);
      this.success = `Mensagem enviada em #${webhook.channelName}.`;
      this.deliveredUrl = `https://discord.com/channels/${this.guildId}/${delivery.channelId}/${delivery.messageId}`;
    });
  }

  addEmbed(): void {
    if (this.message.embeds.length >= this.limits.embeds) return;
    this.message.embeds.push({
      title: '', description: '', url: '', color: 0x8a3594, timestamp: null, authorName: '', authorUrl: '',
      authorIconUrl: '', footerText: '', footerIconUrl: '', thumbnailUrl: '', imageUrl: '', fields: []
    });
    this.openEmbed = this.message.embeds.length - 1;
    this.changed();
  }

  removeEmbed(index: number): void {
    this.message.embeds.splice(index, 1);
    this.openEmbed = Math.max(0, Math.min(this.openEmbed, this.message.embeds.length - 1));
    this.changed();
  }

  addField(embed: WebhookEmbed): void {
    if (embed.fields.length < this.limits.fields) embed.fields.push({ name: '', value: '', inline: false });
    this.changed();
  }

  removeField(embed: WebhookEmbed, index: number): void {
    embed.fields.splice(index, 1);
    this.changed();
  }

  hexColor(embed: WebhookEmbed): string { return `#${(embed.color ?? 0).toString(16).padStart(6, '0')}`; }

  setColor(embed: WebhookEmbed, hex: string): void {
    embed.color = parseInt(hex.slice(1), 16);
    this.changed();
  }

  private run<T>(request: Observable<T>, fallback: string, done: (result: T) => void): void {
    const guildId = this.guildId;
    this.busy = true;
    this.savingChange.emit(true);
    this.error = '';
    this.success = '';
    this.deliveredUrl = '';
    const finish = () => { this.busy = false; this.savingChange.emit(false); };
    request.subscribe({
      next: result => { finish(); if (guildId === this.guildId) done(result); },
      error: error => { finish(); if (guildId === this.guildId) this.error = this.messageOf(error, fallback); }
    });
  }

  private messageOf(error: any, fallback: string): string { return error?.error?.message || fallback; }

  /** Shrinks to Discord's avatar size, so large photos never travel to the API. */
  private async resizeAvatar(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIZE;
    canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2,
      side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    bitmap.close();
    return canvas.toDataURL('image/png');
  }

  private emptyWebhook(): { name: string; channelId: string; avatar: string | null } {
    return { name: '', channelId: '', avatar: null };
  }

  private emptyMessage(): WebhookMessageRequest {
    return { content: '', username: '', avatarUrl: '', allowMentions: false, embeds: [] };
  }
}
