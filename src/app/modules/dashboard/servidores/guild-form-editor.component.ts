import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';

import { FormQuestion, GuildForm, GuildFormRequest } from '../../../core/services/guild-forms.service';
import { GuildChannel, GuildResources, GuildRole } from '../../../core/services/managed-servers.service';
import { FormTemplate, emptyQuestion } from './guild-form-templates';
import { saoPauloInput } from './sao-paulo-time';

/** Options are edited as one line each. */
interface QuestionDraft extends Omit<FormQuestion, 'options'> { optionLines: string; }

export interface FormSave { request: GuildFormRequest; publish: boolean; }

@Component({
  selector: 'app-guild-form-editor',
  standalone: false,
  templateUrl: './guild-form-editor.component.html',
  styleUrl: './automation-shared.scss'
})
export class GuildFormEditorComponent implements OnInit {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  @Input() form: GuildForm | null = null;
  @Input() template?: FormTemplate;
  @Input() busy = false;
  @Output() edited = new EventEmitter<void>();
  @Output() save = new EventEmitter<FormSave>();
  @Output() discard = new EventEmitter<void>();

  readonly maxQuestions = 5;
  draft!: Omit<GuildFormRequest, 'questions'>;
  questions: QuestionDraft[] = [];

  ngOnInit(): void {
    const source = this.form ?? this.template?.form;
    this.draft = {
      title: source?.title ?? '', description: source?.description ?? '', buttonLabel: source?.buttonLabel ?? 'Responder',
      review: source?.review ?? false, channelId: this.form?.channelId ?? '', responsesChannelId: this.form?.responsesChannelId ?? null,
      notifyDecision: this.form?.notifyDecision ?? true, approvedRoleId: this.form?.approvedRoleId ?? null,
      requiredRoleId: this.form?.requiredRoleId ?? null, submitLimit: this.form?.submitLimit ?? 'NONE',
      cooldownHours: this.form?.cooldownHours ?? 24, closesAt: this.form?.closesAt ? saoPauloInput(new Date(this.form.closesAt)) : null
    };
    this.questions = (source?.questions ?? [emptyQuestion()]).map(({ options, ...question }) => ({
      ...question, optionLines: (options ?? []).join('\n')
    }));
  }

  get channels(): GuildChannel[] {
    return (this.resources?.channels ?? []).filter(channel => channel.type === 'text' || channel.type === 'news');
  }

  get roles(): GuildRole[] {
    return (this.resources?.roles ?? []).filter(role => role.id !== this.guildId).sort((a, b) => b.position - a.position);
  }

  /** Same rule as the store: Coddy can grant it, no admin permissions, below the person editing. The current one stays listed. */
  get grantableRoles(): GuildRole[] {
    return this.roles.filter(role => role.id === this.form?.approvedRoleId || (!!this.resources?.botCapabilities.canManageRoles
      && !role.managed && role.editableByBot && role.sensitive === false && role.editableByActor !== false));
  }

  /** The API stays the authority; this only explains what is missing before sending. */
  get validationError(): string {
    const draft = this.draft;
    if (!draft.title.trim()) return 'Dê um título ao formulário.';
    if (!draft.channelId) return 'Escolha o canal onde o formulário será publicado.';
    if (!draft.buttonLabel.trim()) return 'Escreva o texto do botão.';
    for (const [index, question] of this.questions.entries()) {
      if (!question.label.trim()) return `Escreva a pergunta ${index + 1}.`;
      if (question.type !== 'CHOICE') continue;
      const options = this.optionsOf(question);
      if (options.length < 2 || options.length > 25) return `A pergunta ${index + 1} precisa de 2 a 25 opções.`;
      if (new Set(options).size !== options.length) return `A pergunta ${index + 1} tem opções repetidas.`;
      if (options.some(option => option.length > 100)) return `As opções da pergunta ${index + 1} podem ter até 100 caracteres.`;
      if (!this.between(question.maxChoices, 1, options.length)) return `Na pergunta ${index + 1}, escolha um máximo de 1 a ${options.length}.`;
    }
    if (draft.submitLimit === 'COOLDOWN' && !this.between(draft.cooldownHours, 1, 8760)) return 'O intervalo pode ser de 1 a 8760 horas.';
    if (draft.closesAt && draft.closesAt <= saoPauloInput(new Date())
      && draft.closesAt !== (this.form?.closesAt ? saoPauloInput(new Date(this.form.closesAt)) : null)) {
      return 'Escolha uma data de encerramento no futuro.';
    }
    return '';
  }

  add(): void {
    this.questions.push({ ...emptyQuestion(), optionLines: '' });
    this.edited.emit();
  }

  remove(index: number): void {
    this.questions.splice(index, 1);
    this.edited.emit();
  }

  move(index: number, step: -1 | 1): void {
    const [question] = this.questions.splice(index, 1);
    this.questions.splice(index + step, 0, question);
    this.edited.emit();
  }

  typeChanged(question: QuestionDraft): void {
    question.maxChoices = question.type === 'CHOICE' ? question.maxChoices ?? 1 : null;
  }

  submit(publish: boolean): void {
    if (this.busy || this.validationError) return;
    const draft = this.draft;
    this.save.emit({
      publish,
      request: {
        ...draft, title: draft.title.trim(), description: draft.description?.trim() || null, buttonLabel: draft.buttonLabel.trim(),
        notifyDecision: draft.review && draft.notifyDecision, approvedRoleId: draft.review ? draft.approvedRoleId : null,
        cooldownHours: draft.submitLimit === 'COOLDOWN' ? draft.cooldownHours : null, closesAt: draft.closesAt || null,
        questions: this.questions.map(({ optionLines: _, ...question }, index) => ({
          ...question, label: question.label.trim(), hint: question.hint?.trim() || null,
          options: question.type === 'CHOICE' ? this.optionsOf(this.questions[index]) : null
        }))
      }
    });
  }

  private optionsOf(question: QuestionDraft): string[] {
    return question.optionLines.split('\n').map(line => line.trim()).filter(Boolean);
  }

  private between(value: number | null, min: number, max: number): boolean {
    return value !== null && Number.isInteger(value) && value >= min && value <= max;
  }
}
