import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Observable } from 'rxjs';

import { GuildMessagesService, MessageAutomation, MessageDelivery, MessageSchedule } from '../../../core/services/guild-messages.service';
import { WEEKDAYS } from './message-schedule-form.component';
import { formatSaoPaulo } from './sao-paulo-time';

@Component({
  selector: 'app-message-automation-list',
  standalone: false,
  templateUrl: './message-automation-list.component.html',
  styleUrl: './automation-shared.scss'
})
export class MessageAutomationListComponent {
  @Input() guildId = '';
  @Input() automation?: MessageAutomation;
  @Input() busy = false;
  @Output() edit = new EventEmitter<MessageSchedule>();
  @Output() openSent = new EventEmitter<{ channelId: string; messageId: string }>();
  @Output() run = new EventEmitter<{ request: Observable<unknown>; success: string }>();

  readonly format = formatSaoPaulo;
  confirming: { id: number; action: 'send' | 'delete' } | null = null;
  link = '';
  linkError = '';

  constructor(private readonly service: GuildMessagesService) {}

  when(schedule: MessageSchedule): string {
    const time = schedule.localTime.slice(0, 5);
    switch (schedule.recurrence) {
      case 'DAILY': return `Todo dia às ${time}`;
      case 'WEEKLY': return `${schedule.weekdays.map(day => WEEKDAYS[day - 1]).join(', ')} às ${time}`;
      case 'MONTHLY': return `Todo dia ${schedule.dayOfMonth} às ${time}`;
      default: return `${(schedule.localDate ?? '').split('-').reverse().join('/')} às ${time}`;
    }
  }

  scheduleStatus(schedule: MessageSchedule): string {
    return { ACTIVE: 'Ativo', PAUSED: 'Pausado', COMPLETED: 'Encerrado' }[schedule.status];
  }

  deliveryStatus(delivery: MessageDelivery): string {
    return {
      SENDING: 'Enviando', SENT: 'Enviada', REJECTED: 'Recusada', UNCONFIRMED: 'Sem confirmação', MISSED: 'Não enviada'
    }[delivery.status];
  }

  url(delivery: MessageDelivery): string {
    return `https://discord.com/channels/${this.guildId}/${delivery.channelId}/${delivery.messageId}`;
  }

  toggle(schedule: MessageSchedule): void {
    const pause = schedule.status === 'ACTIVE';
    this.run.emit({
      request: this.service.changeSchedule(this.guildId, schedule.id, pause ? 'pause' : 'resume'),
      success: pause ? `${schedule.name} pausado.` : `${schedule.name} retomado; agora ele está em seu nome.`
    });
  }

  confirm(schedule: MessageSchedule): void {
    const action = this.confirming?.action;
    this.confirming = null;
    if (action === 'send') {
      this.run.emit({ request: this.service.changeSchedule(this.guildId, schedule.id, 'send'), success: `${schedule.name} enviado agora.` });
    } else if (action === 'delete') {
      this.run.emit({ request: this.service.deleteSchedule(this.guildId, schedule.id), success: `${schedule.name} excluído.` });
    }
  }

  openLink(): void {
    const match = /\/channels\/(\d+)\/(\d+)\/(\d+)\/?$/.exec(this.link.trim());
    if (!match || match[1] !== this.guildId) {
      this.linkError = match ? 'Este link é de outro servidor.' : 'Cole o link completo da mensagem no Discord.';
      return;
    }
    this.linkError = '';
    this.link = '';
    this.openSent.emit({ channelId: match[2], messageId: match[3] });
  }
}
