import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, IsActiveMatchOptions, NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { catchError, filter, map, of, startWith, switchMap } from 'rxjs';
import { CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { UserService } from '../../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../../app/core/tool-site/tool-site-session.service';
import { AccountMenuComponent } from './account-menu.component';
import { NewOrderComponent } from './new-order.component';
import { OrderPanelComponent } from './order-panel.component';
import { SearchComponent } from './search.component';
import { StudioStore } from './studio-store.service';

const BAR_KEY = 'brf.creators.menu-collapsed';

/** The open order lives in the query string and must not unmark the menu. */
const matching = (paths: 'exact' | 'subset'): IsActiveMatchOptions =>
  ({ paths, queryParams: 'ignored', fragment: 'ignored', matrixParams: 'ignored' });

/** The studio's frame: menu, messages, and the order that opens beside any page. */
@Component({
  selector: 'studio-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, AccountMenuComponent, NewOrderComponent, OrderPanelComponent, SearchComponent],
  templateUrl: './studio-shell.component.html'
})
export class StudioShellComponent {
  readonly store = inject(StudioStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly users = inject(UserService);
  private readonly handoff = inject(ToolSiteSessionService);

  readonly menu = [
    { label: 'Hoje', path: '/estudio', match: matching('exact'),
      icon: 'M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8' },
    { label: 'Pedidos', path: '/estudio/pedidos', match: matching('subset'), icon: 'M4 4h5v16H4zM10.5 4h5v10h-5zM17 4h3v13h-3z' },
    { label: 'Calendário', path: '/estudio/calendario', match: matching('subset'), icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
    { label: 'Clientes', path: '/estudio/clientes', match: matching('subset'), icon: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.3a6.5 6.5 0 0 1 3.5 5.7' },
    { label: 'Referências', path: '/estudio/referencias', match: matching('subset'), icon: 'M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9h.01' },
    { label: 'Meu ritmo', path: '/estudio/ritmo', match: matching('subset'), icon: 'M4 20V11M10 20V5M16 20v-7M21 20H3' },
    { label: 'Meu ateliê', path: '/estudio/producao', match: matching('subset'), icon: 'm4 20 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3' }
  ];

  /** The phone bar has room for the daily pages; the others go with the account. */
  readonly bar = this.menu.slice(0, 5);
  readonly more = this.menu.slice(5);
  /** The day's work, what to look up, and the setup. */
  readonly groups = [this.menu.slice(0, 3), this.menu.slice(3, 6), this.menu.slice(6)];

  readonly collapsed = signal(readCollapsed());
  readonly openOrders = signal<number | null>(null);
  readonly searching = signal(false);

  readonly user = toSignal(this.users.user$, { initialValue: null });
  readonly openOrderId = toSignal(this.route.queryParamMap.pipe(map((params) => {
    const raw = params.get('pedido') ?? '';
    return /^[1-9]\d{0,14}$/.test(raw) ? Number(raw) : null;
  })), { initialValue: null });

  private readonly url = toSignal(this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd), map(() => this.router.url), startWith(this.router.url)
  ), { initialValue: this.router.url });

  /** Export and retention stay open to people whose access ended. */
  readonly showPage = computed(() =>
    this.store.gate() === 'open' || this.url().split(/[?#]/)[0] === '/estudio/producao/dados');

  constructor() {
    const studio = inject(CreatorStudioService);
    toObservable(this.store.source).pipe(
      switchMap((source) => source ? studio.commissions(null, 1, 1).pipe(map((page) => page.total), catchError(() => of(null))) : of(null)),
      takeUntilDestroyed()
    ).subscribe((total) => this.openOrders.set(total));
    toObservable(this.store.source).pipe(
      switchMap((source) => source ? studio.accountRequests().pipe(catchError(() => of([]))) : of([])), takeUntilDestroyed()
    ).subscribe((requests) => this.store.accountRequests.set(requests));
  }

  label(item: { label: string; path: string }): string {
    const count = this.count(item);
    if (!count) return item.label;
    return item.path === '/estudio/pedidos' ? `${item.label}, ${count} em aberto` : `${item.label}, ${count} esperando confirmação`;
  }

  /** The number beside a menu item, when there is something to count. */
  count(item: { path: string }): number {
    return item.path === '/estudio/pedidos' ? this.openOrders() ?? 0 : item.path === '/estudio/clientes' ? this.store.accountRequests().length : 0;
  }

  toggleBar(): void {
    this.collapsed.update((value) => !value);
    try { localStorage.setItem(BAR_KEY, this.collapsed() ? '1' : '0'); } catch { /* Open again next time. */ }
  }

  closeOrder(): void {
    void this.router.navigate([], { queryParams: { pedido: null }, queryParamsHandling: 'merge' });
  }

  logout(): void {
    this.handoff.pause();
    const home = () => this.router.navigate(['/']);
    this.users.logout().subscribe({ next: home, error: home });
  }
}

function readCollapsed(): boolean {
  try { return localStorage.getItem(BAR_KEY) === '1'; } catch { return false; }
}
