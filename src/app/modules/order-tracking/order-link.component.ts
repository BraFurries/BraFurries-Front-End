import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { CreatorOrdersService, FollowState, ORDER_LINK_PATH, TrackedOrder, isOrderToken } from '../../core/services/creator-orders.service';
import { SeoService } from '../../core/services/seo-service.service';
import { UserService } from '../../core/services/user.service';
import { TRACKING_TEXTS, TrackingLanguage } from './order-tracking-texts';
import { TrackedOrderComponent } from './tracked-order.component';

const RESUME_KEY = 'brf.order-to-follow';
const LANGUAGE_KEY = 'brf.order-language';

/** Public page behind an artist's private link. The secret stays in the fragment, so it can be saved and reopened. */
@Component({
  selector: 'app-order-link',
  standalone: true,
  imports: [RouterLink, TrackedOrderComponent],
  template: `
    <div class="min-h-screen bg-[#f6f4f9] font-archivo text-braDark" [attr.lang]="language() === 'pt' ? 'pt-BR' : 'en'">
      <header class="mx-auto flex max-w-xl items-center justify-between px-4 py-4">
        <a routerLink="/" class="font-amaranth text-xl font-bold text-braDark no-underline">BraFurries</a>
        <button type="button" (click)="switchLanguage()" [attr.aria-label]="t().language" class="min-h-11 px-2 font-semibold text-braPurple">{{ t().other }}</button>
      </header>
      <main class="mx-auto max-w-xl px-4 pb-16">
        @if (order(); as view) {
          <article class="rounded-2xl bg-white p-6 sm:p-8">
            <h1 class="break-words font-amaranth text-3xl font-bold leading-tight">{{ view.title }}</h1>
            <p class="mb-5 mt-1 text-lg text-gray-600">{{ t().by }} {{ view.artistName }}</p>
            <app-tracked-order [order]="view" [language]="language()"></app-tracked-order>
          </article>
          @switch (follow()) {
            @case ('OWN_ORDER') { <p class="mt-4 rounded-2xl bg-white p-5">{{ t().own }}</p> }
            @case ('PENDING') { <p role="status" class="mt-4 rounded-2xl bg-white p-5">{{ t().pending(view.artistName) }}</p> }
            @case ('LINKED') { <p class="mt-4 rounded-2xl bg-white p-5">{{ t().linked(view.artistName) }} <a routerLink="/painel/minhas-encomendas" class="font-bold text-braPurple">{{ t().all }}</a></p> }
            @case ('NONE') {
              <section class="mt-4 rounded-2xl bg-white p-6 sm:px-8">
                <h2 class="font-amaranth text-xl font-bold">{{ t().followTitle(view.artistName) }}</h2>
                <p class="mt-1 text-gray-700">{{ t().followHint(view.artistName) }}</p>
                @if (followFailed()) { <p role="alert" class="mt-3 font-semibold text-[#8f1d1d]">{{ t().followFailed }}</p> }
                <button type="button" (click)="ask()" [disabled]="sending()" class="mt-4 min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white disabled:opacity-60">
                  {{ sending() ? t().sending : userId() === null ? t().signIn : t().follow }}</button>
              </section>
            }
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
export class OrderLinkComponent {
  private readonly orders = inject(CreatorOrdersService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);

  readonly order = signal<TrackedOrder | null>(null);
  readonly problem = signal<'unavailable' | 'failed' | null>(null);
  readonly follow = signal<FollowState | null>(null);
  readonly sending = signal(false);
  readonly followFailed = signal(false);
  readonly attempt = signal(0);
  readonly language = signal<TrackingLanguage>(this.preferredLanguage());
  readonly t = computed(() => TRACKING_TEXTS[this.language()]);
  readonly userId = toSignal(inject(UserService).user$.pipe(map((user) => user?.id ?? null), distinctUntilChanged()), { initialValue: null });

  private readonly route = inject(ActivatedRoute);
  private readonly token = toSignal(this.route.fragment.pipe(map((value) => isOrderToken(value) ? value : null)), { initialValue: null });
  /** They chose to follow, then had to sign in: carry on without asking again. */
  private resuming = false;

  constructor() {
    inject(SeoService).updateMetaTags('Acompanhar encomenda - BraFurries', 'Acompanhe o andamento da sua encomenda.', { indexable: false });
    const saved = takeSaved();
    if (!isOrderToken(this.route.snapshot.fragment) && saved) {
      this.resuming = true;
      void this.router.navigate([], { relativeTo: this.route, fragment: saved, replaceUrl: true });
    }

    toObservable(computed(() => ({ token: this.token(), attempt: this.attempt() }))).pipe(
      switchMap(({ token }) => {
        this.order.set(null);
        this.problem.set(null);
        if (!token) { if (!this.resuming) this.problem.set('unavailable'); return of(null); }
        return this.orders.view(token).pipe(catchError((error: unknown) => {
          this.problem.set(error instanceof HttpErrorResponse && error.status === 404 ? 'unavailable' : 'failed');
          return of(null);
        }));
      }), takeUntilDestroyed()
    ).subscribe((order) => this.order.set(order));

    // Never shows one account what was true for another.
    toObservable(computed(() => ({ token: this.token(), user: this.userId() }))).pipe(
      switchMap(({ token, user }) => {
        this.follow.set(null);
        this.sending.set(false);
        this.followFailed.set(false);
        if (!token) return of(null);
        if (user === null) return of<{ state: FollowState }>({ state: 'NONE' });
        return this.orders.followState(token).pipe(catchError(() => of(null)));
      }), takeUntilDestroyed()
    ).subscribe((answer) => {
      this.follow.set(answer?.state ?? null);
      if (this.resuming && this.userId() !== null && answer) {
        this.resuming = false;
        if (answer.state === 'NONE') this.ask();
      }
    });
  }

  ask(): void {
    const token = this.token();
    const user = this.userId();
    if (!token || this.sending()) return;
    if (user === null) {
      // The secret must not travel in the login page's address.
      try { sessionStorage.setItem(RESUME_KEY, token); } catch { /* They can open the link again. */ }
      void this.router.navigate(['/login'], { queryParams: { returnUrl: ORDER_LINK_PATH } });
      return;
    }
    this.sending.set(true);
    this.followFailed.set(false);
    this.orders.follow(token).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ state }) => { if (this.same(token, user)) { this.sending.set(false); this.follow.set(state); } },
      error: () => { if (this.same(token, user)) { this.sending.set(false); this.followFailed.set(true); } }
    });
  }

  switchLanguage(): void {
    this.language.update((current) => current === 'pt' ? 'en' : 'pt');
    try { localStorage.setItem(LANGUAGE_KEY, this.language()); } catch { /* Asked again next time. */ }
  }

  private same(token: string, user: number): boolean { return this.token() === token && this.userId() === user; }

  private preferredLanguage(): TrackingLanguage {
    try {
      const chosen = localStorage.getItem(LANGUAGE_KEY);
      if (chosen === 'pt' || chosen === 'en') return chosen;
    } catch { /* Fall back to the browser. */ }
    return /^pt\b/i.test(this.document.defaultView?.navigator?.language ?? 'pt') ? 'pt' : 'en';
  }
}

function takeSaved(): string | null {
  try {
    const token = sessionStorage.getItem(RESUME_KEY);
    sessionStorage.removeItem(RESUME_KEY);
    return isOrderToken(token) ? token : null;
  } catch { return null; }
}
