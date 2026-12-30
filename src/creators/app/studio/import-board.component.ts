import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreatorCommissionStatus, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { STATUS_LABELS, civilDate } from './order-progress';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';
import { BoardCard, BoardList, Destination, NotABoardError, readTrelloBoard } from './trello-board';

const MAX_ORDERS = 500;
const MAX_FILE = 60_000_000;

/** Brings a Trello board: pick the file, check where each list goes, confirm. */
@Component({
  selector: 'studio-import-board',
  standalone: true,
  imports: [FormsModule, RouterLink, StudioHeaderComponent],
  template: `
    <studio-header title="Trazer do Trello"></studio-header>
    <div class="max-w-4xl">
      @if (result(); as done) {
        <section role="status" class="rounded-2xl bg-white p-6 sm:p-7">
          <h2 class="font-amaranth text-xl font-bold">{{ done.created === 0 ? 'Esses pedidos já estavam aqui' : done.created === 1 ? '1 pedido chegou' : done.created + ' pedidos chegaram' }}</h2>
          @if (done.created && done.skipped) { <p class="mt-1">{{ done.skipped === 1 ? '1 já estava aqui e não foi repetido.' : done.skipped + ' já estavam aqui e não foram repetidos.' }}</p> }
          <a routerLink="/estudio/pedidos" class="mt-4 inline-flex min-h-11 items-center rounded-xl bg-braPurple px-5 font-bold text-white no-underline lg:min-h-10">Ver pedidos</a>
        </section>
      } @else if (lists()) {
        <div class="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <p class="text-lg">Confira para onde vai cada lista{{ boardName() ? ' de ' + boardName() : '' }}. Nada muda no Trello.</p>
          <button type="button" (click)="restart()" [disabled]="busy()" class="min-h-11 font-bold text-braPurple lg:min-h-9">Escolher outro arquivo</button>
        </div>
        <ul class="flex flex-col gap-3">
          @for (list of lists(); track $index; let index = $index) {
            <li class="rounded-2xl bg-white p-5 lg:p-4" [class.opacity-70]="list.destination === 'SKIP'">
              <div class="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
                <div class="min-w-0 flex-1 basis-52"><h2 class="break-words font-amaranth text-xl font-bold leading-tight">{{ list.name }}</h2>
                  <p class="text-gray-600">{{ list.cards.length === 1 ? '1 cartão' : list.cards.length + ' cartões' }}</p></div>
                <label class="flex min-w-0 flex-1 basis-40 flex-col gap-1 font-semibold sm:max-w-52">Vai para
                  <select [ngModel]="list.destination" (ngModelChange)="change(index, { destination: $event })" class="h-11 min-w-0 rounded-xl border border-gray-400 bg-white px-3 font-normal lg:h-10">
                    @for (option of destinations; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
                  </select></label>
                @if (list.destination !== 'SKIP') {
                  <label class="flex min-w-0 flex-1 basis-40 flex-col gap-1 font-semibold sm:max-w-52">Fila
                    <input [ngModel]="list.queue" (ngModelChange)="change(index, { queue: $event })" maxlength="60" autocomplete="off" placeholder="Principal" list="filas" class="h-11 min-w-0 rounded-xl border border-gray-400 px-3 font-normal lg:h-10"></label>
                }
              </div>
              @if (list.destination !== 'SKIP') {
                <details class="mt-3 rounded-xl bg-[#f6f4f9] px-4">
                  <summary class="cursor-pointer py-3 font-semibold text-braPurple">Conferir pedidos e clientes</summary>
                  <ul class="pb-3">
                    @for (card of list.cards; track $index) {
                      <li class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#e0d8e6] py-2.5">
                        <label class="flex min-w-0 flex-1 basis-56 cursor-pointer items-start gap-3"><input type="checkbox" class="mt-0.5 h-5 w-5 shrink-0 accent-braPurple" [ngModel]="card.chosen" (ngModelChange)="edit(card, { chosen: $event })">
                          <span class="min-w-0"><strong class="block break-words font-semibold">{{ card.title }}</strong><span class="text-sm text-gray-600">{{ about(card) }}</span></span></label>
                        <label class="flex min-w-0 flex-1 basis-48 items-center gap-2 text-sm">Cliente
                          <input [ngModel]="card.clientName" (ngModelChange)="edit(card, { clientName: $event })" [disabled]="!card.chosen" maxlength="120" class="h-11 min-w-0 flex-1 rounded-lg border border-gray-400 bg-white px-2.5 text-base disabled:opacity-60 lg:h-9"></label>
                      </li>
                    }
                  </ul>
                </details>
              }
            </li>
          }
        </ul>
        <datalist id="filas">@for (queue of store.queues() ?? []; track queue.id) { <option [value]="queue.name"></option> }</datalist>
        <p class="mt-4 text-gray-700">Pedidos já entregues ficam no Trello. Imagens e comentários dos cartões também.</p>
        @if (failure()) { <p role="alert" class="mt-2 font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
        <button type="button" (click)="bring()" [disabled]="busy() || !total()" class="mt-4 min-h-12 rounded-2xl bg-braPurple px-6 text-lg font-bold text-white disabled:opacity-60 lg:min-h-11">
          {{ busy() ? 'Trazendo…' : total() === 1 ? 'Trazer 1 pedido' : 'Trazer ' + total() + ' pedidos' }}</button>
      } @else {
        <section class="rounded-2xl bg-white p-6 sm:p-7">
          <h2 class="font-amaranth text-xl font-bold">1. Baixe seu quadro</h2>
          <p class="mt-1">No Trello, abra o menu do quadro e vá em <strong>Imprimir, exportar e compartilhar</strong>, depois <strong>Exportar como JSON</strong>. Se abrir uma página cheia de texto, salve com Ctrl+S (ou Cmd+S no Mac).</p>
          <h2 class="mt-6 font-amaranth text-xl font-bold">2. Escolha o arquivo aqui</h2>
          <p class="mt-1">Você confere tudo antes de trazer.</p>
          <label class="mt-3 inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-braPurple px-5 font-bold text-white focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-braPurple lg:min-h-10">{{ reading() ? 'Lendo…' : 'Escolher arquivo' }}
            <input type="file" accept=".json,application/json,text/plain" (change)="read($any($event.target))" [disabled]="reading()" class="sr-only"></label>
          @if (failure()) { <p role="alert" class="mt-3 font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
        </section>
      }
    </div>
  `
})
export class ImportBoardComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly destroyRef = inject(DestroyRef);

  readonly destinations: { value: Destination; label: string }[] = [
    ...(['QUEUED', 'IN_PROGRESS', 'WAITING', 'PAUSED'] as const).map((value) => ({ value, label: STATUS_LABELS[value] })), { value: 'SKIP', label: 'Não trazer' }];
  readonly lists = signal<BoardList[] | null>(null);
  readonly boardName = signal('');
  readonly reading = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly result = signal<{ created: number; skipped: number } | null>(null);
  readonly total = computed(() => (this.lists() ?? []).filter((list) => list.destination !== 'SKIP')
    .reduce((total, list) => total + list.cards.filter((card) => card.chosen).length, 0));

  constructor() {
    // A board read by one account is never offered to another.
    effect(() => { this.store.userId(); untracked(() => { this.restart(); this.busy.set(false); }); });
  }

  restart(): void {
    this.lists.set(null);
    this.boardName.set('');
    this.failure.set('');
    this.result.set(null);
  }

  async read(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const user = this.store.userId();
    this.failure.set('');
    if (file.size > MAX_FILE) { this.failure.set('Esse arquivo é grande demais para ser um quadro do Trello.'); return; }
    this.reading.set(true);
    try {
      const board = readTrelloBoard(await file.text(), (this.store.queues() ?? []).map((queue) => queue.name));
      if (this.store.userId() !== user) return;
      if (!board.lists.length) { this.failure.set('Esse quadro não tem cartões abertos.'); return; }
      this.boardName.set(board.name);
      this.lists.set(board.lists);
    } catch (error) {
      this.failure.set(error instanceof NotABoardError ? 'Esse arquivo não é um quadro exportado do Trello. Confira se você escolheu "Exportar como JSON".' : 'Não conseguimos ler esse arquivo. Tente de novo.');
    } finally { this.reading.set(false); }
  }

  change(index: number, part: Partial<BoardList>): void {
    this.lists.update((lists) => lists?.map((list, position) => position === index ? { ...list, ...part } : list) ?? null);
  }

  edit(card: BoardCard, part: Partial<BoardCard>): void {
    this.lists.update((lists) => lists?.map((list) => list.cards.includes(card) ? { ...list, cards: list.cards.map((item) => item === card ? { ...item, ...part } : item) } : list) ?? null);
  }

  about(card: BoardCard): string {
    const steps = card.steps.length ? `, ${card.steps.filter((step) => step.done).length} de ${card.steps.length} etapas prontas` : '';
    return `Desde ${civilDate(card.requestedOn)}${card.dueOn ? `, entrega em ${civilDate(card.dueOn)}` : ''}${steps}`;
  }

  bring(): void {
    if (this.busy() || !this.total()) return;
    this.failure.set('');
    if (this.total() > MAX_ORDERS) { this.failure.set(`Traga até ${MAX_ORDERS} pedidos por vez: deixe alguma lista para depois.`); return; }
    const chosen = this.lists()!.filter((list) => list.destination !== 'SKIP').map((list) => ({ ...list, cards: list.cards.filter((card) => card.chosen) })).filter((list) => list.cards.length);
    const nameless = chosen.flatMap((list) => list.cards).find((card) => !card.clientName.trim());
    if (nameless) { this.failure.set(`Diga de quem é "${nameless.title}".`); return; }
    const user = this.store.userId();
    this.busy.set(true);
    this.studio.importOrders(chosen.map((list) => {
      const queue = list.queue.trim();
      return {
        queue: !queue || queue.toLowerCase() === 'principal' ? null : queue, status: list.destination as CreatorCommissionStatus,
        orders: list.cards.map(({ title, clientName, description, requestedOn, dueOn, steps }) => ({ title, clientName: clientName.trim(), description, requestedOn, dueOn, steps }))
      };
    })).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (result) => { if (this.store.userId() !== user) return; this.busy.set(false); this.result.set(result); this.store.refresh(); },
      error: (error: unknown) => {
        if (this.store.userId() !== user) return;
        this.busy.set(false);
        const message = error instanceof HttpErrorResponse && (error.status === 400 || error.status === 409) ? error.error?.message : null;
        this.failure.set(message ? `${message}. Nenhum pedido foi trazido.` : 'Não deu para trazer agora. Tente de novo; o que já chegou não será repetido.');
      }
    });
  }
}
