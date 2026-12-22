import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Observable, forkJoin } from 'rxjs';

import { GuildRafflesService, Raffle, RaffleRequest, RaffleWinner } from '../../../core/services/guild-raffles.service';
import { EconomyConfig, ManagedServersEconomyService, formatCoins } from '../../../core/services/managed-servers-economy.service';
import { GuildChannel, GuildResources, GuildRole } from '../../../core/services/managed-servers.service';
import { formatSaoPaulo, saoPauloInput } from './sao-paulo-time';

const DAY = 86_400_000;

/** Raffles run by Coddy. Published raffles are not edited: people already entered under those rules. */
@Component({
  selector: 'app-raffles-panel',
  standalone: false,
  templateUrl: './raffles-panel.component.html',
  styleUrl: './automation-shared.scss'
})
export class RafflesPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() savingChange = new EventEmitter<boolean>();

  readonly format = formatSaoPaulo;
  raffles?: Raffle[];
  economy?: EconomyConfig;
  form: RaffleRequest | null = null;
  roleDuration = { amount: 7, unit: 24 };
  loading = false;
  busy = false;
  error = '';
  success = '';
  confirming: { id: number; action: 'draw' | 'cancel' } | null = null;
  redrawing: { raffleId: number; winnerId: number; reason: string } | null = null;
  private generation = 0;

  constructor(private readonly service: GuildRafflesService, private readonly economyService: ManagedServersEconomyService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['guildId'] || !this.guildId) return;
    this.raffles = undefined;
    this.confirming = null;
    this.redrawing = null;
    this.success = '';
    this.busy = false;
    this.close();
    this.load();
  }

  ngOnDestroy(): void {
    this.generation++;
    this.dirtyChange.emit(false);
    this.savingChange.emit(false);
  }

  get channels(): GuildChannel[] {
    return (this.resources?.channels ?? []).filter(channel => channel.type === 'text' || channel.type === 'news');
  }

  get roles(): GuildRole[] {
    return (this.resources?.roles ?? []).filter(role => role.id !== this.guildId).sort((a, b) => b.position - a.position);
  }

  /** Same rule as store roles: Coddy can grant it, no admin permissions, below the person creating. */
  get prizeRoles(): GuildRole[] {
    if (!this.resources?.botCapabilities.canManageRoles) return [];
    return this.roles.filter(role => !role.managed && role.editableByBot && role.sensitive === false && role.editableByActor !== false);
  }

  /** The API stays the authority; this only explains what is missing before sending. */
  get validationError(): string {
    const form = this.form;
    if (!form) return '';
    if (!form.title.trim()) return 'Dê um título ao sorteio.';
    if (!form.prize.trim()) return 'Descreva o prêmio.';
    if (!form.channelId) return 'Escolha o canal onde o sorteio será publicado.';
    if (!form.endsAt || form.endsAt <= saoPauloInput(new Date())) return 'Escolha uma data e um horário no futuro.';
    if (!this.between(form.winnerCount, 1, 20)) return 'Escolha de 1 a 20 vencedores.';
    if (!this.between(form.entryPrice, 0, 1_000_000) || !this.between(form.prizeCoins, 0, 1_000_000)) {
      return 'Use de 0 a 1.000.000 moedas.';
    }
    if (form.prizeRoleId && !this.between(this.roleDuration.amount * this.roleDuration.unit, 1, 8760)) {
      return 'O cargo pode durar de 1 hora a 365 dias.';
    }
    if (form.minLevel !== null && !this.between(form.minLevel, 1, 1000)) return 'Escolha um nível de 1 a 1000.';
    if (form.minMemberDays !== null && !this.between(form.minMemberDays, 1, 3650)) return 'Escolha de 1 a 3650 dias no servidor.';
    return '';
  }

  load(): void {
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    forkJoin({ raffles: this.service.list(this.guildId), economy: this.economyService.getConfig(this.guildId) }).subscribe({
      next: ({ raffles, economy }) => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.raffles = raffles;
        this.economy = economy;
      },
      error: error => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.error = this.messageOf(error, 'Não foi possível carregar os sorteios.');
      }
    });
  }

  open(): void {
    this.form = {
      title: '', description: '', channelId: '', prize: '', prizeCoins: 0, prizeRoleId: null, prizeRoleHours: null,
      winnerCount: 1, entryPrice: 0, requiredRoleId: null, minLevel: null, minMemberDays: null,
      endsAt: saoPauloInput(new Date(Date.now() + 7 * DAY))
    };
    this.roleDuration = { amount: 7, unit: 24 };
    this.success = '';
    this.error = '';
  }

  close(): void {
    this.form = null;
    this.dirtyChange.emit(false);
  }

  changed(): void {
    this.error = '';
    this.dirtyChange.emit(true);
  }

  create(): void {
    if (!this.form || this.busy || this.validationError) return;
    const form = this.form;
    const request: RaffleRequest = {
      ...form, title: form.title.trim(), prize: form.prize.trim(), description: form.description?.trim() || null,
      prizeRoleHours: form.prizeRoleId ? this.roleDuration.amount * this.roleDuration.unit : null
    };
    this.run(this.service.create(this.guildId, request), raffle => {
      this.close();
      return `Sorteio publicado em #${raffle.channelName}.`;
    });
  }

  confirm(raffle: Raffle): void {
    const action = this.confirming?.action;
    this.confirming = null;
    if (!action) return;
    this.run(this.service.finish(this.guildId, raffle.id, action), result => {
      if (action === 'cancel') return `${result.title} cancelado.`;
      return result.status === 'DRAWN' ? `${result.title} sorteado.` : 'Entradas encerradas; o resultado sai assim que o Coddy responder.';
    });
  }

  redraw(): void {
    const target = this.redrawing;
    if (!target || target.reason.trim().length < 3) return;
    this.run(this.service.redraw(this.guildId, target.raffleId, target.winnerId, target.reason.trim()), raffle => {
      this.redrawing = null;
      const winner = raffle.winners[raffle.winners.length - 1];
      return winner ? `Novo vencedor: ${this.nameOf(winner)}.` : 'Vencedor trocado.';
    });
  }

  status(raffle: Raffle): string {
    if (raffle.status === 'OPEN') return this.isClosed(raffle) ? 'Sorteando' : 'Aberto';
    return { PUBLISHING: 'Publicando', DRAWN: 'Sorteado', CANCELLED: 'Cancelado' }[raffle.status];
  }

  isClosed(raffle: Raffle): boolean {
    return Date.parse(raffle.endsAt) <= Date.now();
  }

  prizes(raffle: Raffle): string {
    const items = [raffle.prize];
    if (raffle.prizeCoins) items.push(this.coins(raffle.prizeCoins));
    if (raffle.prizeRoleName) items.push(`cargo ${raffle.prizeRoleName} por ${this.duration(raffle.prizeRoleHours ?? 0)}`);
    return items.join(' + ');
  }

  rules(raffle: Raffle): string {
    const items = [raffle.entryPrice ? `Entrada: ${this.coins(raffle.entryPrice)}` : 'Entrada grátis'];
    if (raffle.requiredRoleName) items.push(`cargo ${raffle.requiredRoleName}`);
    if (raffle.minLevel) items.push(`nível ${raffle.minLevel}`);
    if (raffle.minMemberDays) items.push(`${raffle.minMemberDays} ${raffle.minMemberDays === 1 ? 'dia' : 'dias'} no servidor`);
    return items.join(' · ');
  }

  nameOf(winner: RaffleWinner): string {
    return winner.name || winner.username || 'Pessoa sem nome';
  }

  coins(value: number): string {
    return formatCoins(this.economy, value);
  }

  url(raffle: Raffle): string {
    return `https://discord.com/channels/${this.guildId}/${raffle.channelId}/${raffle.messageId}`;
  }

  private duration(hours: number): string {
    const [amount, one, many] = hours % 24 === 0 ? [hours / 24, 'dia', 'dias'] : [hours, 'hora', 'horas'];
    return `${amount} ${amount === 1 ? one : many}`;
  }

  private between(value: number | null, min: number, max: number): boolean {
    return value !== null && Number.isInteger(value) && value >= min && value <= max;
  }

  private run(request: Observable<Raffle>, done: (raffle: Raffle) => string): void {
    if (this.busy) return;
    const generation = ++this.generation;
    this.loading = false;
    this.busy = true;
    this.error = '';
    this.success = '';
    this.savingChange.emit(true);
    const refresh = (after: () => void) => this.service.list(this.guildId).subscribe({
      next: raffles => { if (generation === this.generation) { this.raffles = raffles; after(); } },
      error: () => { if (generation === this.generation) after(); }
    });
    const settled = () => { this.busy = false; this.savingChange.emit(false); };
    request.subscribe({
      next: raffle => {
        if (generation !== this.generation) return;
        const message = done(raffle);
        refresh(() => { settled(); this.success = message; });
      },
      error: error => {
        if (generation !== this.generation) return;
        const message = this.messageOf(error, 'Não foi possível concluir. Atualize a lista antes de tentar de novo.');
        // A doubtful publication stays in the list as cancelled, so show how things really are.
        refresh(() => { settled(); this.error = message; });
      }
    });
  }

  private messageOf(error: { error?: { message?: string; detail?: string } } | null, fallback: string): string {
    return error?.error?.message || error?.error?.detail || fallback;
  }
}
