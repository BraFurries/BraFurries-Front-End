import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { FormResponse, GuildForm, GuildFormsService } from '../../../core/services/guild-forms.service';
import { GuildFormEditorComponent } from './guild-form-editor.component';
import { GuildFormResponsesComponent } from './guild-form-responses.component';
import { GuildFormsPanelComponent } from './guild-forms-panel.component';

describe('GuildFormsPanelComponent', () => {
  const question = { id: 'q1', type: 'SHORT' as const, label: 'Nome', hint: null, required: true, options: null, maxChoices: null };
  const form = {
    id: 5, title: 'Inscrição', description: null, buttonLabel: 'Participar', channelId: '777', channelName: 'inscricoes', messageId: '888',
    responsesChannelId: null, responsesChannelName: null, review: true, notifyDecision: true, approvedRoleId: '6', approvedRoleName: 'Admin',
    requiredRoleId: null, requiredRoleName: null, submitLimit: 'ONCE', cooldownHours: null, closesAt: null, status: 'OPEN', problem: null,
    questions: [question], responseCount: 2, pendingCount: 1, updatedByName: 'Ana'
  } as GuildForm;
  const response = {
    id: 9, personName: 'Bia', username: 'biaraposa', questions: [question, { ...question, id: 'q2', label: 'Dias' }],
    answers: { q1: ['Bia Raposa'], q2: [] }, status: 'PENDING', decisionReason: null, decidedByName: null, decidedAt: null,
    roleStatus: 'NONE', noticeStatus: 'NONE', problem: null, createdAt: '2026-12-22T18:00:00Z'
  } as FormResponse;
  const role = { position: 1, managed: false, editableByBot: true, sensitive: false, editableByActor: true };

  function create(items: GuildForm[] = [form]) {
    const service = jasmine.createSpyObj<GuildFormsService>('GuildFormsService',
      ['list', 'save', 'change', 'delete', 'responses', 'decide', 'retryRole']);
    service.list.and.returnValue(of(items));
    service.save.and.returnValue(of({ ...form, status: 'DRAFT' as const }));
    service.change.and.returnValue(of(form));
    service.delete.and.returnValue(of(undefined));
    service.responses.and.returnValue(of({ responses: [response], next: null }));
    TestBed.configureTestingModule({
      declarations: [GuildFormsPanelComponent, GuildFormEditorComponent, GuildFormResponsesComponent], imports: [CommonModule, FormsModule],
      providers: [{ provide: GuildFormsService, useValue: service }]
    });
    const fixture = TestBed.createComponent(GuildFormsPanelComponent);
    fixture.componentRef.setInput('guildId', '123');
    fixture.componentRef.setInput('resources', {
      channels: [{ id: '777', name: 'inscricoes', type: 'text' }, { id: '778', name: 'voz', type: 'voice' }],
      roles: [{ ...role, id: '123', name: '@everyone' }, { ...role, id: '5', name: 'Artista' }, { ...role, id: '6', name: 'Admin', sensitive: true },
        { ...role, id: '7', name: 'Dono', sensitive: true }],
      botCapabilities: { canManageRoles: true }
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const click = (label: string) => {
      Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    };
    const editor = () => fixture.debugElement.query(item => item.componentInstance instanceof GuildFormEditorComponent)
      .componentInstance as GuildFormEditorComponent;
    return { fixture, service, root, click, editor, panel: fixture.componentInstance };
  }

  it('starts from a template and publishes right after saving', () => {
    const { click, editor, service, panel, root, fixture } = create([]);
    click('Novo formulário');
    click('🎟️ Inscrição para evento');
    expect(editor().validationError).toContain('canal');
    editor().draft.channelId = '777';
    expect(editor().validationError).toBe('');
    editor().submit(true);
    const request = service.save.calls.mostRecent().args[2];
    expect(service.save.calls.mostRecent().args[1]).toBeNull();
    expect(request.questions[1]).toEqual(jasmine.objectContaining({ type: 'CHOICE', options: ['Sábado', 'Domingo'], maxChoices: 2 }));
    expect(request.questions[0].options).toBeNull();
    expect(request.cooldownHours).toBeNull();
    expect(service.change).toHaveBeenCalledOnceWith('123', 5, 'publish');
    expect(panel.editing).toBeNull();
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Salvar rascunho');
  });

  it('never creates a second form when only the publication fails', () => {
    const { panel, service } = create([]);
    service.change.and.returnValue(throwError(() => ({ error: { message: 'O Coddy precisa ver o canal' } })));
    panel.edit(null);
    panel.save({ request: form, publish: true });
    expect(panel.error).toContain('foi salvo, mas não publicado: O Coddy precisa ver o canal');
    expect(panel.editing).toBeNull();
    service.save.and.returnValue(throwError(() => ({ error: { message: 'Título inválido' } })));
    panel.edit(null);
    panel.save({ request: form, publish: true });
    expect(panel.error).toBe('Título inválido');
    expect(panel.editing).not.toBeNull();
  });

  it('checks lists, keeps the current role listed and drops review settings when turned off', () => {
    const { panel, editor, fixture } = create();
    panel.edit(form);
    fixture.detectChanges();
    const target = editor();
    expect(target.channels.map(channel => channel.id)).toEqual(['777']);
    expect(target.grantableRoles.map(item => item.id).sort()).toEqual(['5', '6']);
    target.questions[0].type = 'CHOICE';
    target.typeChanged(target.questions[0]);
    target.questions[0].optionLines = 'A\n\n A ';
    expect(target.validationError).toContain('repetidas');
    target.questions[0].optionLines = 'A\nB';
    target.questions[0].maxChoices = 3;
    expect(target.validationError).toContain('máximo de 1 a 2');
    target.questions[0].maxChoices = 1;
    target.draft.review = false;
    const saved: unknown[] = [];
    target.save.subscribe(item => saved.push(item.request));
    target.submit(false);
    expect(saved[0]).toEqual(jasmine.objectContaining({ notifyDecision: false, approvedRoleId: null }));
  });

  it('reorders and removes questions, warning about unsaved work', () => {
    const { panel, editor, fixture } = create();
    const dirty: boolean[] = [];
    panel.dirtyChange.subscribe(value => dirty.push(value));
    panel.edit(form);
    fixture.detectChanges();
    editor().add();
    editor().questions[1].label = 'Cidade';
    editor().move(1, -1);
    expect(editor().questions.map(item => item.label)).toEqual(['Cidade', 'Nome']);
    editor().remove(1);
    expect(editor().questions.map(item => item.label)).toEqual(['Cidade']);
    expect(dirty).toContain(true);
    panel.closeEditor();
    expect(dirty[dirty.length - 1]).toBeFalse();
  });

  it('only closes or deletes after confirmation', () => {
    const { click, service } = create();
    click('Encerrar');
    expect(service.change).not.toHaveBeenCalled();
    click('Encerrar formulário');
    expect(service.change).toHaveBeenCalledOnceWith('123', 5, 'close');
    click('Excluir');
    expect(service.delete).not.toHaveBeenCalled();
  });

  it('opens on what waits for a decision and shows the result', () => {
    const { click, service, root, fixture } = create();
    service.decide.and.returnValue(of({
      ...response, status: 'APPROVED', decidedByName: 'Ana', decidedAt: '2026-12-22T19:00:00Z', roleStatus: 'FAILED',
      problem: 'O cargo não foi entregue: x'
    } as FormResponse));
    click('Ver respostas');
    expect(service.responses).toHaveBeenCalledOnceWith('123', 5, 'PENDING', null);
    expect(root.textContent).toContain('Bia Raposa');
    expect(root.textContent).toContain('Não respondida');
    click('Aprovar');
    expect(service.decide).not.toHaveBeenCalled();
    click('Confirmar aprovação');
    expect(service.decide).toHaveBeenCalledOnceWith('123', 5, 9, true, '');
    expect(root.textContent).toContain('Aprovada por Ana');
    service.retryRole.and.returnValue(of({ ...response, status: 'APPROVED', roleStatus: 'DONE' } as FormResponse));
    click('Tentar o cargo de novo');
    fixture.detectChanges();
    expect(root.textContent).not.toContain('não foi entregue');
  });
});
