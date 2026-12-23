import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Observable, catchError, forkJoin, map, of } from 'rxjs';

import { GuildLevelsService, LevelReward, LevelRewardRequest, LevelRole, LevelSetup } from '../../../core/services/guild-levels.service';
import { EconomyConfig, ManagedServersEconomyService, StoreItem, formatCoins } from '../../../core/services/managed-servers-economy.service';
import { GuildResources, GuildRole } from '../../../core/services/managed-servers.service';

interface RoleDraft { minLevel: number | null; roleId: string; }

/** Roles that follow the member's level and prizes for reaching levels. Coddy does the work. */
@Component({
  selector: 'app-level-rewards-panel',
  standalone: false,
  templateUrl: './level-rewards-panel.component.html',
  styleUrl: './automation-shared.scss'
})
export class LevelRewardsPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  /** Tab drawn by the parent: 'cargos' or 'recompensas'. */
  @Input() pane: string = 'cargos';
  @Output() dirtyPanes = new EventEmitter<string[]>();
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() savingChange = new EventEmitter<boolean>();

  setup?: LevelSetup;
  roles: RoleDraft[] = [];
  form: LevelRewardRequest | null = null;
  roleDuration = { amount: 7, unit: 24 };
  economy?: EconomyConfig;
  items: StoreItem[] = [];
  confirmingId: number | null = null;
  loading = false;
  busy = false;
  error = '';
  success = '';
  private generation = 0;

  constructor(private readonly service: GuildLevelsService, private readonly economyService: ManagedServersEconomyService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['guildId'] || !this.guildId) return;
    this.setup = undefined;
    this.form = null;
    this.success = '';
    this.busy = false;
    this.load();
  }

  ngOnDestroy(): void {
    this.generation++;
    this.dirtyPanes.emit([]);
    this.dirtyChange.emit(false);
    this.savingChange.emit(false);
  }

  /** Same rule as store roles: Coddy can grant it, no admin permissions, below the person editing. */
  get grantableRoles(): GuildRole[] {
    if (!this.resources?.botCapabilities.canManageRoles) return [];
    return this.resources.roles
      .filter(role => role.id !== this.guildId && !role.managed && role.editableByBot && role.sensitive === false && role.editableByActor !== false)
      .sort((a, b) => b.position - a.position);
  }

  /** Roles for one line: free ones, plus the one already chosen even if it is no longer grantable. */
  rolesFor(line: RoleDraft): { id: string; name: string }[] {
    const taken = new Set(this.roles.filter(item => item !== line).map(item => item.roleId));
    const free = this.grantableRoles.filter(role => !taken.has(role.id));
    if (!line.roleId || free.some(role => role.id === line.roleId)) return free;
    return [{ id: line.roleId, name: this.savedRole(line.roleId)?.roleName ?? 'Cargo indisponível' }, ...free];
  }

  get prizeRoles(): GuildRole[] {
    const levelRoles = new Set(this.setup?.roles.map(role => role.roleId));
    return this.grantableRoles.filter(role => !levelRoles.has(role.id));
  }

  get rolesDirty(): boolean {
    const key = (roles: RoleDraft[]) => roles.map(role => `${role.minLevel}:${role.roleId}`).sort().join();
    return !!this.setup && key(this.roles) !== key(this.setup.roles);
  }

  get removedRoles(): LevelRole[] {
    const kept = new Set(this.roles.map(role => role.roleId));
    return this.setup?.roles.filter(role => !kept.has(role.roleId)) ?? [];
  }

  get removedNames(): string {
    return this.removedRoles.map(role => role.roleName).join(', ');
  }

  /** The API stays the authority; these only explain what is missing before sending. */
  get rolesError(): string {
    if (this.roles.some(role => !this.between(role.minLevel, 1, 1000))) return 'Escolha um nível de 1 a 1000 em cada linha.';
    if (this.roles.some(role => !role.roleId)) return 'Escolha o cargo de cada linha.';
    if (new Set(this.roles.map(role => role.minLevel)).size < this.roles.length) return 'Há dois cargos no mesmo nível.';
    return '';
  }

  get formError(): string {
    const form = this.form;
    if (!form) return '';
    if (!this.between(form.level, 1, 1000)) return 'Escolha um nível de 1 a 1000.';
    if (!this.between(form.coins, 0, 1_000_000)) return 'Use de 0 a 1.000.000 moedas.';
    if (form.roleId && !this.between(this.roleDuration.amount * this.roleDuration.unit, 1, 8760)) return 'O cargo pode durar de 1 hora a 365 dias.';
    if (!form.coins && !form.roleId && !form.storeItemId) return 'Escolha pelo menos um prêmio.';
    return '';
  }

  load(): void {
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    forkJoin({
      setup: this.service.get(this.guildId),
      economy: this.economyService.getConfig(this.guildId),
      items: this.economyService.listStore(this.guildId).pipe(map(store => store.items), catchError(() => of([] as StoreItem[])))
    }).subscribe({
      next: ({ setup, economy, items }) => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.economy = economy;
        this.items = items.filter(item => item.kind === 'ITEM' || item.kind === 'EQUIPPABLE_ROLE');
        this.show(setup);
      },
      error: error => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.error = this.messageOf(error, 'Não foi possível carregar os cargos e recompensas de nível.');
      }
    });
  }

  addRole(): void {
    const highest = Math.max(0, ...this.roles.map(role => role.minLevel ?? 0));
    this.roles = [...this.roles, { minLevel: Math.min(highest + 5, 1000), roleId: '' }];
    this.changed();
  }

  removeRole(line: RoleDraft): void {
    this.roles = this.roles.filter(item => item !== line);
    this.changed();
  }

  discardRoles(): void {
    if (this.setup) this.show(this.setup);
  }

  saveRoles(): void {
    if (!this.rolesDirty || this.rolesError) return;
    const roles = this.roles.map(role => ({ minLevel: role.minLevel!, roleId: role.roleId }));
    this.run(this.service.saveRoles(this.guildId, roles), setup => {
      this.show(setup);
      return 'Cargos de nível salvos. O Coddy começa a ajustar os membros em até um minuto.';
    });
  }

  openForm(): void {
    this.form = { trigger: 'LEVEL', level: 10, coins: 0, roleId: null, roleHours: null, storeItemId: null };
    this.roleDuration = { amount: 7, unit: 24 };
    this.success = '';
    this.changed();
  }

  closeForm(): void {
    this.form = null;
    this.changed();
  }

  createReward(): void {
    if (!this.form || this.formError) return;
    const request = { ...this.form, roleHours: this.form.roleId ? this.roleDuration.amount * this.roleDuration.unit : null };
    this.run(this.service.createReward(this.guildId, request), reward => {
      this.form = null;
      this.setup = { ...this.setup!, rewards: this.sorted([...this.setup!.rewards, reward]) };
      return 'Recompensa criada. Vale para quem atingir o nível daqui em diante.';
    });
  }

  removeReward(reward: LevelReward): void {
    this.confirmingId = null;
    this.run(this.service.removeReward(this.guildId, reward.id), () => {
      this.setup = { ...this.setup!, rewards: this.setup!.rewards.filter(item => item.id !== reward.id) };
      return 'Recompensa removida. Quem já recebeu não perde nada.';
    });
  }

  changed(): void {
    this.error = '';
    const panes = [...(this.rolesDirty ? ['cargos'] : []), ...(this.form ? ['recompensas'] : [])];
    this.dirtyPanes.emit(panes);
    this.dirtyChange.emit(panes.length > 0);
  }

  when(reward: LevelReward): string {
    return reward.trigger === 'LEVEL' ? `Nível ${reward.level}` : reward.level === 1 ? 'A cada nível' : `A cada ${reward.level} níveis`;
  }

  prizes(reward: LevelReward): string {
    const items: string[] = [];
    if (reward.coins) items.push(formatCoins(this.economy, reward.coins));
    if (reward.roleName) items.push(`cargo ${reward.roleName} por ${this.duration(reward.roleHours ?? 0)}`);
    if (reward.itemName) items.push(`item ${reward.itemName}`);
    return items.join(' + ');
  }

  private savedRole(roleId: string): LevelRole | undefined {
    return this.setup?.roles.find(role => role.roleId === roleId);
  }

  private show(setup: LevelSetup): void {
    this.setup = setup;
    this.roles = setup.roles.map(({ minLevel, roleId }) => ({ minLevel, roleId }));
    this.changed();
  }

  private sorted(rewards: LevelReward[]): LevelReward[] {
    return rewards.sort((a, b) => Number(a.trigger === 'EVERY') - Number(b.trigger === 'EVERY') || a.level - b.level || a.id - b.id);
  }

  private duration(hours: number): string {
    const [amount, one, many] = hours % 24 === 0 ? [hours / 24, 'dia', 'dias'] : [hours, 'hora', 'horas'];
    return `${amount} ${amount === 1 ? one : many}`;
  }

  private between(value: number | null, min: number, max: number): boolean {
    return value !== null && Number.isInteger(value) && value >= min && value <= max;
  }

  private run<T>(request: Observable<T>, done: (result: T) => string): void {
    if (this.busy) return;
    const generation = this.generation;
    this.busy = true;
    this.error = '';
    this.success = '';
    this.savingChange.emit(true);
    const settled = () => { this.busy = false; this.savingChange.emit(false); };
    request.subscribe({
      next: result => {
        if (generation !== this.generation) return;
        settled();
        const message = done(result);
        this.changed();
        this.success = message;
      },
      error: error => {
        if (generation !== this.generation) return;
        settled();
        this.error = this.messageOf(error, 'Não foi possível salvar. Tente de novo.');
      }
    });
  }

  private messageOf(error: { error?: { message?: string; detail?: string } } | null, fallback: string): string {
    return error?.error?.message || error?.error?.detail || fallback;
  }
}
