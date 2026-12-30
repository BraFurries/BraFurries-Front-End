import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap } from 'rxjs';
import { CreatorPace, CreatorStudioService, CreatorTypePace } from '../../../app/core/services/creator-studio.service';
import { daysLabel } from './order-progress';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

type From = 'sinceRequest' | 'sinceStart';

/** What sells, how much comes in and goes out, and how long it takes. */
@Component({
  selector: 'studio-pace',
  standalone: true,
  imports: [RouterLink, StudioHeaderComponent],
  templateUrl: './pace.component.html'
})
export class PaceComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);

  readonly periods = [3, 6, 12];
  readonly period = signal(6);
  readonly data = signal<CreatorPace | null>(null);
  readonly loading = signal(false);
  readonly failed = signal(false);
  private readonly chosen = signal<From | null>(null);
  readonly options: { id: From; label: string }[] = [
    { id: 'sinceStart', label: 'Do começo à entrega' }, { id: 'sinceRequest', label: 'Do pedido à entrega' }
  ];

  readonly popular = computed(() => bars((this.data()?.types ?? []).filter((type) => type.orders > 0), (type) => type.orders));

  /** Starts on working time as soon as there is any; older orders only have the request date. */
  readonly from = computed<From>(() => this.chosen()
    ?? (this.data()?.types.some((type) => type.sinceStart.deliveries) ? 'sinceStart' : 'sinceRequest'));
  readonly durations = computed(() => {
    const from = this.from();
    const types = (this.data()?.types ?? []).filter((type) => type[from].days !== null)
      .sort((a, b) => b[from].days! - a[from].days!);
    return bars(types, (type) => type[from].days!).map((row, index) => ({ ...row, deliveries: types[index][from].deliveries }));
  });

  readonly months = computed(() => {
    const months = this.data()?.months ?? [];
    const most = Math.max(1, ...months.map((month) => Math.max(month.orders, month.deliveries)));
    return months.map((month) => ({
      ...month, name: monthName(month.month, 'short'), fullName: monthName(month.month, 'long'),
      ordersHeight: (month.orders / most) * 100, deliveriesHeight: (month.deliveries / most) * 100
    }));
  });

  /** What the two monthly series mean together. */
  readonly balance = computed(() => {
    const data = this.data();
    if (!data) return '';
    const difference = data.orders - data.deliveries;
    if (difference === 0) return 'Você entregou tanto quanto recebeu.';
    const size = Math.abs(difference) === 1 ? '1 pedido' : `${Math.abs(difference)} pedidos`;
    return difference > 0 ? `Chegaram ${size} a mais do que você entregou.` : `Você entregou ${size} a mais do que recebeu.`;
  });

  readonly daysLabel = daysLabel;

  constructor() {
    const request = computed(() => ({ source: this.store.source(), months: this.period() }));
    let user: number | null = null;
    toObservable(request).pipe(
      switchMap(({ source, months }) => {
        this.failed.set(false);
        // Another period keeps the frame on screen; another account never does.
        if (source?.user !== user) { user = source?.user ?? null; this.data.set(null); }
        if (!source) return of(null);
        this.loading.set(true);
        return this.studio.pace(months).pipe(catchError(() => { this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed()
    ).subscribe((data) => { this.loading.set(false); this.data.set(data); });
  }

  show(from: From): void { this.chosen.set(from); }
}

function bars(types: CreatorTypePace[], value: (type: CreatorTypePace) => number) {
  const largest = Math.max(1, ...types.map(value));
  return types.map((type) => ({
    id: type.artTypeId, name: type.name ?? 'Sem tipo de arte', value: value(type), width: Math.max(1.5, (value(type) / largest) * 100)
  }));
}

function monthName(month: string, style: 'short' | 'long'): string {
  return new Intl.DateTimeFormat('pt-BR', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}), timeZone: 'UTC' })
    .format(new Date(`${month}-01T00:00:00Z`)).replace('.', '');
}
