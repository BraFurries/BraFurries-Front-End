import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { Observable } from 'rxjs';

import { ManagedServerThemesService, Theme, ThemeSchedule } from '../../../core/services/managed-server-themes.service';
import { formatSaoPaulo, saoPauloInput } from './sao-paulo-time';

@Component({
  selector: 'app-theme-schedule-card',
  standalone: false,
  templateUrl: './theme-schedule-card.component.html',
  styleUrl: './automation-shared.scss'
})
export class ThemeScheduleCardComponent implements OnChanges {
  @Input() guildId = '';
  @Input() themes: Theme[] = [];
  @Input() activeThemeId: number | null = null;

  readonly format = formatSaoPaulo;
  schedules?: ThemeSchedule[];
  adding = false;
  busy = false;
  error = '';
  success = '';
  cancellingId: number | null = null;
  themeId: number | null = null;
  applyAt = '';
  restoreAt = '';
  minimum = '';

  constructor(private readonly service: ManagedServerThemesService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId']) { this.schedules = undefined; this.close(); this.success = ''; }
    if ((changes['guildId'] || changes['activeThemeId']) && this.guildId) this.load();
  }

  /** The theme already applied only needs a date to return. */
  get returnOnly(): boolean { return this.themeId !== null && this.themeId === this.activeThemeId; }

  get valid(): boolean {
    if (this.themeId === null) return false;
    return this.returnOnly ? !!this.restoreAt : !!this.applyAt && (!this.restoreAt || this.restoreAt > this.applyAt);
  }

  load(): void {
    const guildId = this.guildId;
    this.service.listSchedules(guildId).subscribe({
      next: schedules => { if (guildId === this.guildId) { this.schedules = schedules; this.error = ''; } },
      error: error => {
        if (guildId === this.guildId) this.error = error?.error?.message || 'Não foi possível carregar a programação.';
      }
    });
  }

  open(): void {
    this.adding = true;
    this.error = '';
    this.success = '';
    this.minimum = saoPauloInput(new Date());
    this.themeId = this.activeThemeId ?? (this.themes.length === 1 ? this.themes[0].id : null);
  }

  close(): void {
    this.adding = false;
    this.themeId = null;
    this.applyAt = '';
    this.restoreAt = '';
  }

  create(): void {
    if (!this.valid || this.busy || this.themeId === null) return;
    this.run(this.service.createSchedule(this.guildId, {
      themeId: this.themeId, applyAt: this.returnOnly ? null : this.applyAt, restoreAt: this.restoreAt || null
    }), 'Tema programado.');
  }

  resume(schedule: ThemeSchedule): void {
    this.run(this.service.resumeSchedule(this.guildId, schedule.id), 'Programação retomada; agora ela está em seu nome.');
  }

  cancel(schedule: ThemeSchedule): void {
    this.cancellingId = null;
    this.run(this.service.cancelSchedule(this.guildId, schedule.id), schedule.status === 'APPLIED'
      ? 'Volta automática cancelada. O tema continua aplicado.' : 'Programação cancelada.');
  }

  isOpen(schedule: ThemeSchedule): boolean { return ['SCHEDULED', 'APPLIED', 'PAUSED'].includes(schedule.status); }

  statusLabel(schedule: ThemeSchedule): string {
    return {
      SCHEDULED: 'Programado', APPLIED: 'Aplicado', PAUSED: 'Pausado',
      COMPLETED: 'Concluído', FAILED: 'Não concluído', CANCELLED: 'Cancelado'
    }[schedule.status];
  }

  private run(request: Observable<unknown>, success: string): void {
    const guildId = this.guildId;
    this.busy = true;
    this.error = '';
    this.success = '';
    request.subscribe({
      next: () => {
        this.busy = false;
        if (guildId !== this.guildId) return;
        this.close();
        this.success = success;
        this.load();
      },
      error: error => {
        this.busy = false;
        if (guildId === this.guildId) this.error = error?.error?.message || 'Não foi possível salvar a programação.';
      }
    });
  }
}
