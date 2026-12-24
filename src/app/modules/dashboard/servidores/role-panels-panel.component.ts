import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Subscription, timer } from 'rxjs';

import { GuildChannel, GuildResources, GuildRole } from '../../../core/services/managed-servers.service';
import { RolePanel, RolePanelRequest, RolePanelsService, RolePanelStyle } from '../../../core/services/role-panels.service';

type ChoiceMode = 'many' | 'one' | 'limit';

interface OptionDraft { roleId: string; label: string; description: string; emoji: string; }

interface PanelDraft {
  id: number | null;
  published: boolean;
  channelId: string;
  title: string;
  description: string;
  style: RolePanelStyle;
  choice: ChoiceMode;
  limit: number;
  requireRole: boolean;
  requiredRoleId: string;
  requireLevel: boolean;
  requiredMinLevel: number;
  options: OptionDraft[];
}

const MAX_OPTIONS = 25;

/** Panels with buttons or a select menu where members pick their own roles. */
@Component({
  selector: 'app-role-panels-panel',
  standalone: false,
  templateUrl: './role-panels-panel.component.html',
  styleUrl: './automation-shared.scss'
})
export class RolePanelsPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Output() dirtyChange = new EventEmitter<boolean>();

  panels: RolePanel[] = [];
  loading = false;
  loadError = '';
  form: PanelDraft | null = null;
  formError = '';
  message = '';
  saving = false;
  addRoleId = '';
  private refresh?: Subscription;
  private polls = 0;

  constructor(private readonly service: RolePanelsService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) {
      this.form = null;
      this.message = '';
      this.load();
    }
  }

  ngOnDestroy(): void {
    this.refresh?.unsubscribe();
  }

  get textChannels(): GuildChannel[] {
    return (this.resources?.channels ?? []).filter(channel => channel.type === 'text' || channel.type === 'news');
  }

  /** Roles Coddy can give and the person editing may hand out (same rule as the store). */
  get grantableRoles(): GuildRole[] {
    return [...(this.resources?.roles ?? [])]
      .filter(role => role.id !== this.guildId && !role.managed && role.editableByBot
        && role.sensitive === false && role.editableByActor !== false)
      .sort((a, b) => b.position - a.position);
  }

  /** Not yet in the panel being edited. */
  get addableRoles(): GuildRole[] {
    const used = new Set(this.form?.options.map(option => option.roleId) ?? []);
    return this.grantableRoles.filter(role => !used.has(role.id));
  }

  get requirementRoles(): GuildRole[] {
    return [...(this.resources?.roles ?? [])].filter(role => role.id !== this.guildId)
      .sort((a, b) => b.position - a.position);
  }

  get canManageRoles(): boolean {
    return this.resources?.botCapabilities?.canManageRoles !== false;
  }

  roleName(id: string | null): string {
    if (!id) return '';
    return this.resources?.roles.find(role => role.id === id)?.name ?? 'Cargo removido';
  }

  channelName(id: string): string {
    const channel = this.resources?.channels.find(candidate => candidate.id === id);
    return channel ? `#${channel.name}` : 'Canal removido';
  }

  /** Coddy's error codes come without a final period. */
  sentence(text: string): string {
    const trimmed = text.trim();
    return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
  }

  requirementText(panel: RolePanel): string {
    const parts: string[] = [];
    if (panel.requiredRoleId) {
      const current = this.resources?.roles.find(role => role.id === panel.requiredRoleId)?.name;
      parts.push(current ?? panel.requiredRoleName ?? 'cargo removido');
    }
    if (panel.requiredMinLevel) parts.push(`nível ${panel.requiredMinLevel}`);
    return parts.join(' e ');
  }

  choiceText(panel: { maxChoices: number | null; options: unknown[] }): string {
    if (panel.maxChoices === 1) return 'Só um por pessoa';
    if (panel.maxChoices && panel.maxChoices < panel.options.length) return `Até ${panel.maxChoices} por pessoa`;
    return 'Quantos quiser';
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.service.list(this.guildId).subscribe({
      next: panels => {
        this.loading = false;
        this.setPanels(panels);
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Não foi possível carregar os painéis.';
      }
    });
  }

  newPanel(): void {
    this.message = '';
    this.formError = '';
    this.addRoleId = '';
    this.form = {
      id: null, published: false, channelId: '', title: '', description: '', style: 'BUTTONS', choice: 'many',
      limit: 2, requireRole: false, requiredRoleId: '', requireLevel: false, requiredMinLevel: 5, options: []
    };
    this.dirtyChange.emit(true);
  }

  edit(panel: RolePanel): void {
    this.message = '';
    this.formError = '';
    this.addRoleId = '';
    const choice: ChoiceMode = panel.maxChoices === 1 ? 'one' : panel.maxChoices ? 'limit' : 'many';
    this.form = {
      id: panel.id, published: !!panel.messageId, channelId: panel.channelId, title: panel.title,
      description: panel.description ?? '', style: panel.style, choice, limit: panel.maxChoices ?? 2,
      requireRole: !!panel.requiredRoleId, requiredRoleId: panel.requiredRoleId ?? '',
      requireLevel: panel.requiredMinLevel != null, requiredMinLevel: panel.requiredMinLevel ?? 5,
      options: panel.options.map(option => ({
        roleId: option.roleId, label: option.label, description: option.description ?? '', emoji: option.emoji ?? ''
      }))
    };
    this.dirtyChange.emit(true);
  }

  cancel(): void {
    this.form = null;
    this.formError = '';
    this.dirtyChange.emit(false);
  }

  addOption(): void {
    if (!this.form || !this.addRoleId || this.form.options.length >= MAX_OPTIONS) return;
    this.form.options.push({ roleId: this.addRoleId, label: this.roleName(this.addRoleId), description: '', emoji: '' });
    this.addRoleId = '';
  }

  removeOption(index: number): void {
    this.form?.options.splice(index, 1);
  }

  move(index: number, delta: number): void {
    const options = this.form?.options;
    const target = index + delta;
    if (!options || target < 0 || target >= options.length) return;
    [options[index], options[target]] = [options[target], options[index]];
  }

  request(form: PanelDraft): RolePanelRequest {
    return {
      channelId: form.channelId,
      title: form.title.trim(),
      description: form.description.trim() || null,
      style: form.style,
      maxChoices: form.choice === 'one' ? 1 : form.choice === 'limit' ? Number(form.limit) : null,
      requiredRoleId: form.requireRole ? form.requiredRoleId || null : null,
      requiredMinLevel: form.requireLevel ? Number(form.requiredMinLevel) : null,
      options: form.options.map(option => ({
        roleId: option.roleId,
        label: option.label.trim() || null,
        description: form.style === 'SELECT' ? option.description.trim() || null : null,
        emoji: option.emoji.trim() || null
      }))
    };
  }

  validate(form: PanelDraft): string {
    if (!form.title.trim()) return 'Dê um título ao painel.';
    if (!form.channelId) return 'Escolha o canal onde o painel vai aparecer.';
    if (!form.options.length) return 'Adicione pelo menos um cargo.';
    if (form.choice === 'limit') {
      const limit = Number(form.limit);
      if (!Number.isInteger(limit) || limit < 1 || limit > form.options.length) {
        return `O limite deve ficar entre 1 e ${form.options.length}.`;
      }
    }
    if (form.requireRole && !form.requiredRoleId) return 'Escolha o cargo exigido.';
    if (form.requireRole && form.options.some(option => option.roleId === form.requiredRoleId)) {
      return 'O cargo exigido não pode ser uma das opções do painel.';
    }
    if (form.requireLevel) {
      const level = Number(form.requiredMinLevel);
      if (!Number.isInteger(level) || level < 1 || level > 1000) return 'O nível mínimo deve ficar entre 1 e 1000.';
    }
    return '';
  }

  save(): void {
    const form = this.form;
    if (!form || this.saving) return;
    this.formError = this.validate(form);
    if (this.formError) return;
    this.saving = true;
    const request = this.request(form);
    const call = form.id == null ? this.service.create(this.guildId, request) : this.service.update(this.guildId, form.id, request);
    call.subscribe({
      next: saved => {
        this.saving = false;
        this.message = form.id == null
          ? `"${saved.title}" foi criado. O Coddy publica em ${this.channelName(saved.channelId)} em alguns segundos.`
          : `"${saved.title}" foi atualizado. O Coddy atualiza a mensagem em alguns segundos.`;
        this.form = null;
        this.dirtyChange.emit(false);
        this.setPanels([...this.panels.filter(panel => panel.id !== saved.id), saved].sort((a, b) => a.id - b.id));
      },
      error: error => {
        this.saving = false;
        this.formError = error?.error?.message || error?.error?.detail || 'Não foi possível salvar o painel.';
      }
    });
  }

  republish(panel: RolePanel): void {
    this.service.republish(this.guildId, panel.id).subscribe({
      next: saved => this.setPanels(this.panels.map(current => current.id === saved.id ? saved : current)),
      error: () => { this.message = 'Não foi possível pedir a publicação agora.'; }
    });
  }

  remove(panel: RolePanel): void {
    if (!confirm(`Remover o painel "${panel.title}"? O Coddy apaga a mensagem; ninguém perde os cargos que já escolheu.`)) return;
    this.service.remove(this.guildId, panel.id).subscribe({
      next: () => {
        this.message = `"${panel.title}" foi removido.`;
        this.setPanels(this.panels.filter(current => current.id !== panel.id));
      },
      error: () => { this.message = 'Não foi possível remover o painel agora.'; }
    });
  }

  /** While Coddy is publishing, check back a few times so the status settles on its own. */
  private setPanels(panels: RolePanel[]): void {
    this.panels = panels;
    this.refresh?.unsubscribe();
    if (panels.some(panel => panel.status === 'PENDING') && this.polls < 8) {
      this.polls++;
      this.refresh = timer(5000).subscribe(() => this.service.list(this.guildId).subscribe({
        next: fresh => this.setPanels(fresh),
        error: () => undefined
      }));
    } else if (!panels.some(panel => panel.status === 'PENDING')) {
      this.polls = 0;
    }
  }
}
