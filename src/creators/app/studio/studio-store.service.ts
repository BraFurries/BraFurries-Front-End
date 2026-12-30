import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, OnDestroy, computed, signal } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { Observable, Subject, distinctUntilChanged, catchError, map, of, switchMap, takeUntil, tap, throwError } from 'rxjs';
import {
  CreatorCommission, CreatorCommissionStatus, CreatorQueue, CreatorStudioService
} from '../../../app/core/services/creator-studio.service';
import { UserService } from '../../../app/core/services/user.service';
import { currentStep, nextAction, sorted } from './order-progress';

export type StudioGate = 'loading' | 'open' | 'restricted' | 'error';

/** The screen showed one step, but the order had already moved to another. */
export class StaleOrderError extends Error {}

/**
 * State shared by the studio pages: who is here, whether the studio is open to
 * them, and when an order changed. The API re-checks access and ownership.
 */
@Injectable()
export class StudioStore implements OnDestroy {
  readonly gate = signal<StudioGate>('loading');
  readonly userId = signal<number | null>(null);
  /** Pages load when this changes; null means there is nothing to show. */
  readonly source = computed(() =>
    this.gate() === 'open' && this.userId() !== null ? { user: this.userId()!, version: this.version() } : null);
  readonly busyId = signal<number | null>(null);
  readonly notice = signal('');
  readonly failure = signal('');
  readonly creating = signal(false);
  /** Client the new order starts with, when it is opened from that client's page. */
  readonly newOrderClient = signal('');

  /** The artist's separate queues; null until loaded. Empty for most artists. */
  readonly queues = signal<CreatorQueue[] | null>(null);

  private readonly version = signal(0);
  private readonly retry = new Subject<void>();
  private readonly destroyed = new Subject<void>();

  constructor(private readonly studio: CreatorStudioService, users: UserService) {
    this.retry.pipe(
      switchMap(() => this.studio.myAccess().pipe(
        map((access): StudioGate => access.allowed && access.tier === 'PRO' ? 'open' : 'restricted'),
        catchError(() => of<StudioGate>('error'))
      )), takeUntil(this.destroyed)
    ).subscribe((gate) => { if (this.userId() !== null) this.gate.set(gate); });
    users.user$.pipe(
      map((user) => user?.id ?? null), distinctUntilChanged(), takeUntil(this.destroyed)
    ).subscribe((id) => {
      this.userId.set(id);
      this.busyId.set(null);
      this.creating.set(false);
      this.clearMessages();
      this.queues.set(null);
      if (id === null) this.gate.set('restricted');
      else this.checkAccess();
    });
    toObservable(this.source).pipe(
      switchMap((source) => source ? this.studio.queues().pipe(catchError(() => of(null))) : of(null)), takeUntil(this.destroyed)
    ).subscribe((queues) => this.queues.set(queues));
  }

  ngOnDestroy(): void { this.destroyed.next(); }

  checkAccess(): void {
    this.gate.set('loading');
    this.retry.next();
  }

  /** Something changed on the server: every open page loads again. */
  refresh(): void { this.version.update((value) => value + 1); }

  startOrder(clientName = ''): void {
    this.newOrderClient.set(clientName);
    this.creating.set(true);
  }

  clearMessages(): void {
    this.notice.set('');
    this.failure.set('');
  }

  /** Does the order's next action (start, finish the current step, deliver…). */
  advance(order: CreatorCommission): void {
    const action = nextAction(order);
    if (action.kind === 'STATUS') { this.changeStatus(order, action.status); return; }
    this.run(order.id, `${order.currentStageName}: etapa pronta em ${order.title}.`, this.finishCurrentStep(order));
  }

  changeStatus(order: CreatorCommission, status: CreatorCommissionStatus): void {
    if (order.status === status) return;
    const done = status === 'COMPLETED' ? `${order.title} entregue. Bom trabalho!` : `${order.title} atualizado.`;
    this.run(order.id, done, this.studio.changeStatus(order.id, status));
  }

  goToStep(order: CreatorCommission, stepId: number): void {
    this.run(order.id, `${order.title} mudou de etapa.`, this.studio.moveCommissionToStep(order.id, stepId));
  }

  /** Null for the main queue, where most orders are. */
  queueName(order: CreatorCommission): string | null {
    return this.queues()?.find((queue) => queue.id === order.queueId)?.name ?? null;
  }

  /** Answers with the new queue. */
  createQueue(name: string): Observable<CreatorQueue> {
    const user = this.userId();
    return this.studio.addQueue(name).pipe(
      tap((queues) => { if (this.userId() === user) this.queues.set(queues); }),
      map((queues) => queues.reduce((newest, queue) => queue.id > newest.id ? queue : newest))
    );
  }

  moveToQueue(order: CreatorCommission, queueId: number | null): void {
    const name = this.queues()?.find((queue) => queue.id === queueId)?.name ?? 'fila Principal';
    this.run(order.id, `${order.title} foi para ${queueId === null ? 'a ' : ''}${name}.`, this.studio.moveToQueue(order.id, queueId));
  }

  /** Unlinks a client's account. */
  settleAccount(account: { id: number }, change: Observable<unknown>, done: string): void {
    // Negative: never the number of an order on screen.
    this.run(-account.id, done, change, accountFailure);
  }

  private finishCurrentStep(order: CreatorCommission): Observable<unknown> {
    return this.studio.commissionSteps(order.id).pipe(switchMap((steps) => {
      const current = currentStep(steps);
      if (!current || current.name !== order.currentStageName) return throwError(() => new StaleOrderError());
      const next = sorted(steps).find((step) => step.position > current.position && step.status !== 'DONE');
      return next
        ? this.studio.moveCommissionToStep(order.id, next.id)
        : this.studio.updateCommissionStep(order.id, current.id, {
            name: current.name, stageDefinitionId: current.stageDefinitionId, status: 'DONE', notes: current.notes
          });
    }));
  }

  /** One change at a time, and never a message for an account that already left. */
  private run(orderId: number, done: string, change: Observable<unknown>, explain = failureMessage): void {
    if (this.busyId() !== null || this.gate() !== 'open') return;
    const user = this.userId();
    this.busyId.set(orderId);
    this.clearMessages();
    change.pipe(takeUntil(this.destroyed)).subscribe({
      next: () => {
        if (this.userId() !== user) return;
        this.busyId.set(null);
        this.notice.set(done);
        this.refresh();
      },
      error: (error: unknown) => {
        if (this.userId() !== user) return;
        this.busyId.set(null);
        this.failure.set(explain(error));
        // What is on screen may be old: show what the server really has.
        this.refresh();
      }
    });
  }
}

function failureMessage(error: unknown): string {
  if (error instanceof StaleOrderError) return 'Este pedido já tinha mudado de etapa. Atualizamos a tela para você conferir.';
  if (error instanceof HttpErrorResponse) {
    if (error.status === 403) return 'Seu acesso ao estúdio mudou. Recarregue a página.';
    if (error.status === 404) return 'Este pedido não existe mais.';
  }
  return 'Não deu para salvar a mudança. Tente de novo.';
}

export function queueFailure(error: unknown): string {
  if (error instanceof HttpErrorResponse && error.status === 409 && error.error?.message) return `${error.error.message}.`;
  return 'Não deu para salvar a fila. Tente de novo.';
}

function accountFailure(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 404) return 'Esse vínculo não existe mais. Atualizamos a tela.';
  }
  return 'Não deu para salvar a mudança. Tente de novo.';
}
