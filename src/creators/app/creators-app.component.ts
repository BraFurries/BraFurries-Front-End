import { AsyncPipe } from '@angular/common';
import { PublicAnalyticsComponent } from '../../app/core/analytics/public-analytics.component';
import { Component, OnDestroy, signal } from '@angular/core';
import { NavigationEnd, NavigationError, Router, RouterLink, RouterOutlet } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { StaleChunkRecoveryService } from '../../app/core/services/stale-chunk-recovery.service';
import { UserService } from '../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../app/core/tool-site/tool-site-session.service';

/** Creators site shell: the artist's workplace, with the BraFurries palette and type. */
@Component({
  selector: 'creators-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, AsyncPipe, PublicAnalyticsComponent],
  template: `
    @if (inStudio()) { <router-outlet></router-outlet> } @else {
    <header class="sticky top-0 z-50 border-b border-gray-200 bg-white font-archivo text-braDark">
      <nav class="mx-auto flex min-h-16 max-w-6xl items-center justify-between gap-4 px-6" aria-label="Principal">
        <a routerLink="/" class="flex items-baseline gap-2 text-braDark no-underline">
          <span class="font-amaranth text-2xl font-bold">Creators</span>
          <span class="hidden text-sm text-gray-600 sm:inline">por BraFurries</span>
        </a>
        <div class="flex items-center gap-1 text-sm font-bold sm:gap-2">
          @if (users.user$ | async; as user) {
            <a routerLink="/estudio" class="rounded-xl px-3 py-2.5 text-gray-700 no-underline hover:text-braPurple">Meu estúdio</a>
            <span class="hidden max-w-[10rem] truncate px-2 font-normal text-gray-600 md:inline" [title]="user.name">{{ user.name }}</span>
            <button type="button" (click)="logout()"
              class="rounded-xl border border-gray-300 px-3 py-2.5 hover:border-braPurple hover:text-braPurple">Sair</button>
          } @else {
            <a routerLink="/entrar" class="rounded-xl bg-braPurple px-5 py-2.5 text-white no-underline hover:bg-braDark">Entrar</a>
          }
        </div>
      </nav>
    </header>
    <main class="min-h-[calc(100vh-4rem)] bg-[#f7f7fb] font-archivo text-braDark">
      <router-outlet></router-outlet>
    </main>
    <footer class="border-t border-gray-200 bg-white py-6 font-archivo text-sm text-gray-600">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6">
        <a href="https://brafurries.com.br" class="py-1 font-semibold text-braPurple">Ir para a BraFurries</a>
        <nav class="flex flex-wrap gap-x-5" aria-label="Documentos legais">
          <a href="https://brafurries.com.br/privacidade" class="py-1 text-gray-600">Privacidade</a>
          <a href="https://brafurries.com.br/tos" class="py-1 text-gray-600">Termos de uso</a>
        </nav>
      </div>
    </footer>
    }
    <brf-public-analytics></brf-public-analytics>
  `
})
export class CreatorsAppComponent implements OnDestroy {
  /** The studio brings its own menu in place of the site's header and footer. */
  readonly inStudio = signal(false);
  private readonly events: Subscription;

  constructor(
    readonly users: UserService,
    private readonly router: Router,
    private readonly handoff: ToolSiteSessionService,
    staleChunkRecovery: StaleChunkRecoveryService
  ) {
    this.events = router.events
      .pipe(filter(event => event instanceof NavigationError || event instanceof NavigationEnd))
      .subscribe(event => {
        if (event instanceof NavigationError) staleChunkRecovery.recover(event.error);
        else this.inStudio.set(/^\/estudio(\/|\?|#|$)/.test(router.url));
      });
  }

  logout(): void {
    this.handoff.pause();
    const home = () => this.router.navigate(['/']);
    this.users.logout().subscribe({ next: home, error: home });
  }

  ngOnDestroy(): void { this.events.unsubscribe(); }
}
