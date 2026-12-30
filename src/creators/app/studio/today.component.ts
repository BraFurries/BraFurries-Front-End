import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import {
  CreatorCalendarItem, CreatorCommission, CreatorRetentionOverview, CreatorStudioService
} from '../../../app/core/services/creator-studio.service';
import { addDays, civilDate, dueLabel, localToday, nextAction, progressOf, stageLabel } from './order-progress';
import { StrokeComponent } from './stroke.component';
import { ClientRequestsComponent } from './client-requests.component';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

const DESK_SIZE = 6;

interface TodayData {
  desk: { order: CreatorCommission; planned: string | null }[];
  deskTotal: number;
  next: CreatorCommission | null;
  waiting: CreatorCommission[];
  deliveries: CreatorCalendarItem[];
}

/** Opens the day: what is on the desk, what comes next and what is due. */
@Component({
  selector: 'studio-today',
  standalone: true,
  imports: [ClientRequestsComponent, RouterLink, StrokeComponent, StudioHeaderComponent],
  templateUrl: './today.component.html'
})
export class TodayComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly router = inject(Router);

  readonly today = localToday();
  readonly title = capitalize(new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${this.today}T00:00:00Z`)).replace('-feira', ''));
  readonly data = signal<TodayData | null>(null);
  readonly failed = signal(false);
  readonly retention = signal<CreatorRetentionOverview | null>(null);
  readonly empty = computed(() => {
    const data = this.data();
    return !!data && !data.deskTotal && !data.next && !data.waiting.length && !data.deliveries.length;
  });
  readonly showPrivacy = signal(false);

  readonly civilDate = civilDate;
  readonly dueLabel = dueLabel;
  readonly nextAction = nextAction;
  readonly progressOf = progressOf;
  readonly stageLabel = stageLabel;

  constructor() {
    toObservable(this.store.source).pipe(
      switchMap((source) => {
        this.failed.set(false);
        if (!source) { this.data.set(null); return of(null); }
        return forkJoin({
          desk: this.studio.commissions('IN_PROGRESS', 1, 50),
          queue: this.studio.commissions('QUEUED', 1, 1),
          waiting: this.studio.commissions('WAITING', 1, 5),
          calendar: this.studio.calendar(addDays(this.today, -11), addDays(this.today, 30), 1, 100, 'ACTIVE')
        }).pipe(
          map((result) => this.arrange(result.desk.items, result.desk.total, result.queue.items[0] ?? null, result.waiting.items, result.calendar.items)),
          catchError(() => { this.data.set(null); this.failed.set(true); return of(null); })
        );
      }), takeUntilDestroyed()
    ).subscribe((data) => { if (data) this.data.set(data); });

    // Notices about data kept in the studio; a failure here never blocks the day.
    toObservable(computed(() => this.store.source()?.user ?? null)).pipe(
      switchMap((user) => {
        this.showPrivacy.set(user !== null && !privacyAcknowledged(user));
        return user === null ? of(null) : this.studio.retention().pipe(catchError(() => of(null)));
      }), takeUntilDestroyed()
    ).subscribe((retention) => this.retention.set(retention));
  }

  open(id: number): void { void this.router.navigate([], { queryParams: { pedido: id }, queryParamsHandling: 'merge' }); }

  acknowledgePrivacy(): void {
    this.showPrivacy.set(false);
    try { localStorage.setItem(privacyKey(this.store.userId()!), '1'); } catch { /* Shown again next time. */ }
  }

  /** Planned for today (or late) first, then the closest delivery, then the oldest order. */
  private arrange(desk: CreatorCommission[], deskTotal: number, next: CreatorCommission | null,
                  waiting: CreatorCommission[], calendar: CreatorCalendarItem[]): TodayData {
    const planned = new Map<number, string>();
    calendar.filter((item) => item.kind !== 'DELIVERY' && item.date !== null && item.date <= this.today)
      .forEach((item) => { if (!planned.has(item.commissionId)) planned.set(item.commissionId, item.date!); });
    const last = '9999-12-31';
    return {
      desk: desk.map((order) => ({ order, planned: planned.get(order.id) ?? null }))
        .sort((a, b) => (a.planned ?? last).localeCompare(b.planned ?? last)
          || (a.order.dueOn ?? last).localeCompare(b.order.dueOn ?? last)
          || a.order.requestedOn.localeCompare(b.order.requestedOn))
        .slice(0, DESK_SIZE),
      deskTotal, next, waiting,
      deliveries: calendar.filter((item) => item.kind === 'DELIVERY').slice(0, 5)
    };
  }
}

// Same key as the dashboard studio on this browser profile.
const privacyKey = (userId: number) => `brf.creator-studio.privacy-notice.v1.${userId}`;

function privacyAcknowledged(userId: number): boolean {
  try { return localStorage.getItem(privacyKey(userId)) === '1'; } catch { return false; }
}

function capitalize(text: string): string { return text.charAt(0).toUpperCase() + text.slice(1); }
