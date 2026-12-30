import { AsyncPipe, Location } from '@angular/common';
import { PublicAnalyticsComponent } from '../../app/core/analytics/public-analytics.component';
import { Component, OnDestroy, inject, signal } from '@angular/core';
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
    <header class="sticky top-0 z-50 border-b border-[#e3dde7] bg-white font-archivo text-[#211a26]">
      <nav class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6" aria-label="Principal">
        <a routerLink="/" class="flex items-baseline gap-2 text-[#211a26] no-underline">
          <span class="font-amaranth text-2xl font-bold">Creators</span>
          <span class="hidden text-sm text-[#5f5768] sm:inline">por BraFurries</span>
        </a>
        <div class="ml-auto hidden items-center gap-1 text-[.9375rem] md:flex">
          @for (link of atHome() ? sections : []; track link.id) {
            <a routerLink="/" [fragment]="link.id" class="flex h-10 items-center rounded-lg px-3 text-[#5f5768] no-underline hover:text-braPurple">{{ link.label }}</a>
          }
        </div>
        <div class="flex items-center gap-2 text-[.9375rem] font-medium">
          @if (users.user$ | async; as user) {
            <span class="hidden max-w-[12rem] truncate px-2 text-[#5f5768] md:inline" [title]="user.name">{{ user.name }}</span>
            <button type="button" (click)="logout()" class="h-10 rounded-lg px-3 hover:bg-[#f3eff6]">Sair</button>
            <a routerLink="/estudio" class="flex h-10 items-center rounded-lg bg-braPurple px-4 text-white no-underline hover:bg-[#6b2574]">Abrir estúdio</a>
          } @else {
            <a routerLink="/entrar" class="flex h-10 items-center rounded-lg border border-[#cfc5d6] px-4 text-[#211a26] no-underline hover:border-braPurple hover:text-braPurple">Entrar</a>
          }
        </div>
      </nav>
    </header>
    <main class="min-h-[calc(100vh-4rem)] bg-white font-archivo text-[#211a26]">
      <router-outlet></router-outlet>
    </main>
    <footer class="border-t border-[#e3dde7] bg-white font-archivo text-sm text-[#5f5768]">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-6">
        <a href="https://brafurries.com.br" class="py-1 text-[#5f5768] no-underline hover:text-braPurple">Uma ferramenta da BraFurries</a>
        <nav class="flex flex-wrap gap-x-6" aria-label="Documentos legais">
          <a href="https://brafurries.com.br/privacidade" class="py-1 text-[#5f5768] no-underline hover:text-braPurple">Privacidade</a>
          <a href="https://brafurries.com.br/tos" class="py-1 text-[#5f5768] no-underline hover:text-braPurple">Termos de uso</a>
        </nav>
      </div>
    </footer>
    }
    <brf-public-analytics></brf-public-analytics>
  `
})
export class CreatorsAppComponent implements OnDestroy {
  readonly sections = [{ id: 'como-funciona', label: 'Como funciona' }, { id: 'recursos', label: 'Recursos' }, { id: 'duvidas', label: 'Dúvidas' }];
  /** The studio brings its own menu in place of the site's header and footer. */
  readonly inStudio = signal(false);
  readonly atHome = signal(false);
  private readonly location = inject(Location);
  private readonly events: Subscription;

  constructor(
    readonly users: UserService,
    private readonly router: Router,
    private readonly handoff: ToolSiteSessionService,
    staleChunkRecovery: StaleChunkRecoveryService
  ) {
    // From the address itself: the public header must not show while the studio loads.
    this.frameFor(this.location.path(true));
    this.events = router.events
      .pipe(filter(event => event instanceof NavigationError || event instanceof NavigationEnd))
      .subscribe(event => {
        if (event instanceof NavigationError) staleChunkRecovery.recover(event.error);
        else this.frameFor(router.url);
      });
  }

  private frameFor(url: string): void {
    this.inStudio.set(/^\/(estudio|painel\/creators)(\/|\?|#|$)/.test(url));
    this.atHome.set(/^\/?([?#]|$)/.test(url));
  }

  logout(): void {
    this.handoff.pause();
    const home = () => this.router.navigate(['/']);
    this.users.logout().subscribe({ next: home, error: home });
  }

  ngOnDestroy(): void { this.events.unsubscribe(); }
}
