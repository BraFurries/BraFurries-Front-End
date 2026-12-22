import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';

import { MessageRecurrence, MessageTiming } from '../../../core/services/guild-messages.service';
import { saoPauloInput } from './sao-paulo-time';

export const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];

@Component({
  selector: 'app-message-schedule-form',
  standalone: false,
  templateUrl: './message-schedule-form.component.html',
  styleUrls: ['./automation-shared.scss', './message-schedule-form.component.scss']
})
export class MessageScheduleFormComponent implements OnChanges {
  /** The schedule being edited, or null for a new one. */
  @Input() value: MessageTiming | null = null;
  @Input() busy = false;
  @Input() blocked = false;
  @Output() save = new EventEmitter<MessageTiming>();
  @Output() cancel = new EventEmitter<void>();

  readonly weekdays = WEEKDAYS;
  readonly recurrences: { id: MessageRecurrence; label: string }[] = [
    { id: 'ONCE', label: 'Uma vez' }, { id: 'DAILY', label: 'Todo dia' },
    { id: 'WEEKLY', label: 'Dias da semana' }, { id: 'MONTHLY', label: 'Todo mês' }
  ];
  timing = this.empty();
  today = '';

  ngOnChanges(changes: { [key: string]: unknown }): void {
    if (!changes['value']) return;
    this.today = saoPauloInput(new Date()).slice(0, 10);
    this.timing = this.value
      ? {
          name: this.value.name, recurrence: this.value.recurrence, localDate: this.value.localDate ?? this.today,
          localTime: this.value.localTime.slice(0, 5), weekdays: [...this.value.weekdays], dayOfMonth: this.value.dayOfMonth ?? 1
        }
      : this.empty();
  }

  get valid(): boolean {
    const timing = this.timing;
    return !!timing.name.trim() && !!timing.localTime
      && (timing.recurrence !== 'ONCE' || !!timing.localDate)
      && (timing.recurrence !== 'WEEKLY' || timing.weekdays.length > 0)
      && (timing.recurrence !== 'MONTHLY' || (Number(timing.dayOfMonth) >= 1 && Number(timing.dayOfMonth) <= 31));
  }

  toggleDay(day: number): void {
    this.timing.weekdays = this.timing.weekdays.includes(day)
      ? this.timing.weekdays.filter(item => item !== day)
      : [...this.timing.weekdays, day].sort();
  }

  submit(): void {
    if (!this.valid || this.busy || this.blocked) return;
    const { recurrence } = this.timing;
    this.save.emit({
      ...this.timing,
      name: this.timing.name.trim(),
      localDate: recurrence === 'ONCE' ? this.timing.localDate : null,
      weekdays: recurrence === 'WEEKLY' ? this.timing.weekdays : [],
      dayOfMonth: recurrence === 'MONTHLY' ? Number(this.timing.dayOfMonth) : null
    });
  }

  private empty(): MessageTiming {
    return {
      name: '', recurrence: 'ONCE', localDate: saoPauloInput(new Date()).slice(0, 10), localTime: '',
      weekdays: [], dayOfMonth: 1
    };
  }
}
