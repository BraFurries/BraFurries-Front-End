import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';

import { GuildResources } from '../../../../core/services/managed-servers.service';
import {
  EconomyConfig,
  ManagedServersEconomyService,
  formatCoins
} from '../../../../core/services/managed-servers-economy.service';

export type EconomyTab = 'settings' | 'store' | 'balances';

/**
 * Coddy economy: settings (this component), store and member balances.
 * Settings use a draft + sticky save like the other Coddy panels; the store and
 * balances save each action on its own.
 */
@Component({
  selector: 'app-economy-panel',
  standalone: false,
  templateUrl: './economy-panel.component.html',
  styleUrls: ['./economy-shared.scss']
})
export class EconomyPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() savingChange = new EventEmitter<boolean>();

  readonly tabs: { id: EconomyTab; label: string }[] = [
    { id: 'settings', label: 'Configurações' },
    { id: 'store', label: 'Loja' },
    { id: 'balances', label: 'Saldos' }
  ];
  tab: EconomyTab = 'settings';

  persisted?: EconomyConfig;
  draft?: EconomyConfig;
  loading = false;
  saving = false;
  error = '';
  saveMessage = '';
  storeDirty = false;
  private generation = 0;

  constructor(private readonly economy: ManagedServersEconomyService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) this.load();
  }

  ngOnDestroy(): void {
    this.dirtyChange.emit(false);
    this.savingChange.emit(false);
  }

  get settingsDirty(): boolean {
    return !!this.persisted && !!this.draft && JSON.stringify(this.persisted) !== JSON.stringify(this.normalized(this.draft));
  }

  get oddsTotal(): number {
    const odds = this.draft?.betOdds;
    return odds ? Math.round((odds.triple + odds.doubled + odds.single) * 100) / 100 : 0;
  }

  /** Client-side checks mirror the API; the API stays the authority. */
  get validationError(): string | null {
    const d = this.draft;
    if (!d) return null;
    if (!d.currencyName.trim() || [...d.currencyName.trim()].length > 16) return 'O nome da moeda deve ter de 1 a 16 caracteres.';
    if ([...d.currencySymbol.trim()].length > 8) return 'O símbolo deve ter no máximo 8 caracteres.';
    if (!this.inRange(d.birthdayCoins, 0, 1_000_000)) return 'As moedas de aniversário devem ficar entre 0 e 1.000.000.';
    if (!(d.transferTaxPercent >= 0 && d.transferTaxPercent <= 50)) return 'A taxa de transferência deve ficar entre 0% e 50%.';
    const odds = [d.betOdds.triple, d.betOdds.doubled, d.betOdds.single];
    if (odds.some(value => !(value >= 0 && value <= 100))) return 'Cada chance da roleta deve ficar entre 0% e 100%.';
    if (this.oddsTotal > 100) return 'A soma das chances da roleta não pode passar de 100%.';
    const m = d.messageRewards;
    if (!this.inRange(m.coinsPerMessage, 0, 1_000)) return 'As moedas por mensagem devem ficar entre 0 e 1.000.';
    if (!this.inRange(m.cooldownSeconds, 0, 3_600)) return 'O intervalo deve ficar entre 0 e 3.600 segundos.';
    if (m.coinsPerMessage > 0 && !this.inRange(m.dailyCap, m.coinsPerMessage, 1_000_000)) {
      return 'O limite diário precisa cobrir ao menos uma mensagem.';
    }
    const daily = d.dailyReward;
    if (daily && daily.coins > 0) {
      if (!this.inRange(daily.coins, 1, 1_000_000)) return 'A recompensa diária deve ficar entre 1 e 1.000.000.';
      if (!this.inRange(daily.streakBonus, 0, 100_000)) return 'O bônus por dia seguido deve ficar entre 0 e 100.000.';
      if (!this.inRange(daily.streakMaxDays, 1, 365)) return 'A sequência máxima deve ficar entre 1 e 365 dias.';
    }
    return null;
  }

  get canSave(): boolean {
    return this.settingsDirty && !this.saving && !this.validationError;
  }

  /** Coins a member can earn per day by chatting, at most. */
  get messagesPerDay(): number {
    const m = this.draft?.messageRewards;
    return m && m.coinsPerMessage > 0 ? Math.ceil(m.dailyCap / m.coinsPerMessage) : 0;
  }

  coins(value: number): string {
    return formatCoins(this.draft ?? this.persisted, value);
  }

  selectTab(tab: EconomyTab): void {
    if (tab === this.tab) return;
    if ((this.settingsDirty || this.storeDirty) && !window.confirm('Há alterações não salvas nesta aba. Sair mesmo assim?')) return;
    if (this.tab === 'settings') this.resetDraft();
    this.storeDirty = false;
    this.tab = tab;
    this.emitDirty();
  }

  /** Best reward a member reaches by claiming every day. */
  get dailyBest(): number {
    const daily = this.draft?.dailyReward;
    return daily ? Number(daily.coins) + Number(daily.streakBonus) * (Math.max(1, Number(daily.streakMaxDays)) - 1) : 0;
  }

  toggleDailyReward(enabled: boolean): void {
    const daily = this.draft?.dailyReward;
    if (!daily) return;
    this.draft!.dailyReward = enabled
      ? { coins: daily.coins || 50, streakBonus: daily.streakBonus || 10, streakMaxDays: daily.streakMaxDays || 7 }
      : { ...daily, coins: 0 };
    this.changed();
  }

  toggleMessageRewards(enabled: boolean): void {
    if (!this.draft) return;
    const rewards = this.draft.messageRewards;
    this.draft.messageRewards = enabled
      ? { coinsPerMessage: rewards.coinsPerMessage || 1, dailyCap: rewards.dailyCap || 100, cooldownSeconds: rewards.cooldownSeconds || 60 }
      : { ...rewards, coinsPerMessage: 0 };
    this.changed();
  }

  changed(): void {
    this.error = '';
    this.saveMessage = '';
    this.emitDirty();
  }

  onStoreDirty(dirty: boolean): void {
    this.storeDirty = dirty;
    this.emitDirty();
  }

  resetDraft(): void {
    if (!this.persisted || this.saving) return;
    this.draft = structuredClone(this.persisted);
    this.error = '';
    this.saveMessage = '';
    this.emitDirty();
  }

  save(): void {
    if (!this.draft || !this.canSave) return;
    const guildId = this.guildId;
    const request = this.normalized(this.draft);
    this.saving = true;
    this.savingChange.emit(true);
    this.error = '';
    this.economy.updateConfig(guildId, request).subscribe({
      next: saved => {
        if (guildId !== this.guildId) return this.finishSave();
        this.persisted = structuredClone(saved);
        this.draft = structuredClone(saved);
        this.saveMessage = 'Configurações da economia salvas. O Coddy aplica em até 1 minuto.';
        this.finishSave();
        this.emitDirty();
      },
      error: error => {
        if (guildId === this.guildId) this.error = this.message(error, 'Não foi possível salvar as configurações.');
        this.finishSave();
      }
    });
  }

  load(): void {
    const guildId = this.guildId;
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.saveMessage = '';
    this.persisted = undefined;
    this.draft = undefined;
    this.storeDirty = false;
    this.emitDirty();
    this.economy.getConfig(guildId).subscribe({
      next: config => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.persisted = structuredClone(config);
        this.draft = structuredClone(config);
        this.loading = false;
      },
      error: error => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.error = this.message(error, 'Não foi possível carregar a economia deste servidor.');
        this.loading = false;
      }
    });
  }

  private normalized(config: EconomyConfig): EconomyConfig {
    return {
      ...config,
      currencyName: config.currencyName.trim(),
      currencySymbol: config.currencySymbol.trim(),
      birthdayCoins: Number(config.birthdayCoins),
      transferTaxPercent: Number(config.transferTaxPercent),
      betOdds: {
        triple: Number(config.betOdds.triple),
        doubled: Number(config.betOdds.doubled),
        single: Number(config.betOdds.single)
      },
      messageRewards: {
        coinsPerMessage: Number(config.messageRewards.coinsPerMessage),
        dailyCap: Number(config.messageRewards.dailyCap),
        cooldownSeconds: Number(config.messageRewards.cooldownSeconds)
      },
      ...(config.dailyReward ? { dailyReward: {
        coins: Number(config.dailyReward.coins),
        streakBonus: Number(config.dailyReward.streakBonus),
        streakMaxDays: Number(config.dailyReward.streakMaxDays)
      } } : {})
    };
  }

  private inRange(value: number, min: number, max: number): boolean {
    return Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;
  }

  private emitDirty(): void {
    this.dirtyChange.emit(this.settingsDirty || this.storeDirty);
  }

  private finishSave(): void {
    this.saving = false;
    this.savingChange.emit(false);
  }

  private message(error: any, fallback: string): string {
    return error?.error?.message || error?.error?.detail || fallback;
  }
}
