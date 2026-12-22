import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Observable, of, switchMap } from 'rxjs';

import { GuildForm, GuildFormsService } from '../../../core/services/guild-forms.service';
import { GuildResources } from '../../../core/services/managed-servers.service';
import { FormSave } from './guild-form-editor.component';
import { FORM_TEMPLATES, FormTemplate } from './guild-form-templates';
import { formatSaoPaulo } from './sao-paulo-time';

/** Configurable Discord forms: list, editor and responses. Portaria has its own section. */
@Component({
  selector: 'app-guild-forms-panel',
  standalone: false,
  templateUrl: './guild-forms-panel.component.html',
  styleUrl: './automation-shared.scss'
})
export class GuildFormsPanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Output() dirtyChange = new EventEmitter<boolean>();
  @Output() savingChange = new EventEmitter<boolean>();

  readonly format = formatSaoPaulo;
  readonly templates = FORM_TEMPLATES;
  forms?: GuildForm[];
  choosing = false;
  editing: { form: GuildForm | null; template?: FormTemplate } | null = null;
  reading: GuildForm | null = null;
  confirming: { id: number; action: 'close' | 'delete' } | null = null;
  loading = false;
  busy = false;
  error = '';
  success = '';
  private generation = 0;

  constructor(private readonly service: GuildFormsService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['guildId'] || !this.guildId) return;
    this.forms = undefined;
    this.reading = null;
    this.success = '';
    this.busy = false;
    this.closeEditor();
    this.load();
  }

  ngOnDestroy(): void {
    this.generation++;
    this.dirtyChange.emit(false);
    this.savingChange.emit(false);
  }

  load(): void {
    const generation = ++this.generation;
    this.loading = true;
    this.error = '';
    this.confirming = null;
    this.service.list(this.guildId).subscribe({
      next: forms => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.forms = forms;
      },
      error: error => {
        if (generation !== this.generation) return;
        this.loading = false;
        this.error = this.messageOf(error, 'Não foi possível carregar os formulários.');
      }
    });
  }

  edit(form: GuildForm | null, template?: FormTemplate): void {
    this.choosing = false;
    this.success = '';
    this.error = '';
    this.editing = { form, template };
  }

  closeEditor(): void {
    this.choosing = false;
    this.editing = null;
    this.confirming = null;
    this.dirtyChange.emit(false);
  }

  edited(): void {
    this.error = '';
    this.dirtyChange.emit(true);
  }

  save({ request, publish }: FormSave): void {
    const id = this.editing?.form?.id ?? null;
    let saved: GuildForm | undefined;
    this.run(this.service.save(this.guildId, id, request).pipe(switchMap(form => {
      saved = form;
      return publish ? this.service.change(this.guildId, form.id, 'publish') : of(form);
    })), () => {
      this.closeEditor();
      return publish ? `Formulário publicado em #${saved!.channelName}.` : 'Formulário salvo.';
    }, () => {
      // Saved but not published: the draft exists, so a new attempt must not create another.
      if (saved) this.closeEditor();
      return saved ? 'O formulário foi salvo, mas não publicado: ' : '';
    });
  }

  publish(form: GuildForm): void {
    this.run(this.service.change(this.guildId, form.id, 'publish'), () => `Formulário publicado em #${form.channelName}.`);
  }

  confirm(form: GuildForm): void {
    const action = this.confirming?.action;
    this.confirming = null;
    if (action === 'close') {
      this.run(this.service.change(this.guildId, form.id, 'close'), () => `${form.title} encerrado.`);
    } else if (action === 'delete') {
      this.run(this.service.delete(this.guildId, form.id), () => `${form.title} excluído.`);
    }
  }

  closeResponses(): void {
    this.reading = null;
    this.load();
  }

  status(form: GuildForm): string {
    return { DRAFT: 'Rascunho', PUBLISHING: 'Publicando', OPEN: 'Aberto', CLOSED: 'Encerrado' }[form.status];
  }

  rules(form: GuildForm): string {
    const items = [`${form.questions.length} ${form.questions.length === 1 ? 'pergunta' : 'perguntas'}`];
    if (form.review) items.push('com análise');
    if (form.requiredRoleName) items.push(`exige ${form.requiredRoleName}`);
    if (form.submitLimit === 'ONCE') items.push('uma vez por pessoa');
    if (form.submitLimit === 'COOLDOWN') items.push(`a cada ${form.cooldownHours} h por pessoa`);
    if (form.closesAt) items.push(`até ${this.format(form.closesAt)}`);
    return items.join(' · ');
  }

  url(form: GuildForm): string {
    return `https://discord.com/channels/${this.guildId}/${form.channelId}/${form.messageId}`;
  }

  private run(request: Observable<unknown>, done: () => string, failed: () => string = () => ''): void {
    if (this.busy) return;
    const generation = ++this.generation;
    this.loading = false;
    this.busy = true;
    this.error = '';
    this.success = '';
    this.savingChange.emit(true);
    const finish = (show: () => void) => {
      const settled = () => {
        if (generation !== this.generation) return;
        this.busy = false;
        this.savingChange.emit(false);
        show();
      };
      this.service.list(this.guildId).subscribe({
        next: forms => { if (generation === this.generation) this.forms = forms; settled(); }, error: settled
      });
    };
    request.subscribe({
      next: () => {
        if (generation !== this.generation) return;
        const message = done();
        finish(() => this.success = message);
      },
      error: error => {
        if (generation !== this.generation) return;
        const message = failed() + this.messageOf(error, 'Não foi possível concluir. Atualize a lista antes de tentar de novo.');
        finish(() => this.error = message);
      }
    });
  }

  private messageOf(error: { error?: { message?: string; detail?: string } } | null, fallback: string): string {
    return error?.error?.message || error?.error?.detail || fallback;
  }
}
