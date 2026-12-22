import { Component, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';

import {
  BalancesPage,
  EconomyConfig,
  ManagedServersEconomyService,
  MemberBalance,
  formatCoins
} from '../../../../core/services/managed-servers-economy.service';

type AdjustMode = 'add' | 'remove' | 'set';

@Component({
  selector: 'app-economy-balances',
  standalone: false,
  templateUrl: './economy-balances.component.html',
  styleUrls: ['./economy-shared.scss']
})
export class EconomyBalancesComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() config?: EconomyConfig;

  page?: BalancesPage;
  query = '';
  pageIndex = 0;
  loading = false;
  error = '';
  message = '';

  adjusting: MemberBalance | null = null;
  mode: AdjustMode = 'add';
  amount: number | null = null;
  reason = '';
  saving = false;
  adjustError = '';

  private readonly search$ = new Subject<string>();
  private readonly subscription: Subscription;
  private generation = 0;

  constructor(private readonly economy: ManagedServersEconomyService) {
    this.subscription = this.search$.pipe(debounceTime(300), distinctUntilChanged()).subscribe(() => {
      this.pageIndex = 0;
      this.load();
    });
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) {
      this.pageIndex = 0;
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  get pageCount(): number {
    return this.page ? Math.max(1, Math.ceil(this.page.total / this.page.pageSize)) : 1;
  }

  /** Balance after the adjustment being typed, or null when the input is invalid. */
  get preview(): number | null {
    if (!this.adjusting || this.amount == null || !Number.isInteger(Number(this.amount)) || Number(this.amount) < 0) return null;
    const amount = Number(this.amount);
    const next = this.mode === 'set' ? amount : this.mode === 'add' ? this.adjusting.balance + amount : this.adjusting.balance - amount;
    return next;
  }

  get canAdjust(): boolean {
    const preview = this.preview;
    return !this.saving && preview != null && preview >= 0 && preview <= 2_000_000_000
      && (this.mode === 'set' || Number(this.amount) > 0)
      && this.reason.trim().length >= 3 && this.reason.trim().length <= 200
      && preview !== this.adjusting?.balance;
  }

  coins(value: number): string {
    return formatCoins(this.config, value);
  }

  onQuery(value: string): void {
    this.query = value;
    this.search$.next(value.trim());
  }

  goTo(page: number): void {
    if (page < 0 || page >= this.pageCount || page === this.pageIndex) return;
    this.pageIndex = page;
    this.load();
  }

  startAdjust(member: MemberBalance): void {
    this.adjusting = member;
    this.mode = 'add';
    this.amount = null;
    this.reason = '';
    this.adjustError = '';
    this.message = '';
  }

  cancelAdjust(): void {
    this.adjusting = null;
  }

  confirmAdjust(): void {
    const member = this.adjusting;
    if (!member || !this.canAdjust) return;
    const amount = Number(this.amount);
    const operation = this.mode === 'set' ? 'SET' : 'ADD';
    const value = this.mode === 'remove' ? -amount : amount;
    const guildId = this.guildId;
    this.saving = true;
    this.adjustError = '';
    this.economy.adjustBalance(guildId, member.userId, operation, value, this.reason.trim()).subscribe({
      next: result => {
        this.saving = false;
        if (guildId !== this.guildId) return;
        this.message = `Saldo de ${member.displayName}: ${this.coins(result.previousBalance)} → ${this.coins(result.balance)}.`;
        this.adjusting = null;
        this.load();
      },
      error: error => {
        this.saving = false;
        this.adjustError = error?.error?.message || error?.error?.detail || 'Não foi possível ajustar o saldo.';
      }
    });
  }

  load(): void {
    const guildId = this.guildId;
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.economy.listBalances(guildId, this.query, this.pageIndex).subscribe({
      next: page => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.page = page;
        this.loading = false;
      },
      error: error => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.error = error?.error?.message || 'Não foi possível carregar os saldos.';
        this.loading = false;
      }
    });
  }
}
