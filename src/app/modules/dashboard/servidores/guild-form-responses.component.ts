import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Observable, Subscription } from 'rxjs';

import { FormQuestion, FormResponse, FormResponseStatus, GuildForm, GuildFormsService } from '../../../core/services/guild-forms.service';
import { formatSaoPaulo } from './sao-paulo-time';

@Component({
  selector: 'app-guild-form-responses',
  standalone: false,
  templateUrl: './guild-form-responses.component.html',
  styleUrl: './automation-shared.scss'
})
export class GuildFormResponsesComponent implements OnInit, OnDestroy {
  @Input() guildId = '';
  @Input() form!: GuildForm;
  @Output() back = new EventEmitter<void>();
  @Output() savingChange = new EventEmitter<boolean>();

  readonly format = formatSaoPaulo;
  filter: FormResponseStatus | '' = '';
  responses: FormResponse[] = [];
  next: number | null = null;
  loading = false;
  busy = false;
  error = '';
  deciding: { id: number; approve: boolean; reason: string } | null = null;
  private request?: Subscription;

  constructor(private readonly service: GuildFormsService) {}

  ngOnInit(): void {
    if (this.form.pendingCount) this.filter = 'PENDING';
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
    if (this.busy) this.savingChange.emit(false);
  }

  get filters(): { value: FormResponseStatus | ''; label: string }[] {
    return [{ value: '', label: 'Todas' }, { value: 'PENDING', label: 'Aguardando' }, { value: 'APPROVED', label: 'Aprovadas' },
      { value: 'REJECTED', label: 'Recusadas' }];
  }

  load(more = false): void {
    this.request?.unsubscribe();
    this.loading = true;
    this.error = '';
    if (!more) { this.responses = []; this.next = null; this.deciding = null; }
    this.request = this.service.responses(this.guildId, this.form.id, this.filter, more ? this.next : null).subscribe({
      next: page => { this.loading = false; this.responses = [...this.responses, ...page.responses]; this.next = page.next; },
      error: error => { this.loading = false; this.error = this.messageOf(error, 'Não foi possível carregar as respostas.'); }
    });
  }

  decide(): void {
    const target = this.deciding;
    if (target) this.run(this.service.decide(this.guildId, this.form.id, target.id, target.approve, target.reason.trim()));
  }

  retryRole(response: FormResponse): void {
    this.run(this.service.retryRole(this.guildId, this.form.id, response.id));
  }

  answer(response: FormResponse, question: FormQuestion): string {
    return (response.answers[question.id ?? ''] ?? []).join(', ') || 'Não respondida';
  }

  status(response: FormResponse): string {
    return { RECEIVED: 'Recebida', PENDING: 'Aguardando', APPROVED: 'Aprovada', REJECTED: 'Recusada' }[response.status];
  }

  private run(request: Observable<FormResponse>): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    this.savingChange.emit(true);
    const settled = () => { this.busy = false; this.savingChange.emit(false); };
    this.request = request.subscribe({
      // The response stays where it is, even outside the filter, so the result can be read.
      next: updated => {
        settled();
        this.deciding = null;
        this.responses = this.responses.map(item => item.id === updated.id ? updated : item);
      },
      error: error => { settled(); this.error = this.messageOf(error, 'Não foi possível salvar. Atualize antes de tentar de novo.'); }
    });
  }

  private messageOf(error: { error?: { message?: string; detail?: string } } | null, fallback: string): string {
    return error?.error?.message || error?.error?.detail || fallback;
  }
}
