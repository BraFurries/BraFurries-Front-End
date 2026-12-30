import { AsyncPipe } from '@angular/common';
import { PublicAnalyticsComponent } from '../../app/core/analytics/public-analytics.component';
import { Component, OnDestroy } from '@angular/core';
import { ActivatedRoute, NavigationEnd, NavigationError, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { StaleChunkRecoveryService } from '../../app/core/services/stale-chunk-recovery.service';
import { UserService } from '../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../app/core/tool-site/tool-site-session.service';

type Layout = 'full' | 'app' | 'bare';

/** Coddy site shell: own identity, derived from BraFurries (same palette and type). */
@Component({
  selector: 'coddy-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AsyncPipe, PublicAnalyticsComponent],
  template: `
    @if (layout !== 'bare') {
      <header class="sticky top-0 z-50 bg-braDark text-white shadow-lg">
        <nav class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-6" aria-label="Principal">
          <a routerLink="/" class="flex items-baseline gap-2 text-white no-underline">
            <span class="font-amaranth text-2xl font-bold tracking-tight">Coddy</span>
            <span class="hidden text-[11px] font-bold uppercase tracking-[.18em] text-braCyan sm:inline">por BraFurries</span>
          </a>
          <div class="flex items-center gap-1 text-sm font-bold sm:gap-3">
            <a routerLink="/docs" class="rounded-xl px-3 py-2 text-white/80 no-underline hover:text-braCyan">Documentação</a>
            <a routerLink="/servidores" routerLinkActive="text-braCyan" class="rounded-xl px-3 py-2 text-white/80 no-underline hover:text-braCyan">Servidores</a>
            @if (users.user$ | async) {
              <a routerLink="/meus-cargos" routerLinkActive="text-braCyan" class="hidden rounded-xl px-3 py-2 text-white/80 no-underline hover:text-braCyan sm:inline">Meus cargos</a>
            }
            @if (users.user$ | async; as user) {
              <span class="hidden max-w-[10rem] truncate text-white/60 md:inline" [title]="user.name">{{ user.name }}</span>
              <button type="button" (click)="logout()" class="rounded-xl border border-white/30 px-3 py-2 hover:border-braYellow hover:text-braYellow">Sair</button>
            } @else {
              <a routerLink="/entrar" class="rounded-xl bg-braCyan px-4 py-2 text-braDark no-underline hover:bg-white">Entrar</a>
            }
          </div>
        </nav>
      </header>
    }
    <main [class]="mainClass">
      <router-outlet></router-outlet>
    </main>
    @if (layout === 'full') {
      <footer class="bg-braDark py-8 text-center text-sm text-white/60">
        Coddy é um projeto da <a href="https://brafurries.com.br" target="_blank" rel="noopener noreferrer" class="font-bold text-braCyan">BraFurries</a>.
        <nav class="mt-3 flex justify-center gap-4" aria-label="Documentos legais">
          <a routerLink="/privacidade" class="text-white/70 hover:text-braCyan">Privacidade</a>
          <a routerLink="/termos" class="text-white/70 hover:text-braCyan">Termos de Uso</a>
        </nav>
      </footer>
    }
    <brf-public-analytics></brf-public-analytics>
  `
})
export class CoddyAppComponent implements OnDestroy {
  /** Nothing around the page until the route says what goes there. */
  layout: Layout = 'bare';
  private readonly subscriptions = new Subscription();

  constructor(
    readonly users: UserService,
    private readonly router: Router,
    private readonly route: ActivatedRoute,
    private readonly handoff: ToolSiteSessionService,
    staleChunkRecovery: StaleChunkRecoveryService
  ) {
    this.subscriptions.add(router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(() => { this.layout = this.currentLayout(); }));
    this.subscriptions.add(router.events
      .pipe(filter((event): event is NavigationError => event instanceof NavigationError))
      .subscribe(event => staleChunkRecovery.recover(event.error)));
  }

  get mainClass(): string {
    return this.layout === 'app'
      ? 'min-h-[calc(100vh-4rem)] bg-[#f7f7fb] font-archivo text-braDark'
      : 'font-archivo text-braDark';
  }

  logout(): void {
    this.handoff.pause();
    const home = () => this.router.navigate(['/']);
    this.users.logout().subscribe({ next: home, error: home });
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }

  private currentLayout(): Layout {
    let route = this.route.snapshot;
    let layout: Layout = 'full';
    while (route) {
      const value = route.data?.['layout'] as Layout | undefined;
      if (value) layout = value;
      route = route.firstChild!;
    }
    return layout;
  }
}
