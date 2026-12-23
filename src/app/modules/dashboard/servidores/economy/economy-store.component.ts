import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Observable } from 'rxjs';

import { GuildResources, GuildRole } from '../../../../core/services/managed-servers.service';
import {
  EconomyConfig,
  ManagedServersEconomyService,
  StoreItem,
  StoreItemKind,
  StoreItemRequest,
  formatCoins
} from '../../../../core/services/managed-servers-economy.service';

type DurationUnit = 'minutes' | 'hours' | 'days';
const UNIT_SECONDS: Record<DurationUnit, number> = { minutes: 60, hours: 3600, days: 86400 };

interface ItemForm {
  id: number | null;
  kind: StoreItemKind;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  limitedStock: boolean;
  stockTotal: number;
  allowMultiple: boolean;
  active: boolean;
  roleId: string;
  durationValue: number;
  durationUnit: DurationUnit;
}

@Component({
  selector: 'app-economy-store',
  standalone: false,
  templateUrl: './economy-store.component.html',
  styleUrls: ['./economy-shared.scss']
})
export class EconomyStoreComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Input() config?: EconomyConfig;
  @Output() dirtyChange = new EventEmitter<boolean>();

  items: StoreItem[] = [];
  loading = false;
  error = '';
  message = '';
  busyItemId: number | null = null;
  form: ItemForm | null = null;
  private formSnapshot = '';
  saving = false;
  formError = '';
  private generation = 0;

  constructor(private readonly economy: ManagedServersEconomyService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) this.load();
  }

  ngOnDestroy(): void {
    this.dirtyChange.emit(false);
  }

  /** Roles Coddy may sell: it can grant them, no admin permissions, below the person editing. */
  get sellableRoles(): GuildRole[] {
    return [...(this.resources?.roles ?? [])]
      .filter(role => role.id !== this.guildId && !role.managed && role.editableByBot
        && role.sensitive === false && role.editableByActor !== false)
      .sort((a, b) => b.position - a.position);
  }

  get canManageRoles(): boolean {
    return !!this.resources?.botCapabilities.canManageRoles;
  }

  get formDirty(): boolean {
    return !!this.form && JSON.stringify(this.form) !== this.formSnapshot;
  }

  coins(value: number): string {
    return formatCoins(this.config, value);
  }

  roleName(roleId: string | null): string {
    return this.resources?.roles.find(role => role.id === roleId)?.name ?? 'cargo removido';
  }

  duration(seconds: number | null): string {
    if (!seconds) return '';
    if (seconds % 86400 === 0) return `${seconds / 86400} ${seconds === 86400 ? 'dia' : 'dias'}`;
    if (seconds % 3600 === 0) return `${seconds / 3600} ${seconds === 3600 ? 'hora' : 'horas'}`;
    return `${Math.round(seconds / 60)} min`;
  }

  stock(item: StoreItem): string {
    if (item.kind !== 'ITEM' && item.kind !== 'EQUIPPABLE_ROLE') return '';
    return item.stockTotal == null ? 'Estoque ilimitado' : `${item.stockAvailable ?? 0}/${item.stockTotal} em estoque`;
  }

  newItem(): void {
    if (!this.confirmDiscard()) return;
    this.openForm({
      id: null, kind: 'ITEM', name: '', description: '', price: 100, imageUrl: '', limitedStock: false,
      stockTotal: 10, allowMultiple: false, active: true, roleId: '', durationValue: 1, durationUnit: 'days'
    });
  }

  edit(item: StoreItem): void {
    if (!this.confirmDiscard()) return;
    const seconds = item.durationSeconds ?? 86400;
    const unit: DurationUnit = seconds % 86400 === 0 ? 'days' : seconds % 3600 === 0 ? 'hours' : 'minutes';
    this.openForm({
      id: item.id, kind: item.kind, name: item.name, description: item.description ?? '', price: item.price,
      imageUrl: item.imageUrl ?? '', limitedStock: item.stockTotal != null, stockTotal: item.stockTotal ?? 10,
      allowMultiple: item.allowMultiple, active: item.active, roleId: item.roleId ?? '',
      durationValue: Math.round(seconds / UNIT_SECONDS[unit]), durationUnit: unit
    });
  }

  cancel(): void {
    if (!this.confirmDiscard()) return;
    this.form = null;
    this.dirtyChange.emit(false);
  }

  formChanged(): void {
    this.formError = '';
    this.dirtyChange.emit(this.formDirty);
  }

  save(): void {
    const form = this.form;
    if (!form || this.saving) return;
    const request = this.request(form);
    const problem = this.validate(form, request);
    if (problem) {
      this.formError = problem;
      return;
    }
    const guildId = this.guildId;
    this.saving = true;
    this.formError = '';
    const call = form.id == null
      ? this.economy.createItem(guildId, request)
      : this.economy.updateItem(guildId, form.id, request);
    call.subscribe({
      next: saved => {
        this.saving = false;
        if (guildId !== this.guildId) return;
        this.upsert(saved);
        this.message = form.id == null ? `"${saved.name}" foi adicionado à loja.` : `"${saved.name}" foi atualizado.`;
        this.form = null;
        this.dirtyChange.emit(false);
      },
      error: error => {
        this.saving = false;
        this.formError = error?.error?.message || error?.error?.detail || 'Não foi possível salvar o item.';
      }
    });
  }

  toggleActive(item: StoreItem): void {
    const request: StoreItemRequest = {
      name: item.name, description: item.description, price: item.price, imageUrl: item.imageUrl,
      stockTotal: item.stockTotal, allowMultiple: item.allowMultiple, active: !item.active, kind: item.kind,
      roleId: item.roleId, durationSeconds: item.durationSeconds
    };
    this.run(item, this.economy.updateItem(this.guildId, item.id, request), saved => {
      this.upsert(saved);
      this.message = saved.active ? `"${saved.name}" voltou à venda.` : `"${saved.name}" foi pausado.`;
    });
  }

  archive(item: StoreItem): void {
    const owners = item.ownersCount
      ? ` ${item.ownersCount} ${item.ownersCount === 1 ? 'membro mantém' : 'membros mantêm'} o item no inventário.`
      : '';
    if (!window.confirm(`Remover "${item.name}" da loja?${owners}`)) return;
    this.run(item, this.economy.archiveItem(this.guildId, item.id), () => {
      this.items = this.items.filter(candidate => candidate.id !== item.id);
      this.message = `"${item.name}" foi removido da loja.`;
    });
  }

  load(): void {
    const guildId = this.guildId;
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.form = null;
    this.economy.listStore(guildId).subscribe({
      next: response => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.items = response.items;
        this.loading = false;
      },
      error: error => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.error = error?.error?.message || 'Não foi possível carregar a loja.';
        this.loading = false;
      }
    });
  }

  private run<T>(item: StoreItem, call: Observable<T>, done: (value: T) => void): void {
    this.busyItemId = item.id;
    this.message = '';
    this.error = '';
    call.subscribe({
      next: value => { this.busyItemId = null; done(value); },
      error: error => {
        this.busyItemId = null;
        this.error = error?.error?.message || error?.error?.detail || 'Não foi possível concluir a ação.';
      }
    });
  }

  private openForm(form: ItemForm): void {
    this.form = form;
    this.formSnapshot = JSON.stringify(form);
    this.formError = '';
    this.message = '';
    this.dirtyChange.emit(false);
  }

  private confirmDiscard(): boolean {
    return !this.formDirty || window.confirm('Descartar as alterações deste item?');
  }

  private upsert(saved: StoreItem): void {
    const index = this.items.findIndex(item => item.id === saved.id);
    this.items = index < 0 ? [...this.items, saved] : this.items.map(item => item.id === saved.id ? saved : item);
  }

  private request(form: ItemForm): StoreItemRequest {
    const role = form.kind === 'TEMPORARY_ROLE' || form.kind === 'EQUIPPABLE_ROLE';
    const stocked = form.kind === 'ITEM' || form.kind === 'EQUIPPABLE_ROLE';
    return {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price: Number(form.price),
      imageUrl: form.imageUrl.trim() || null,
      stockTotal: stocked && form.limitedStock ? Number(form.stockTotal) : null,
      allowMultiple: form.kind === 'EQUIPPABLE_ROLE' ? false : form.allowMultiple,
      active: form.active,
      kind: form.kind,
      roleId: role ? form.roleId || null : null,
      durationSeconds: form.kind === 'TEMPORARY_ROLE' ? Number(form.durationValue) * UNIT_SECONDS[form.durationUnit] : null
    };
  }

  private validate(form: ItemForm, request: StoreItemRequest): string | null {
    if (!request.name || request.name.length > 50) return 'Dê um nome de até 50 caracteres.';
    if ((request.description ?? '').length > 200) return 'A descrição deve ter até 200 caracteres.';
    if (!Number.isInteger(request.price) || request.price < 1) return 'O preço deve ser um número inteiro maior que zero.';
    if (request.imageUrl && !/^https:\/\/\S+$/.test(request.imageUrl)) return 'A imagem precisa ser um link https.';
    if ((form.kind === 'ITEM' || form.kind === 'EQUIPPABLE_ROLE') && form.limitedStock
      && !(Number.isInteger(request.stockTotal) && request.stockTotal! >= 1)) {
      return 'O estoque deve ser um número inteiro maior que zero.';
    }
    if (form.kind === 'EQUIPPABLE_ROLE' && !request.roleId) return 'Escolha o cargo que será vendido.';
    if (form.kind === 'TEMPORARY_ROLE') {
      if (!request.roleId) return 'Escolha o cargo que será vendido.';
      const seconds = request.durationSeconds ?? 0;
      if (!Number.isInteger(seconds) || seconds < 60 || seconds > 365 * 86400) return 'A duração deve ficar entre 1 minuto e 365 dias.';
    }
    return null;
  }
}
