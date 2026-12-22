import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Observable } from 'rxjs';

import {
  GuildMessagesService,
  MessageAutomation,
  MessageSchedule,
  MessageTemplate,
  MessageTiming,
  SentMessage
} from '../../../core/services/guild-messages.service';
import {
  GuildWebhook,
  GuildWebhooksService,
  GuildWebhooksState,
  WebhookChannel,
  WebhookEmbed,
  WebhookMessageRequest
} from '../../../core/services/guild-webhooks.service';
import { formatSaoPaulo } from './sao-paulo-time';

const AVATAR_SIZE = 256;

@Component({
  selector: 'app-webhooks-panel',
  standalone: false,
  templateUrl: './webhooks-panel.component.html',
  styleUrls: ['./automation-shared.scss', './webhooks-panel.component.scss']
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

  /** Templates, schedules and history. Webhooks keep working while this is unavailable. */
  automation?: MessageAutomation;
  automationError = '';
  editingSent?: SentMessage;
  editingSchedule?: MessageSchedule;
  scheduling = false;
  /** Waiting for the person to accept losing the current draft. */
  replacement?: () => void;

  private generation = 0;
  private baseline = JSON.stringify(this.emptyMessage());

  constructor(private readonly service: GuildWebhooksService, private readonly messages: GuildMessagesService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) {
      this.creating = false;
      this.newWebhook = this.emptyWebhook();
      this.selectedId = '';
      this.resetComposer();
      this.load();
      this.loadAutomation();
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
    return JSON.stringify(this.message) !== this.baseline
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
    this.run(this.service.send(this.guildId, webhook.id, this.outgoing()), 'Não foi possível enviar a mensagem.', delivery => {
      this.resetComposer();
      this.loadAutomation();
      this.success = `Mensagem enviada em #${webhook.channelName}.`;
      this.deliveredUrl = `https://discord.com/channels/${this.guildId}/${delivery.channelId}/${delivery.messageId}`;
    });
  }

  /** The message as the API expects it: "now" becomes the current time, other dates stay. */
  outgoing(): WebhookMessageRequest {
    const now = new Date().toISOString();
    return {
      ...this.message,
      embeds: this.message.embeds.map(embed => ({ ...embed, timestamp: embed.timestamp === 'now' ? now : embed.timestamp }))
    };
  }

  get storable(): WebhookMessageRequest | null { return this.blockedReason ? null : this.outgoing(); }

  loadAutomation(): void {
    const guildId = this.guildId;
    this.messages.overview(guildId).subscribe({
      next: automation => {
        if (guildId !== this.guildId) return;
        this.automation = automation;
        this.automationError = '';
      },
      error: error => {
        if (guildId !== this.guildId) return;
        this.automation = undefined;
        this.automationError = this.messageOf(error, 'Não foi possível carregar modelos e agendamentos.');
      }
    });
  }

  /** Actions requested by the template and schedule lists. */
  runAutomation(action: { request: Observable<unknown>; success: string }): void {
    this.run(action.request, 'Não foi possível concluir a ação.', () => {
      this.success = action.success;
      this.loadAutomation();
    }, () => this.loadAutomation());
  }

  useTemplate(template: MessageTemplate): void {
    this.replaceDraft(() => {
      const { editingSent, editingSchedule, baseline } = this;
      this.resetComposer();
      // A template can fill the schedule or the sent message being edited.
      this.editingSent = editingSent;
      this.editingSchedule = editingSchedule;
      this.scheduling = !!editingSchedule;
      this.baseline = baseline;
      this.message = this.draftOf(template.message);
      this.changed();
    });
  }

  editSchedule(schedule: MessageSchedule): void {
    this.replaceDraft(() => {
      this.resetComposer();
      this.editingSchedule = schedule;
      this.scheduling = true;
      this.select(this.state?.webhooks.find(item => item.id === schedule.webhookId) ?? this.selected);
      this.setBaseline(this.draftOf(schedule.message));
      this.showComposer();
    });
  }

  saveSchedule(timing: MessageTiming): void {
    const webhook = this.selected;
    if (!webhook || this.busy || this.blockedReason) return;
    const id = this.editingSchedule?.id ?? null;
    this.run(this.messages.saveSchedule(this.guildId, id, { ...timing, webhookId: webhook.id, message: this.outgoing() }),
      'Não foi possível agendar a mensagem.', schedule => {
        this.resetComposer();
        this.loadAutomation();
        this.success = `${schedule.name} agendado para ${formatSaoPaulo(schedule.nextRunAt)}, horário de Brasília.`;
      });
  }

  openSent(target: { channelId: string; messageId: string }): void {
    this.replaceDraft(() => this.run(this.messages.readSent(this.guildId, target.channelId, target.messageId),
      'Não foi possível abrir a mensagem.', sent => {
        this.resetComposer();
        this.editingSent = sent;
        this.setBaseline(this.draftOf({ ...this.emptyMessage(), content: sent.content ?? '', embeds: sent.embeds }, true));
        this.showComposer();
      }));
  }

  saveSent(): void {
    const sent = this.editingSent;
    if (!sent || this.busy || this.blockedReason || !this.dirty) return;
    this.run(this.messages.editSent(this.guildId, sent.channelId, sent.messageId, this.outgoing()),
      'Não foi possível salvar a mensagem.', () => {
        this.resetComposer();
        this.success = `Mensagem atualizada em #${sent.channelName}.`;
        this.deliveredUrl = `https://discord.com/channels/${this.guildId}/${sent.channelId}/${sent.messageId}`;
      });
  }

  cancelEditing(): void { this.replaceDraft(() => this.resetComposer()); }

  acceptReplacement(): void {
    const action = this.replacement;
    this.replacement = undefined;
    action?.();
  }

  private replaceDraft(action: () => void): void {
    if (this.busy) return;
    if (JSON.stringify(this.message) === this.baseline) action();
    else this.replacement = action;
  }

  private resetComposer(): void {
    this.editingSent = undefined;
    this.editingSchedule = undefined;
    this.scheduling = false;
    this.replacement = undefined;
    this.setBaseline(this.emptyMessage());
  }

  private setBaseline(message: WebhookMessageRequest): void {
    this.message = message;
    this.baseline = JSON.stringify(message);
    this.openEmbed = 0;
    this.dirtyChange.emit(this.dirty);
  }

  /** Stored embeds only remember that the sending time is shown; published ones have a real date. */
  private draftOf(message: WebhookMessageRequest, keepDates = false): WebhookMessageRequest {
    return {
      content: message.content ?? '', username: message.username ?? '', avatarUrl: message.avatarUrl ?? '',
      allowMentions: message.allowMentions,
      embeds: message.embeds.map(embed => ({
        title: embed.title ?? '', description: embed.description ?? '', url: embed.url ?? '', color: embed.color,
        timestamp: embed.timestamp ? (keepDates ? embed.timestamp : 'now') : null,
        authorName: embed.authorName ?? '', authorUrl: embed.authorUrl ?? '', authorIconUrl: embed.authorIconUrl ?? '',
        footerText: embed.footerText ?? '', footerIconUrl: embed.footerIconUrl ?? '',
        thumbnailUrl: embed.thumbnailUrl ?? '', imageUrl: embed.imageUrl ?? '',
        fields: (embed.fields ?? []).map(field => ({ ...field }))
      }))
    };
  }

  private showComposer(): void {
    setTimeout(() => document.querySelector('.composer')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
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

  private run<T>(request: Observable<T>, fallback: string, done: (result: T) => void, failed?: () => void): void {
    const guildId = this.guildId;
    this.busy = true;
    this.savingChange.emit(true);
    this.error = '';
    this.success = '';
    this.deliveredUrl = '';
    const finish = () => { this.busy = false; this.savingChange.emit(false); };
    request.subscribe({
      next: result => { finish(); if (guildId === this.guildId) done(result); },
      error: error => {
        finish();
        if (guildId !== this.guildId) return;
        this.error = this.messageOf(error, fallback);
        failed?.();
      }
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
