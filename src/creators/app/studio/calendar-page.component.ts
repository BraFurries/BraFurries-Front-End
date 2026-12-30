import { Component, effect, inject, untracked, viewChild } from '@angular/core';
import { CreatorCalendarComponent } from '../../../app/modules/dashboard/creators/creator-calendar.component';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

@Component({
  selector: 'studio-calendar',
  standalone: true,
  imports: [CreatorCalendarComponent, StudioHeaderComponent],
  template: `
    <studio-header title="Calendário"></studio-header>
    <app-creator-calendar></app-creator-calendar>
  `
})
export class CalendarPageComponent {
  private readonly store = inject(StudioStore);
  private readonly calendar = viewChild(CreatorCalendarComponent);

  constructor() {
    // The calendar loads by itself; refresh it when an order changed in the panel.
    let seen = this.store.source();
    effect(() => {
      const source = this.store.source();
      if (source === seen) return;
      seen = source;
      if (source) untracked(() => this.calendar()?.refresh());
    });
  }
}
