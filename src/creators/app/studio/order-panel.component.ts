import { Component, ElementRef, HostListener, OnDestroy, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import {
  CreatorClient, CreatorCommission, CreatorCommissionStatus, CreatorCommissionStep, CreatorReference, CreatorStudioService
} from '../../../app/core/services/creator-studio.service';
import { STATUS_LABELS, civilDate, currentStep, dueLabel, nextAction, progressOf, sorted } from './order-progress';
import { OrderSharingComponent } from './order-sharing.component';
import { StrokeComponent } from './stroke.component';
import { StudioStore } from './studio-store.service';

interface OrderDetails { order: CreatorCommission; steps: CreatorCommissionStep[]; references: CreatorReference[]; client: CreatorClient | null; }

/** An order beside the page the artist was on. The full record stays one link away. */
@Component({
  selector: 'studio-order-panel',
  standalone: true,
  imports: [FormsModule, OrderSharingComponent, RouterLink, StrokeComponent],
  templateUrl: './order-panel.component.html'
})
export class OrderPanelComponent implements OnDestroy {
  readonly orderId = input.required<number>();
  readonly closed = output<void>();
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly opener = document.activeElement as HTMLElement | null;
  private focusedOrder: number | null = null;

  readonly statuses = Object.entries(STATUS_LABELS).map(([value, label]) => ({ value: value as CreatorCommissionStatus, label }));
  readonly details = signal<OrderDetails | null>(null);
  readonly failed = signal(false);
  readonly current = computed(() => currentStep(this.details()?.steps ?? []));
  readonly busy = computed(() => this.store.busyId() !== null);
  readonly progress = computed(() => {
    const details = this.details();
    if (!details) return null;
    return progressOf({
      ...details.order, totalSteps: details.steps.length,
      completedSteps: details.steps.filter((step) => step.status === 'DONE').length
    });
  });

  readonly civilDate = civilDate;
  readonly dueLabel = dueLabel;
  readonly nextAction = nextAction;

  constructor() {
    const request = computed(() => ({ id: this.orderId(), source: this.store.source() }));
    toObservable(request).pipe(
      switchMap(({ id, source }) => {
        if (this.details()?.order.id !== id || !source) this.details.set(null);
        this.failed.set(false);
        if (!source) return of(null);
        return forkJoin({
          order: this.studio.findCommission(id), steps: this.studio.commissionSteps(id), references: this.studio.references(id),
          // The order still opens if only this part fails.
          client: this.studio.client(id).pipe(map((result) => result.client), catchError(() => of(null)))
        }).pipe(
          map((details) => ({ ...details, steps: sorted(details.steps) })),
          catchError(() => { this.details.set(null); this.failed.set(true); return of(null); })
        );
      }), takeUntilDestroyed()
    ).subscribe((details) => { if (details) this.details.set(details); });

    effect(() => {
      const heading = this.heading()?.nativeElement;
      if (heading && this.focusedOrder !== this.orderId()) {
        this.focusedOrder = this.orderId();
        heading.focus({ preventScroll: true });
      }
    });
  }

  ngOnDestroy(): void { if (this.opener?.isConnected) this.opener.focus({ preventScroll: true }); }

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: KeyboardEvent): void {
    // A dialog on top handles its own Escape.
    if (!event.defaultPrevented && !document.querySelector('dialog[open]')) this.closed.emit();
  }

  setStatus(order: CreatorCommission, status: CreatorCommissionStatus): void { this.store.changeStatus(order, status); }

  stepState(step: CreatorCommissionStep): string {
    if (step.status === 'DONE') return 'Pronta';
    if (step.id !== this.current()?.id) return '';
    return step.status === 'WAITING_APPROVAL' ? 'Esperando aprovação' : 'Agora';
  }
}
