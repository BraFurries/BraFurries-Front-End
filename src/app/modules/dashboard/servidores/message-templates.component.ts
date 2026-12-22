import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Observable } from 'rxjs';

import { GuildMessagesService, MessageTemplate } from '../../../core/services/guild-messages.service';
import { WebhookMessageRequest } from '../../../core/services/guild-webhooks.service';

@Component({
  selector: 'app-message-templates',
  standalone: false,
  templateUrl: './message-templates.component.html',
  styleUrl: './automation-shared.scss'
})
export class MessageTemplatesComponent {
  @Input() guildId = '';
  @Input() templates: MessageTemplate[] = [];
  /** The message ready to be stored, or null while it cannot be saved. */
  @Input() message: WebhookMessageRequest | null = null;
  @Input() busy = false;
  @Output() use = new EventEmitter<MessageTemplate>();
  @Output() run = new EventEmitter<{ request: Observable<unknown>; success: string }>();

  selectedId: number | null = null;
  naming = false;
  deleting = false;
  name = '';

  constructor(private readonly service: GuildMessagesService) {}

  get selected(): MessageTemplate | undefined { return this.templates.find(item => item.id === this.selectedId); }

  pick(): void { this.deleting = false; this.naming = false; }

  saveNew(): void {
    const name = this.name.trim();
    if (!this.message || !name) return;
    this.run.emit({ request: this.service.saveTemplate(this.guildId, null, name, this.message), success: `Modelo ${name} salvo.` });
    this.naming = false;
    this.name = '';
  }

  update(): void {
    const template = this.selected;
    if (!this.message || !template) return;
    this.run.emit({
      request: this.service.saveTemplate(this.guildId, template.id, template.name, this.message),
      success: `Modelo ${template.name} atualizado.`
    });
  }

  remove(): void {
    const template = this.selected;
    if (!template) return;
    this.run.emit({ request: this.service.deleteTemplate(this.guildId, template.id), success: `Modelo ${template.name} excluído.` });
    this.selectedId = null;
    this.deleting = false;
  }
}
