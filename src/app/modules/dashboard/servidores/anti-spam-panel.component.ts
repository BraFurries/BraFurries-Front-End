import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';

import { AntiSpam, AntiSpamIncident, AntiSpamKind, AntiSpamService, AntiSpamSettings } from '../../../core/services/anti-spam.service';
import { GuildResources, GuildRole } from '../../../core/services/managed-servers.service';

const TIMEOUT_PRESETS: ReadonlyArray<{ minutes: number; label: string }> = [
  { minutes: 1, label: '1 minuto' },
  { minutes: 5, label: '5 minutos' },
  { minutes: 10, label: '10 minutos' },
  { minutes: 30, label: '30 minutos' },
  { minutes: 60, label: '1 hora' },
  { minutes: 360, label: '6 horas' },
  { minutes: 1440, label: '1 dia' },
  { minutes: 10080, label: '7 dias' }
];

const KIND_LABELS: Record<AntiSpamKind, string> = {
  FLOOD: 'Flood',
  REPEAT: 'Mensagem repetida',
  MENTIONS: 'Menções em massa',
  INVITE: 'Convite de outro servidor'
};

/** Anti-spam settings and recent incidents. Coddy applies changes within about a minute. */
@Component({
  selector: 'app-anti-spam-panel',
  standalone: false,
  templateUrl: './anti-spam-panel.component.html',
  styleUrl: './automation-shared.scss'
})
export class AntiSpamPanelComponent implements OnChanges {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Output() dirtyChange = new EventEmitter<boolean>();

  data: AntiSpam | null = null;
  draft: AntiSpamSettings | null = null;
  loading = false;
  loadError = '';
  saving = false;
  saveError = '';
  message = '';
  addRoleId = '';
  addChannelId = '';
  inviteInput = '';
  readonly kindLabels = KIND_LABELS;
  private saved = '';
  private wasDirty = false;

  constructor(private readonly service: AntiSpamService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) this.load();
  }

  load(): void {
    this.loading = true;
    this.loadError = '';
    this.service.get(this.guildId).subscribe({
      next: data => { this.apply(data); this.loading = false; },
      error: () => { this.loadError = 'Não foi possível carregar o anti-spam.'; this.loading = false; }
    });
  }

  private apply(data: AntiSpam): void {
    this.data = data;
    this.draft = structuredClone(data.settings);
    this.saved = JSON.stringify(this.draft);
    this.changed();
  }

  get dirty(): boolean {
    return !!this.draft && JSON.stringify(this.draft) !== this.saved;
  }

  /** Called after every edit so the page knows about unsaved changes. */
  changed(): void {
    const dirty = this.dirty;
    if (dirty !== this.wasDirty) {
      this.wasDirty = dirty;
      this.dirtyChange.emit(dirty);
    }
    if (dirty) this.message = '';
  }

  get noDetection(): boolean {
    const d = this.draft;
    return !!d && !d.floodEnabled && !d.repeatEnabled && !d.mentionsEnabled && !d.invitesEnabled;
  }

  get timeoutOptions(): ReadonlyArray<{ minutes: number; label: string }> {
    const current = this.draft?.timeoutMinutes;
    if (current == null || TIMEOUT_PRESETS.some(option => option.minutes === current)) return TIMEOUT_PRESETS;
    return [...TIMEOUT_PRESETS, { minutes: current, label: this.duration(current) }]
      .sort((a, b) => a.minutes - b.minutes);
  }

  get roles(): GuildRole[] {
    const taken = new Set(this.draft?.exemptRoleIds ?? []);
    return [...(this.resources?.roles ?? [])]
      .filter(role => role.id !== this.guildId && !role.managed && !taken.has(role.id))
      .sort((a, b) => b.position - a.position);
  }

  /** Categories first, then text channels (exempting a category covers its channels). */
  get places(): { id: string; label: string }[] {
    const taken = new Set(this.draft?.exemptChannelIds ?? []);
    const categories = (this.resources?.categories ?? []).map(category => ({ id: category.id, label: '📁 ' + category.name }));
    const channels = (this.resources?.channels ?? [])
      .filter(channel => ['text', 'news', 'forum', 'voice', 'stage_voice'].includes(channel.type))
      .map(channel => ({ id: channel.id, label: '#' + channel.name }));
    return [...categories, ...channels].filter(place => !taken.has(place.id));
  }

  roleName(id: string): string {
    return this.resources?.roles.find(role => role.id === id)?.name ?? 'Cargo removido';
  }

  placeName(id: string): string {
    const category = this.resources?.categories?.find(item => item.id === id);
    if (category) return '📁 ' + category.name;
    const channel = this.resources?.channels.find(item => item.id === id);
    return channel ? '#' + channel.name : 'Canal removido';
  }

  addRole(): void {
    if (!this.draft || !this.addRoleId) return;
    this.draft.exemptRoleIds = [...this.draft.exemptRoleIds, this.addRoleId];
    this.addRoleId = '';
    this.changed();
  }

  addPlace(): void {
    if (!this.draft || !this.addChannelId) return;
    this.draft.exemptChannelIds = [...this.draft.exemptChannelIds, this.addChannelId];
    this.addChannelId = '';
    this.changed();
  }

  remove(list: 'exemptRoleIds' | 'exemptChannelIds' | 'allowedInvites', value: string): void {
    if (!this.draft) return;
    this.draft[list] = this.draft[list].filter(item => item !== value);
    this.changed();
  }

  /** Accepts the pasted link or the bare code; the API checks it again. */
  addInvite(): void {
    if (!this.draft) return;
    const raw = this.inviteInput.trim();
    const match = raw.match(/^(?:https?:\/\/)?(?:www\.)?(?:discord\.gg|discord(?:app)?\.com\/invite)\/([A-Za-z0-9-]+)\/?$/i);
    const code = match ? match[1] : raw;
    if (!/^[A-Za-z0-9-]{2,32}$/.test(code)) {
      this.saveError = 'Cole um convite do Discord, como discord.gg/brafurries.';
      return;
    }
    this.saveError = '';
    if (!this.draft.allowedInvites.includes(code)) this.draft.allowedInvites = [...this.draft.allowedInvites, code];
    this.inviteInput = '';
    this.changed();
  }

  discard(): void {
    if (!this.data) return;
    this.saveError = '';
    this.apply(this.data);
  }

  save(): void {
    if (!this.draft || this.saving) return;
    this.saving = true;
    this.saveError = '';
    this.service.update(this.guildId, this.draft).subscribe({
      next: data => {
        this.saving = false;
        this.apply(data);
        this.message = data.settings.enabled
          ? 'Salvo. O Coddy passa a usar a nova configuração em até 1 minuto.'
          : 'Salvo. O anti-spam está desligado.';
      },
      error: error => {
        this.saving = false;
        this.saveError = error?.error?.message || error?.error?.detail || 'Não foi possível salvar o anti-spam.';
      }
    });
  }

  duration(minutes: number): string {
    if (minutes % 1440 === 0) return minutes === 1440 ? '1 dia' : `${minutes / 1440} dias`;
    if (minutes % 60 === 0) return minutes === 60 ? '1 hora' : `${minutes / 60} horas`;
    return minutes === 1 ? '1 minuto' : `${minutes} minutos`;
  }

  outcome(incident: AntiSpamIncident): string {
    const deleted = incident.deletedCount === 1 ? '1 mensagem apagada' : `${incident.deletedCount} mensagens apagadas`;
    return incident.timeoutMinutes != null
      ? `${deleted} · castigo de ${this.duration(incident.timeoutMinutes)}`
      : `${deleted} · sem castigo`;
  }
}
