import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { CreatorPace, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { daysLabel } from './order-progress';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

type From = 'sinceRequest' | 'sinceStart';

/** How long each kind of art usually takes, to help the artist agree on dates. */
@Component({
  selector: 'studio-pace',
  standalone: true,
  imports: [StudioHeaderComponent],
  templateUrl: './pace.component.html'
})
export class PaceComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);

  readonly data = signal<CreatorPace | null>(null);
  readonly failed = signal(false);
  private readonly chosen = signal<From | null>(null);
  readonly options: { id: From; label: string }[] = [
    { id: 'sinceStart', label: 'Do começo à entrega' }, { id: 'sinceRequest', label: 'Do pedido à entrega' }
  ];

  /** Starts on working time as soon as there is any; older orders only have the request date. */
  readonly from = computed<From>(() => this.chosen()
    ?? (this.data()?.types.some((type) => type.sinceStart.deliveries) ? 'sinceStart' : 'sinceRequest'));
  readonly rows = computed(() => {
    const from = this.from();
    const rows = (this.data()?.types ?? []).filter((type) => type[from].days !== null)
      .map((type) => ({ id: type.artTypeId, name: type.name ?? 'Sem tipo de arte', days: type[from].days!, deliveries: type[from].deliveries }));
    const longest = Math.max(1, ...rows.map((row) => row.days));
    return rows.map((row) => ({ ...row, width: Math.max(2, (row.days / longest) * 100) }));
  });
  readonly months = computed(() => {
    const months = this.data()?.months ?? [];
    const most = Math.max(1, ...months.map((month) => month.deliveries));
    return months.map((month) => ({ ...month, name: monthName(month.month), height: (month.deliveries / most) * 100 }));
  });
  readonly delivered = computed(() => (this.data()?.types ?? []).reduce((total, type) => total + type.deliveries, 0));
  readonly daysLabel = daysLabel;

  constructor() {
    toObservable(this.store.source).pipe(
      switchMap((source) => {
        this.failed.set(false);
        return source ? this.studio.pace().pipe(catchError(() => { this.failed.set(true); return of(null); })) : of(null);
      }), takeUntilDestroyed()
    ).subscribe((data) => this.data.set(data));
  }

  show(from: From): void { this.chosen.set(from); }
}

function monthName(month: string): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'short', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`)).replace('.', '');
}
