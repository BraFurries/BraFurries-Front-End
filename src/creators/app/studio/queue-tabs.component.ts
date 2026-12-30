import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import { CreatorCommission, CreatorQueue, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { StudioStore, queueFailure } from './studio-store.service';

interface Tab { id: number | null; name: string; total: number | null; }

/** Everything about queues in one place: choose, create, rename, move and delete. Without extra queues it is a single link. */
@Component({
  selector: 'studio-queue-tabs',
  standalone: true,
  imports: [CdkDropList],
  // The tabs stay in sight, so an order far down the page can still be dragged to them.
  host: { class: 'contents' },
  template: `
    @if (store.queues(); as queues) {
      @if (queues.length) {
        <div class="sticky top-0 z-20 flex items-end gap-1 overflow-x-auto bg-[#f6f4f9] pt-1 border-b-2 border-[#ddd3e4]" role="group" aria-label="Filas">
          @for (tab of tabs(); track tab.id) {
            <button type="button" cdkDropList cdkDropListSortingDisabled [cdkDropListData]="tab.id" [cdkDropListDisabled]="tab.id === null" [cdkDropListEnterPredicate]="fromAnotherQueue"
              (cdkDropListDropped)="dropped($event)" (click)="pick(tab.id)" [disabled]="disabled()" [attr.aria-pressed]="selected() === tab.id" [attr.data-queue]="tab.id"
              class="-mb-0.5 flex min-h-11 shrink-0 items-center gap-2 rounded-t-xl border-b-[3px] px-4 font-semibold disabled:opacity-60 [&.cdk-drop-list-dragging]:bg-[#dff3e4] [&.cdk-drop-list-receiving]:bg-[#f3e2f6] [&_.cdk-drag-placeholder]:hidden"
              [class]="selected() === tab.id ? 'border-braPurple text-braPurple' : 'border-transparent hover:bg-[#e6dfec]'">
              <span class="max-w-48 truncate">{{ tab.name }}</span>@if (counted() && tab.total !== null) { <span class="font-normal text-gray-600">{{ tab.total }}</span> }</button>
          }
          <button type="button" (click)="toggle('new')" [attr.aria-expanded]="panel() === 'new'" class="min-h-11 shrink-0 px-3 font-semibold text-braPurple">+ Nova fila</button>
          @if (current()) { <button type="button" (click)="toggle('edit')" [attr.aria-expanded]="panel() === 'edit'" class="ml-auto min-h-11 shrink-0 px-3 font-semibold text-braPurple">Editar fila</button> }
        </div>
      } @else if (panel() !== 'new') {
        <button type="button" (click)="toggle('new')" class="min-h-11 font-semibold text-braPurple lg:min-h-9">+ Separar pedidos em filas</button>
      }

      @if (panel() === 'new') {
        <form (submit)="add($event, name.value)" class="mt-3 flex max-w-xl flex-wrap items-end gap-2 rounded-2xl bg-white p-4">
          @if (!queues.length) { <p class="basis-full text-gray-700">Separe, por exemplo, Patreon ou fanarts. Os pedidos de agora continuam na fila Principal.</p> }
          <label class="flex min-w-0 flex-1 basis-48 flex-col gap-1.5 font-semibold">Nome da nova fila
            <input #name autofocus maxlength="60" autocomplete="off" class="h-11 min-w-0 rounded-xl border border-gray-400 px-3.5 font-normal lg:h-10"></label>
          <button type="submit" [disabled]="busy()" class="min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white disabled:opacity-60 lg:min-h-10">Criar fila</button>
          <button type="button" (click)="panel.set(null)" class="min-h-11 px-2 font-bold lg:min-h-10">Cancelar</button>
          @if (failure()) { <p role="alert" class="basis-full font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
        </form>
      }
      @if (panel() === 'edit' && current(); as queue) {
        @let index = queues.indexOf(queue);
        <form (submit)="rename($event, queue, name.value)" class="mt-3 flex max-w-xl flex-wrap items-end gap-2 rounded-2xl bg-white p-4">
          @if (removing()) {
            <p class="basis-full">{{ queue.openOrders ? 'Excluir ' + queue.name + '? Os pedidos voltam para a fila Principal.' : 'Excluir ' + queue.name + '?' }}</p>
            <button type="button" (click)="remove(queue)" [disabled]="busy()" class="min-h-11 rounded-xl bg-[#8f1d1d] px-4 font-bold text-white disabled:opacity-60 lg:min-h-10">Excluir fila</button>
            <button type="button" (click)="removing.set(false)" class="min-h-11 px-2 font-bold lg:min-h-10">Manter</button>
          }
          <label class="flex min-w-0 flex-1 basis-48 flex-col gap-1.5 font-semibold" [class.hidden]="removing()">Nome da fila
            <input #name [value]="queue.name" maxlength="60" autocomplete="off" class="h-11 min-w-0 rounded-xl border border-gray-400 px-3.5 font-normal lg:h-10"></label>
          @if (!removing()) {
            <button type="submit" [disabled]="busy()" class="min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white disabled:opacity-60 lg:min-h-10">Salvar</button>
            <button type="button" (click)="panel.set(null)" class="min-h-11 px-2 font-bold lg:min-h-10">Fechar</button>
            <p class="flex basis-full flex-wrap gap-x-5 font-semibold text-braPurple">
              @if (index > 0) { <button type="button" (click)="move(queues, index, -1)" [disabled]="busy()" class="min-h-11 lg:min-h-9">Mover para a esquerda</button> }
              @if (index < queues.length - 1) { <button type="button" (click)="move(queues, index, 1)" [disabled]="busy()" class="min-h-11 lg:min-h-9">Mover para a direita</button> }
              <button type="button" (click)="removing.set(true)" class="min-h-11 text-[#8f1d1d] lg:min-h-9">Excluir</button>
            </p>
          }
          @if (failure()) { <p role="alert" class="basis-full font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
        </form>
      }
      @if (current()?.openOrders === 0 && counted() && !panel()) {
        <p class="mt-3 flex flex-wrap items-center gap-x-3 rounded-2xl bg-white px-5 py-3"><span>Nenhum pedido em aberto aqui. Para trazer um, arraste até esta aba ou troque a fila dentro dele.</span>
          <button type="button" (click)="store.startOrder()" class="min-h-11 font-bold text-braPurple lg:min-h-9">Novo pedido nesta fila</button></p>
      }
    }
  `
})
export class QueueTabsComponent {
  /** null is every queue and 0 the main one. */
  readonly selected = input.required<number | null>();
  readonly counted = input(true);
  readonly disabled = input(false);
  readonly picked = output<number | null>();
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly destroyRef = inject(DestroyRef);

  readonly panel = signal<'new' | 'edit' | null>(null);
  readonly removing = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly current = computed(() => this.store.queues()?.find((queue) => queue.id === this.selected()) ?? null);
  /** Orders come and go together with the queues, so both are asked for again at the same time. */
  private readonly open = toSignal(toObservable(this.store.queues).pipe(
    switchMap((queues) => queues?.length ? this.studio.commissions(null, 1, 1).pipe(map((page) => page.total), catchError(() => of(null))) : of(null))
  ), { initialValue: null });
  readonly tabs = computed<Tab[]>(() => {
    const queues = this.store.queues() ?? [];
    const open = this.open();
    const main = open === null ? null : Math.max(0, open - queues.reduce((total, queue) => total + queue.openOrders, 0));
    return [{ id: null, name: 'Todas', total: open }, { id: 0, name: 'Principal', total: main },
      ...queues.map((queue) => ({ id: queue.id, name: queue.name, total: queue.openOrders }))];
  });
  readonly fromAnotherQueue = (drag: CdkDrag<CreatorCommission>, list: CdkDropList<number | null>) => list.data !== null && (drag.data.queueId ?? 0) !== list.data;

  constructor() {
    // An old link to a queue that is gone shows every order instead of an empty page.
    effect(() => {
      const queues = this.store.queues();
      const selected = this.selected();
      if (queues && selected !== null && (!queues.length || (selected !== 0 && !queues.some((queue) => queue.id === selected)))) untracked(() => this.picked.emit(null));
    });
  }

  pick(id: number | null): void { this.panel.set(null); this.picked.emit(id); }

  toggle(panel: 'new' | 'edit'): void {
    this.failure.set('');
    this.removing.set(false);
    this.panel.update((open) => open === panel ? null : panel);
  }

  dropped(event: CdkDragDrop<number | null, unknown, CreatorCommission>): void {
    this.store.moveToQueue(event.item.data, event.container.data || null);
  }

  add(event: Event, name: string): void {
    event.preventDefault();
    if (name.trim()) this.save(this.store.createQueue(name.trim()), (queue) => this.pick(queue.id));
  }

  rename(event: Event, queue: CreatorQueue, name: string): void {
    event.preventDefault();
    if (name.trim() && !this.removing()) this.change(this.studio.renameQueue(queue.id, name.trim()), () => this.panel.set(null));
  }

  move(queues: CreatorQueue[], index: number, by: number): void {
    const ids = queues.map((queue) => queue.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    this.change(this.studio.reorderQueues(ids));
  }

  remove(queue: CreatorQueue): void {
    this.change(this.studio.removeQueue(queue.id), () => { this.pick(null); this.store.refresh(); });
  }

  private change(request: Observable<CreatorQueue[]>, done?: () => void): void {
    this.save(request, (queues) => { this.store.queues.set(queues); done?.(); });
  }

  private save<T>(request: Observable<T>, done: (result: T) => void): void {
    if (this.busy()) return;
    const user = this.store.userId();
    this.busy.set(true);
    this.failure.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { this.busy.set(false); if (this.store.userId() === user) done(result); },
      error: (error: unknown) => { this.busy.set(false); if (this.store.userId() === user) this.failure.set(queueFailure(error)); }
    });
  }
}
