import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { CreatorClientOrders, CreatorCommission, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { ClientAccountComponent } from './client-account.component';
import { STATUS_LABELS, civilDate, dueLabel, localToday, stageLabel } from './order-progress';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

/** One client: what to remember about them and everything they ordered. */
@Component({
  selector: 'studio-client',
  standalone: true,
  imports: [ClientAccountComponent, FormsModule, RouterLink, StudioHeaderComponent],
  templateUrl: './client.component.html'
})
export class ClientComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly today = localToday();
  readonly data = signal<CreatorClientOrders | null>(null);
  readonly failed = signal(false);
  readonly draft = signal('');
  readonly saving = signal(false);
  readonly saveFailed = signal(false);
  readonly changed = computed(() => this.draft().trim() !== (this.data()?.client.notes ?? ''));

  readonly civilDate = civilDate;
  readonly dueLabel = dueLabel;
  readonly stageLabel = stageLabel;
  readonly statusLabels = STATUS_LABELS;

  private readonly orderId = toSignal(inject(ActivatedRoute).paramMap.pipe(map((params) => Number(params.get('orderId')))), { requireSync: true });
  private shown: string | null = null;

  constructor() {
    const request = computed(() => ({ source: this.store.source(), id: this.orderId() }));
    toObservable(request).pipe(
      switchMap(({ source, id }) => {
        this.failed.set(false);
        // Another account or another client: nothing typed before belongs here.
        const key = source ? `${source.user}:${id}` : null;
        if (key !== this.shown) { this.shown = key; this.data.set(null); this.draft.set(''); this.saving.set(false); }
        if (!source) return of(null);
        return this.studio.client(id).pipe(catchError(() => { this.data.set(null); this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed()
    ).subscribe((data) => { if (data) this.show(data); });
  }

  save(): void {
    if (this.saving()) return;
    const key = this.shown;
    this.saving.set(true);
    this.saveFailed.set(false);
    this.studio.saveClientNotes(this.orderId(), this.draft().trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => {
        if (key !== this.shown) return;
        this.saving.set(false);
        this.data.set(data);
      },
      error: () => {
        if (key !== this.shown) return;
        this.saving.set(false);
        this.saveFailed.set(true);
      }
    });
  }

  open(order: CreatorCommission): void {
    void this.router.navigate([], { queryParams: { pedido: order.id }, queryParamsHandling: 'merge' });
  }

  /** A reload keeps what the artist is still typing. */
  private show(data: CreatorClientOrders): void {
    const typing = this.data() !== null && this.changed();
    this.data.set(data);
    if (!typing) this.draft.set(data.client.notes ?? '');
  }
}
