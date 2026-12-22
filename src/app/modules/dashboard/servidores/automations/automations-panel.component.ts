import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { forkJoin, of } from 'rxjs';

import { GuildChannel, GuildResources, GuildRole } from '../../../../core/services/managed-servers.service';
import {
  ManagedServersAutomationsService,
  ThreadAutomations
} from '../../../../core/services/managed-servers-automations.service';

interface Draft { threads: ThreadAutomations; birthday: string; }

const THREAD_PARENT_TYPES = new Set(['text', 'news', 'forum']);
const MAX_ITEMS = 25;
/** Snowflakes in numeric order, like the API stores them. */
const byId = (a: string, b: string) => a.length - b.length || a.localeCompare(b);

/**
 * Settings that used to exist only as /admin commands: word → role mentions in
 * threads, author-only threads and the birthday message. One draft, one save.
 */
@Component({
  selector: 'app-automations-panel',
  standalone: false,
  templateUrl: './automations-panel.component.html',
  styleUrls: ['../economy/economy-shared.scss']
})
export class AutomationsPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() savingChange = new EventEmitter<boolean>();

  persisted?: Draft;
  draft?: Draft;
  defaultBirthday = '';
  loading = false;
  saving = false;
  error = '';
  saveMessage = '';
  newWord = '';
  newRoleId = '';
  private generation = 0;

  constructor(private readonly automations: ManagedServersAutomationsService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['guildId'] && this.guildId) this.load();
  }

  ngOnDestroy(): void {
    this.dirtyChange.emit(false);
    this.savingChange.emit(false);
  }

  get threadChannels(): GuildChannel[] {
    return (this.resources?.channels ?? []).filter(channel => THREAD_PARENT_TYPES.has(channel.type));
  }

  get roles(): GuildRole[] {
    return [...(this.resources?.roles ?? [])].filter(role => role.name !== '@everyone')
      .sort((a, b) => (b.position ?? 0) - (a.position ?? 0));
  }

  get dirty(): boolean {
    return !!this.persisted && !!this.draft && JSON.stringify(this.persisted) !== JSON.stringify(this.normalized(this.draft));
  }

  /** Mirrors the API rules; the API stays the authority. */
  get validationError(): string | null {
    const d = this.draft;
    if (!d) return null;
    const h = d.threads.hashtagMentions;
    if (h.enabled && (!h.channelIds.length || !h.mappings.length)) return 'Para ligar as menções, escolha ao menos um canal e uma palavra.';
    const o = d.threads.threadOwnerOnly;
    if (o.enabled && !o.forumChannelIds.length) return 'Para ligar a restrição, escolha ao menos um fórum ou canal.';
    const birthday = d.birthday.trim();
    if (birthday && !birthday.includes('{users}')) return 'Inclua {users} na mensagem de aniversário, onde os nomes devem aparecer.';
    if (birthday.length > 1000) return 'A mensagem de aniversário pode ter até 1000 caracteres.';
    return null;
  }

  get canSave(): boolean { return this.dirty && !this.saving && !this.validationError; }

  get birthdayPreview(): string {
    return (this.draft?.birthday.trim() || this.defaultBirthday).replace('{users}', '@Ana e @Leo');
  }

  roleName(roleId: string | null): string {
    return this.resources?.roles.find(role => role.id === roleId)?.name ?? 'cargo removido';
  }

  toggleChannel(list: string[], id: string): void {
    const index = list.indexOf(id);
    if (index >= 0) list.splice(index, 1);
    else if (list.length < MAX_ITEMS) list.push(id);
    this.changed();
  }

  addMapping(): void {
    const mappings = this.draft?.threads.hashtagMentions.mappings;
    const word = this.normalizeWord(this.newWord);
    if (!mappings || !word || !this.newRoleId || mappings.length >= MAX_ITEMS) return;
    if (mappings.some(mapping => mapping.hashtag.toLowerCase() === word.toLowerCase())) {
      this.error = `A palavra ${word} já está na lista.`;
      return;
    }
    mappings.push({ hashtag: word, roleId: this.newRoleId });
    this.newWord = '';
    this.newRoleId = '';
    this.changed();
  }

  removeMapping(index: number): void {
    this.draft?.threads.hashtagMentions.mappings.splice(index, 1);
    this.changed();
  }

  changed(): void {
    this.error = '';
    this.saveMessage = '';
    this.dirtyChange.emit(this.dirty);
  }

  reset(): void {
    if (!this.persisted || this.saving) return;
    this.draft = structuredClone(this.persisted);
    this.changed();
  }

  save(): void {
    if (!this.draft || !this.persisted || !this.canSave) return;
    const guildId = this.guildId;
    const next = this.normalized(this.draft);
    const threadsChanged = JSON.stringify(next.threads) !== JSON.stringify(this.persisted.threads);
    const birthdayChanged = next.birthday !== this.persisted.birthday;
    this.saving = true;
    this.savingChange.emit(true);
    forkJoin({
      threads: threadsChanged ? this.automations.updateThreads(guildId, next.threads) : of(this.persisted.threads),
      birthday: birthdayChanged ? this.automations.updateBirthdayMessage(guildId, next.birthday || null) : of(null)
    }).subscribe({
      next: ({ threads, birthday }) => {
        if (guildId !== this.guildId) return this.finishSave();
        const saved = this.normalized({ threads, birthday: birthday ? (birthday.message ?? '') : next.birthday });
        this.persisted = structuredClone(saved);
        this.draft = structuredClone(saved);
        this.saveMessage = 'Automações salvas. O Coddy já usa as novas regras.';
        this.finishSave();
        this.dirtyChange.emit(false);
      },
      error: error => {
        if (guildId === this.guildId) this.error = error?.error?.message || error?.error?.detail || 'Não foi possível salvar as automações.';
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
    this.persisted = this.draft = undefined;
    this.dirtyChange.emit(false);
    forkJoin({
      threads: this.automations.getThreads(guildId),
      birthday: this.automations.getBirthdayMessage(guildId)
    }).subscribe({
      next: ({ threads, birthday }) => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.defaultBirthday = birthday.defaultMessage;
        this.persisted = this.normalized({ threads, birthday: birthday.message ?? '' });
        this.draft = structuredClone(this.persisted);
        this.loading = false;
      },
      error: () => {
        if (guildId !== this.guildId || generation !== this.generation) return;
        this.error = 'Não foi possível carregar as automações deste servidor.';
        this.loading = false;
      }
    });
  }

  private normalizeWord(value: string): string {
    const word = value.trim().replace(/\s+/g, '');
    if (!word) return '';
    return (word.startsWith('#') ? word : '#' + word).slice(0, 50);
  }

  private normalized(draft: Draft): Draft {
    const h = draft.threads.hashtagMentions;
    return {
      threads: {
        hashtagMentions: { ...h, authorRoleId: h.authorRoleId || null, channelIds: [...h.channelIds].sort(byId), mappings: h.mappings.map(m => ({ ...m })) },
        threadOwnerOnly: { ...draft.threads.threadOwnerOnly, forumChannelIds: [...draft.threads.threadOwnerOnly.forumChannelIds].sort(byId) }
      },
      birthday: draft.birthday.trim()
    };
  }

  private finishSave(): void {
    this.saving = false;
    this.savingChange.emit(false);
  }
}
