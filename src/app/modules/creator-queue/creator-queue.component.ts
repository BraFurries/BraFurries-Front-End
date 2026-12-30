import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { CreatorPublicQueueService, PublicOrder, PublicQueue } from '../../core/services/creator-public-queue.service';
import { SeoService } from '../../core/services/seo-service.service';
import { TrackingLanguage, preferredLanguage, rememberLanguage } from '../order-tracking/order-tracking-texts';

const FIRST = 10;

const PT = {
  title: (artist: string) => `Fila de ${artist}`, search: 'Procurar um pedido', placeholder: 'Nome do pedido',
  working: 'Em produção', waiting: 'Na fila', paused: 'Em pausa', finished: 'Finalizados há pouco', main: 'Fila principal',
  anonymous: 'Anônimo', steps: (done: number, total: number) => `${done} de ${total}`, more: (count: number) => `Ver os outros ${count}`,
  noWorking: 'Nenhum pedido em produção agora.', noWaiting: 'A fila está vazia.', noMatch: 'Nenhum pedido com esse nome.',
  loading: 'Abrindo a fila…', retry: 'Tentar de novo', failed: 'Não conseguimos abrir a fila agora',
  unavailable: 'Esta fila não está disponível', unavailableHint: 'O artista pode ter fechado a página ou mudado o endereço.',
  other: 'English', language: 'Ver em inglês'
};
const EN: typeof PT = {
  title: (artist) => `${artist}'s queue`, search: 'Find an order', placeholder: 'Order name',
  working: 'In progress', waiting: 'In the queue', paused: 'On hold', finished: 'Recently finished', main: 'Main queue',
  anonymous: 'Anonymous', steps: (done, total) => `${done} of ${total}`, more: (count) => `See the other ${count}`,
  noWorking: 'No orders in progress right now.', noWaiting: 'The queue is empty.', noMatch: 'No order with that name.',
  loading: 'Opening the queue…', retry: 'Try again', failed: 'We could not open the queue right now',
  unavailable: 'This queue is not available', unavailableHint: 'The artist may have closed the page or changed its address.',
  other: 'Português', language: 'View in Portuguese'
};

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** The page an artist pins in their server or profile. The API decides what each order shows. */
@Component({
  selector: 'app-creator-queue',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="min-h-screen bg-[#f6f4f9] font-archivo text-braDark" [attr.lang]="language() === 'pt' ? 'pt-BR' : 'en'">
      <header class="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <a routerLink="/" class="font-amaranth text-xl font-bold text-braDark no-underline">BraFurries</a>
        <button type="button" (click)="switchLanguage()" [attr.aria-label]="t().language" class="min-h-11 px-2 font-semibold text-braPurple">{{ t().other }}</button>
      </header>
      <main class="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
        @if (queue(); as page) {
          <h1 class="break-words font-amaranth text-3xl font-bold leading-tight sm:text-4xl">{{ t().title(page.artistName) }}</h1>
          @if (page.message) { <p class="mt-2 max-w-2xl whitespace-pre-line break-words text-lg">{{ page.message }}</p> }
          <label class="mt-6 flex max-w-sm flex-col gap-1.5 font-semibold">{{ t().search }}
            <input type="search" [value]="search()" (input)="search.set($any($event.target).value)" [placeholder]="t().placeholder" autocomplete="off"
              class="h-11 rounded-xl border border-gray-400 bg-white px-3.5 font-normal"></label>
          @if (searching() && !matches()) { <p role="status" class="mt-6 rounded-2xl bg-white p-6 text-lg">{{ t().noMatch }}</p> }
          @else {
            <div class="mt-6 grid items-start gap-5 md:grid-cols-2 lg:grid-cols-3">
              @if (!searching() || working().length) {
                <section class="rounded-2xl bg-white p-5">
                  <h2 class="font-amaranth text-xl font-bold">{{ t().working }}</h2>
                  <ul>
                    @for (order of working(); track $index) {
                      <li class="border-t border-[#ebe5ef] py-3 first:mt-3 last:pb-0">
                        <strong class="block break-words">{{ name(order) }}</strong>
                        <span class="flex flex-wrap justify-between gap-x-3"><span class="break-words font-medium text-[#6b2574]">{{ order.step }}</span>
                          @if (order.stepsTotal) { <span class="text-gray-600">{{ t().steps(order.stepsDone ?? 0, order.stepsTotal) }}</span> }</span>
                        @if (order.queue) { <span class="block break-words text-sm text-gray-600">{{ order.queue }}</span> }
                      </li>
                    } @empty { <li class="mt-2 text-gray-600">{{ t().noWorking }}</li> }
                  </ul>
                </section>
              }
              @if (!searching() || waiting().length) {
                <section class="rounded-2xl bg-white p-5">
                  <h2 class="font-amaranth text-xl font-bold">{{ t().waiting }} @if (waitingTotal()) { <span class="text-gray-600">{{ waitingTotal() }}</span> }</h2>
                  @for (group of waiting(); track group.name) {
                    @if (group.name || page.waiting.length > 1) { <h3 class="mt-4 flex justify-between gap-3 break-words text-base font-bold text-[#6b2574]"><span class="min-w-0">{{ group.name ?? t().main }}</span><span class="font-normal text-gray-600">{{ group.total }}</span></h3> }
                    <ol class="mt-3">
                      @for (item of group.shown; track item.place) {
                        <li class="flex gap-3.5 border-t border-[#ebe5ef] py-2.5"><span class="w-7 shrink-0 text-right text-gray-600">{{ item.place }}</span><strong class="min-w-0 break-words">{{ name(item.order) }}</strong></li>
                      }
                    </ol>
                    @if (group.hidden) { <button type="button" (click)="expand(group.name)" class="min-h-11 font-bold text-braPurple">{{ t().more(group.hidden) }}</button> }
                  } @empty { <p class="mt-2 text-gray-600">{{ t().noWaiting }}</p> }
                </section>
              }
              @if (paused().length || finished().length) {
                <div class="flex flex-col gap-5">
                  @if (finished().length) {
                    <section class="rounded-2xl bg-white p-5">
                      <h2 class="font-amaranth text-xl font-bold">{{ t().finished }}</h2>
                      <ul>
                        @for (order of finished(); track $index) {
                          <li class="border-t border-[#ebe5ef] py-3 first:mt-3 last:pb-0"><strong class="block break-words">{{ name(order) }}</strong><span class="text-gray-600">{{ day(order.finishedOn) }}</span></li>
                        }
                      </ul>
                    </section>
                  }
                  @if (paused().length) {
                    <section class="rounded-2xl bg-white p-5">
                      <h2 class="font-amaranth text-xl font-bold">{{ t().paused }}</h2>
                      <ul>
                        @for (order of paused(); track $index) { <li class="break-words border-t border-[#ebe5ef] py-3 font-bold first:mt-3 last:pb-0">{{ name(order) }}</li> }
                      </ul>
                    </section>
                  }
                </div>
              }
            </div>
          }
        } @else if (problem() === 'unavailable') {
          <section role="alert" class="rounded-2xl bg-white p-6 sm:p-8"><h1 class="font-amaranth text-2xl font-bold">{{ t().unavailable }}</h1><p class="mt-2">{{ t().unavailableHint }}</p></section>
        } @else if (problem() === 'failed') {
          <section role="alert" class="rounded-2xl bg-white p-6 sm:p-8"><h1 class="font-amaranth text-2xl font-bold">{{ t().failed }}</h1>
            <button type="button" (click)="attempt.set(attempt() + 1)" class="mt-4 min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white">{{ t().retry }}</button></section>
        } @else { <p role="status" class="py-20 text-center text-lg text-gray-600">{{ t().loading }}</p> }
      </main>
    </div>
  `
})
export class CreatorQueueComponent {
  private readonly queues = inject(CreatorPublicQueueService);
  private readonly document = inject(DOCUMENT);
  private readonly seo = inject(SeoService);
  private readonly handle = toSignal(inject(ActivatedRoute).paramMap.pipe(map((params) => (params.get('endereco') ?? '').toLowerCase())), { initialValue: '' });

  readonly queue = signal<PublicQueue | null>(null);
  readonly problem = signal<'unavailable' | 'failed' | null>(null);
  readonly attempt = signal(0);
  readonly search = signal('');
  readonly searching = computed(() => !!plain(this.search()));
  readonly language = signal<TrackingLanguage>(preferredLanguage(this.document));
  readonly t = computed(() => this.language() === 'pt' ? PT : EN);
  private readonly expanded = signal<(string | null)[]>([]);

  readonly working = computed(() => this.found(this.queue()?.working));
  readonly paused = computed(() => this.found(this.queue()?.paused));
  readonly finished = computed(() => this.found(this.queue()?.finished));
  readonly waitingTotal = computed(() => (this.queue()?.waiting ?? []).reduce((total, group) => total + group.orders.length, 0));
  /** The place is the one in the whole queue, also while searching. */
  readonly waiting = computed(() => (this.queue()?.waiting ?? []).map((group) => {
    const items = group.orders.map((order, index) => ({ order, place: index + 1 })).filter((item) => this.matchesSearch(item.order));
    const shown = this.searching() || this.expanded().includes(group.name) ? items : items.slice(0, FIRST);
    return { name: group.name, total: group.orders.length, shown, hidden: items.length - shown.length };
  }).filter((group) => group.shown.length));
  readonly matches = computed(() => this.working().length + this.paused().length + this.finished().length + this.waiting().length > 0);

  constructor() {
    toObservable(computed(() => ({ handle: this.handle(), attempt: this.attempt() }))).pipe(
      switchMap(({ handle }) => {
        this.queue.set(null);
        this.problem.set(null);
        return this.queues.open(handle).pipe(catchError((error: unknown) => {
          this.problem.set(error instanceof HttpErrorResponse && error.status === 404 ? 'unavailable' : 'failed');
          return of(null);
        }));
      }), takeUntilDestroyed()
    ).subscribe((queue) => {
      this.queue.set(queue);
      this.seo.updateMetaTags(queue ? `Fila de ${queue.artistName} - BraFurries` : 'Fila de encomendas - BraFurries',
        'Acompanhe a fila de encomendas do artista.', { indexable: false });
    });
  }

  name(order: PublicOrder): string {
    return order.title ?? (order.kind ? `${this.t().anonymous} (${order.kind})` : this.t().anonymous);
  }

  day(date: string | null): string {
    return date ? new Intl.DateTimeFormat(this.language() === 'pt' ? 'pt-BR' : 'en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' })
      .format(new Date(`${date}T00:00:00Z`)) : '';
  }

  expand(name: string | null): void { this.expanded.update((names) => [...names, name]); }

  switchLanguage(): void {
    this.language.update((current) => current === 'pt' ? 'en' : 'pt');
    rememberLanguage(this.language());
  }

  private found(orders: PublicOrder[] | undefined): PublicOrder[] { return (orders ?? []).filter((order) => this.matchesSearch(order)); }
  private matchesSearch(order: PublicOrder): boolean { return !this.searching() || plain(this.name(order)).includes(plain(this.search())); }
}
