import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { CreatorOrdersService, FollowedOrders } from '../../core/services/creator-orders.service';
import { UserService } from '../../core/services/user.service';
import { OrderCodeFormComponent } from './order-code-form.component';
import { trackingDate, trackingSummary } from './order-tracking-texts';
import { TrackedOrderComponent } from './tracked-order.component';

/** Everything the person ordered, from every artist whose code they used. */
@Component({
  selector: 'app-my-orders',
  standalone: true,
  imports: [OrderCodeFormComponent, TrackedOrderComponent],
  template: `
    <section class="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 class="font-amaranth text-4xl font-bold text-gray-900">Minhas encomendas</h1>
      <p class="mt-2 text-gray-600">O andamento do que você encomendou com artistas que usam o Creators.</p>
      @if (failed()) {
        <div role="alert" class="mt-8 rounded-2xl border border-braMagenta/30 bg-braMagenta/10 p-6"><p>Não conseguimos carregar suas encomendas agora.</p>
          <button type="button" (click)="reload()" class="mt-4 min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white">Tentar de novo</button></div>
      } @else if (data()) {
        @let all = data()!;
        @if (!all.artists.length) {
          <div class="mt-8 rounded-2xl bg-white p-7 shadow-sm"><p class="font-amaranth text-xl font-bold">Nenhuma encomenda por aqui</p>
            <p class="mt-2 max-w-prose text-gray-700">O artista manda um código junto com o link da encomenda. Use-o aqui e tudo o que você pedir a ele aparece nesta página.</p></div>
        } @else {
          @for (group of groups(); track group.title) {
            <h2 class="mb-3 mt-8 font-amaranth text-2xl font-bold">{{ group.title }}</h2>
            <ul class="grid gap-3">
              @for (item of group.items; track item.id) {
                <li><details class="group rounded-2xl bg-white shadow-sm">
                  <summary class="flex min-h-16 cursor-pointer list-none flex-wrap items-center gap-x-6 gap-y-1 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
                    <span class="min-w-0 flex-[2] basis-48"><strong class="block break-words font-amaranth text-lg">{{ item.order.title }}</strong><span class="text-gray-600">{{ item.order.artistName }}</span></span>
                    <span class="flex-1 basis-32"><span class="block font-semibold text-[#6b2574]">{{ summary(item.order, 'pt') }}</span>
                      @if (item.order.deliveredAtUtc) { <span class="text-gray-600">{{ date(item.order.deliveredAtUtc, 'pt') }}</span> }
                      @else if (item.order.dueOn) { <span class="text-gray-600">Previsão: {{ date(item.order.dueOn, 'pt') }}</span> }</span>
                    <svg class="shrink-0 transition-transform group-open:rotate-180" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"></path></svg>
                  </summary>
                  <div class="border-t border-gray-100 p-5"><app-tracked-order [order]="item.order"></app-tracked-order></div>
                </details></li>
              }
            </ul>
          } @empty { <p class="mt-8 rounded-2xl bg-white p-6 shadow-sm">Nada para mostrar ainda.</p> }

          <h2 class="mb-3 mt-10 font-amaranth text-2xl font-bold">Artistas que você acompanha</h2>
          @if (leaveFailed()) { <p role="alert" class="mb-3 font-semibold text-red-800">Não deu para salvar. Tente de novo.</p> }
          <ul class="divide-y divide-gray-100 rounded-2xl bg-white px-5 shadow-sm">
            @for (artist of all.artists; track artist.id) {
              <li class="flex min-h-14 flex-wrap items-center justify-between gap-x-5 gap-y-1 py-2.5">
                <span><strong class="break-words">{{ artist.artistName }}</strong></span>
                @if (leaving() === artist.id) {
                  <span class="flex flex-wrap items-center gap-2">As encomendas saem daqui. Para voltar, será preciso outro código.
                    <button type="button" (click)="leave(artist.id)" [disabled]="busy()" class="min-h-11 rounded-xl bg-[#8f1d1d] px-4 font-bold text-white disabled:opacity-60">Confirmar</button>
                    <button type="button" (click)="leaving.set(null)" class="min-h-11 px-2 font-bold text-gray-700">Voltar</button></span>
                } @else { <button type="button" (click)="leaving.set(artist.id)" [attr.aria-label]="'Deixar de acompanhar ' + artist.artistName" class="min-h-11 font-semibold text-braPurple">Deixar de acompanhar</button> }
              </li>
            }
          </ul>
        }
        <section class="mt-6 rounded-2xl bg-white p-5 shadow-sm"><h2 class="mb-3 font-amaranth text-xl font-bold">Tenho um código</h2>
          <app-order-code-form [userId]="user()" (linked)="added($event)"></app-order-code-form>
          <p role="status" class="font-semibold text-[#1c5130]" [class.mt-2]="welcome()">{{ welcome() }}</p></section>
      } @else { <p role="status" class="mt-10 text-gray-600">Carregando suas encomendas…</p> }
    </section>
  `
})
export class MyOrdersComponent {
  private readonly orders = inject(CreatorOrdersService);
  readonly data = signal<FollowedOrders | null>(null);
  readonly failed = signal(false);
  readonly leaving = signal<number | null>(null);
  readonly busy = signal(false);
  readonly leaveFailed = signal(false);
  readonly welcome = signal('');
  readonly summary = trackingSummary;
  readonly date = trackingDate;
  readonly groups = computed(() => {
    const items = this.data()?.orders ?? [];
    return [
      { title: 'Em andamento', items: items.filter((item) => item.order.status !== 'COMPLETED') },
      { title: 'Entregues', items: items.filter((item) => item.order.status === 'COMPLETED') }
    ].filter((group) => group.items.length);
  });

  private readonly version = signal(0);
  readonly user = toSignal(inject(UserService).user$.pipe(map((user) => user?.id ?? null), distinctUntilChanged()), { initialValue: null });

  constructor() {
    let shown: number | null = null;
    toObservable(computed(() => ({ user: this.user(), version: this.version() }))).pipe(
      switchMap(({ user }) => {
        this.failed.set(false);
        if (user !== shown) { shown = user; this.data.set(null); this.welcome.set(''); this.leaving.set(null); this.busy.set(false); }
        return user === null ? of(null) : this.orders.followed().pipe(catchError(() => { this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed()
    ).subscribe((data) => this.data.set(data));
  }

  added(artistName: string): void {
    this.welcome.set(`Agora você acompanha suas encomendas com ${artistName}.`);
    this.reload();
  }

  reload(): void { this.version.update((value) => value + 1); }

  leave(id: number): void {
    if (this.busy()) return;
    const user = this.user();
    this.busy.set(true);
    this.leaveFailed.set(false);
    this.orders.leave(id).subscribe({
      next: () => { if (this.user() !== user) return; this.busy.set(false); this.leaving.set(null); this.reload(); },
      // Gone already (the artist unlinked, or another tab): show what is true now.
      error: (error: { status?: number }) => { if (this.user() !== user) return; this.busy.set(false); this.leaving.set(null); if (error.status === 404) this.reload(); else this.leaveFailed.set(true); }
    });
  }
}
