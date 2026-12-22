import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';

import { GuildMessagesService, MessageAutomation, MessageSchedule } from '../../../core/services/guild-messages.service';
import { GuildWebhooksService, GuildWebhooksState, WebhookDelivery } from '../../../core/services/guild-webhooks.service';
import { renderDiscordMarkdown } from './discord-markdown';
import { MessageAutomationListComponent } from './message-automation-list.component';
import { MessageScheduleFormComponent } from './message-schedule-form.component';
import { MessageTemplatesComponent } from './message-templates.component';
import { WebhookMessagePreviewComponent } from './webhook-message-preview.component';
import { WebhooksPanelComponent } from './webhooks-panel.component';

describe('WebhooksPanelComponent', () => {
  let fixture: ComponentFixture<WebhooksPanelComponent>;
  let component: WebhooksPanelComponent;
  let service: jasmine.SpyObj<GuildWebhooksService>;
  let messages: jasmine.SpyObj<GuildMessagesService>;

  const stored = {
    content: 'Bom dia', username: null, avatarUrl: null, allowMentions: false,
    embeds: [{
      title: 'Evento', description: null, url: null, color: 1, timestamp: '2020-01-01T00:00:00Z', authorName: null,
      authorUrl: null, authorIconUrl: null, footerText: null, footerIconUrl: null, thumbnailUrl: null, imageUrl: null, fields: []
    }]
  } as any;
  const schedule: MessageSchedule = {
    id: 5, name: 'Semanal', webhookId: '901', channelName: 'geral', message: stored, recurrence: 'WEEKLY', localDate: null,
    localTime: '10:00', weekdays: [1], dayOfMonth: null, status: 'ACTIVE', nextRunAt: '2026-12-28T13:00:00Z',
    problem: null, ownerName: 'Ana'
  };
  const automation: MessageAutomation = {
    templates: [{ id: 3, name: 'Aviso', message: stored, updatedAt: '2026-12-22T00:00:00Z' }],
    schedules: [schedule],
    deliveries: [{
      id: 9, label: null, scheduled: false, channelId: '777', messageId: '888', status: 'SENT', problem: null,
      createdAt: '2026-12-22T13:00:00Z', actorName: 'Ana'
    }]
  };

  const state: GuildWebhooksState = {
    guildId: '123',
    botCanManage: true,
    channels: [
      { id: '777', name: 'anuncios', canMentionEveryone: true },
      { id: '778', name: 'geral', canMentionEveryone: false }
    ],
    webhooks: [
      { id: '900', name: 'Avisos', channelId: '777', channelName: 'anuncios', avatarUrl: null },
      { id: '901', name: 'Conversa', channelId: '778', channelName: 'geral', avatarUrl: null }
    ]
  };

  beforeEach(async () => {
    service = jasmine.createSpyObj<GuildWebhooksService>('GuildWebhooksService', ['list', 'create', 'delete', 'send']);
    service.list.and.callFake(() => of(structuredClone(state)));
    messages = jasmine.createSpyObj<GuildMessagesService>('GuildMessagesService',
      ['overview', 'saveTemplate', 'deleteTemplate', 'saveSchedule', 'changeSchedule', 'deleteSchedule', 'readSent', 'editSent']);
    messages.overview.and.callFake(() => of(structuredClone(automation)));
    await TestBed.configureTestingModule({
      declarations: [
        WebhooksPanelComponent, WebhookMessagePreviewComponent, MessageTemplatesComponent,
        MessageScheduleFormComponent, MessageAutomationListComponent
      ],
      imports: [CommonModule, FormsModule],
      providers: [{ provide: GuildWebhooksService, useValue: service }, { provide: GuildMessagesService, useValue: messages }]
    }).compileComponents();
    fixture = TestBed.createComponent(WebhooksPanelComponent);
    component = fixture.componentInstance;
  });

  function open(): HTMLElement {
    fixture.componentRef.setInput('guildId', '123');
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  it('selects the first webhook and only sends when there is something to send', () => {
    const root = open();
    expect(component.selected?.id).toBe('900');
    expect((root.querySelector('.send') as HTMLButtonElement).disabled).toBeTrue();
    component.send();
    expect(service.send).not.toHaveBeenCalled();
  });

  it('sends the embed with the sending time, blocks a second click and clears the draft', () => {
    const response = new Subject<WebhookDelivery>();
    service.send.and.returnValue(response);
    const dirty: boolean[] = [];
    component.dirtyChange.subscribe(value => dirty.push(value));
    open();
    component.message.content = 'Olá';
    component.addEmbed();
    component.message.embeds[0].title = 'Evento';
    component.message.embeds[0].timestamp = 'now';
    component.setColor(component.message.embeds[0], '#00ff10');
    component.send();
    component.send();

    expect(service.send).toHaveBeenCalledTimes(1);
    const [guildId, webhookId, request] = service.send.calls.mostRecent().args;
    expect([guildId, webhookId]).toEqual(['123', '900']);
    expect(request.embeds[0].color).toBe(0x00ff10);
    expect(Number.isNaN(Date.parse(request.embeds[0].timestamp!))).toBeFalse();

    response.next({ webhookId: '900', channelId: '777', messageId: '888' });
    fixture.detectChanges();
    expect(component.dirty).toBeFalse();
    expect(dirty.at(-1)).toBeFalse();
    expect(fixture.nativeElement.querySelector('.success a').href).toBe('https://discord.com/channels/123/777/888');
  });

  it('keeps the draft when the delivery fails', () => {
    service.send.and.returnValue(throwError(() => ({ error: { message: 'Confira no Discord antes de repetir' } })));
    open();
    component.message.content = 'Olá';
    component.send();
    expect(component.message.content).toBe('Olá');
    expect(component.error).toBe('Confira no Discord antes de repetir');
    expect(component.busy).toBeFalse();
  });

  it('turns notifications off when moving to a channel where the person cannot mention everyone', () => {
    open();
    component.message.allowMentions = true;
    component.select(component.state!.webhooks[1]);
    expect(component.message.allowMentions).toBeFalse();
  });

  it('asks for the missing bot permission instead of offering creation', () => {
    service.list.and.returnValue(of({ ...state, botCanManage: false, channels: [], webhooks: [] }));
    const root = open();
    expect(root.textContent).toContain('Gerenciar Webhooks');
    expect(root.querySelector('.create-form')).toBeNull();
  });

  it('creates and selects the webhook, and deletes only after confirmation', () => {
    service.create.and.returnValue(of({ id: '902', name: 'Novo', channelId: '778', channelName: 'geral', avatarUrl: null }));
    service.delete.and.returnValue(of(undefined));
    const root = open();
    component.newWebhook = { name: ' Novo ', channelId: '778', avatar: null };
    component.create();
    expect(service.create).toHaveBeenCalledOnceWith('123', { name: 'Novo', channelId: '778', avatar: null });
    expect(component.selectedId).toBe('902');

    fixture.detectChanges();
    (root.querySelector('[aria-label="Excluir Novo"]') as HTMLButtonElement).click();
    expect(service.delete).not.toHaveBeenCalled();
    fixture.detectChanges();
    (root.querySelector('.danger-button') as HTMLButtonElement).click();
    expect(service.delete).toHaveBeenCalledOnceWith('123', '902');
    expect(component.state?.webhooks.length).toBe(2);
  });

  it('renders the preview with markdown and without executable HTML', () => {
    const root = open();
    component.message.content = '**forte** <img src=x onerror=alert(1)>';
    component.addEmbed();
    component.message.embeds[0].title = 'Título';
    component.addField(component.message.embeds[0]);
    fixture.detectChanges();
    const preview = root.querySelector('app-webhook-message-preview')!;
    expect(preview.querySelector('strong')).not.toBeNull();
    expect(preview.querySelector('.text img')).toBeNull();
    expect(preview.querySelector('.embed-title')?.textContent).toBe('Título');
    expect(preview.querySelectorAll('.fields > div').length).toBe(1);
  });

  it('fills the draft from a template and sends the current time instead of the stored one', () => {
    service.send.and.returnValue(of({ webhookId: '900', channelId: '777', messageId: '1' }));
    open();
    component.useTemplate(component.automation!.templates[0]);
    expect(component.dirty).toBeTrue();
    expect(component.message.embeds[0].description).toBe('');
    component.send();
    const sent = service.send.calls.mostRecent().args[2];
    expect(sent.content).toBe('Bom dia');
    expect(Date.parse(sent.embeds[0].timestamp!)).toBeGreaterThan(Date.parse('2026-01-01T00:00:00Z'));
    expect(messages.overview).toHaveBeenCalledTimes(2);
  });

  it('asks before replacing what is being written', () => {
    const root = open();
    component.message.content = 'Rascunho';
    component.useTemplate(component.automation!.templates[0]);
    expect(component.message.content).toBe('Rascunho');
    fixture.detectChanges();
    (root.querySelector('[role=alertdialog] .danger-button') as HTMLButtonElement).click();
    expect(component.message.content).toBe('Bom dia');
  });

  it('edits a schedule with its own webhook and saves message and timing together', () => {
    messages.saveSchedule.and.returnValue(of(schedule));
    open();
    component.editSchedule(component.automation!.schedules[0]);
    fixture.detectChanges();
    expect(component.selectedId).toBe('901');
    expect(component.dirty).toBeFalse();
    fixture.nativeElement.querySelector('.schedule-form button[type=submit]').click();
    const [guildId, id, request] = messages.saveSchedule.calls.mostRecent().args;
    expect([guildId, id, request.webhookId, request.recurrence, request.message.content]).toEqual(['123', 5, '901', 'WEEKLY', 'Bom dia']);
    expect(component.success).toContain('28/12/2026, 10:00');
    expect(component.editingSchedule).toBeUndefined();
  });

  it('edits a published message keeping its date and never sending a new one', () => {
    const sent = { webhookId: '900', channelId: '777', channelName: 'anuncios', messageId: '888', authorName: 'Raposa', content: 'Oi', embeds: stored.embeds };
    messages.readSent.and.returnValue(of(sent));
    messages.editSent.and.returnValue(of(sent));
    const root = open();
    component.openSent({ channelId: '777', messageId: '888' });
    fixture.detectChanges();
    expect(root.querySelector('.composer')?.textContent).toContain('Editar mensagem em #anuncios');
    expect((root.querySelector('.send') as HTMLButtonElement).disabled).toBeTrue();
    component.message.content = 'Olá';
    component.saveSent();
    const request = messages.editSent.calls.mostRecent().args[3];
    expect(request.content).toBe('Olá');
    expect(request.embeds[0].timestamp).toBe('2020-01-01T00:00:00Z');
    expect(service.send).not.toHaveBeenCalled();
  });

  it('keeps webhooks usable when templates and schedules cannot be loaded', () => {
    messages.overview.and.returnValue(throwError(() => ({ status: 404 })));
    const root = open();
    expect(root.querySelector('.send')).not.toBeNull();
    expect(root.textContent).toContain('Não foi possível carregar modelos e agendamentos.');
    expect(root.querySelector('app-message-templates')).toBeNull();
  });

  it('keeps code literal and only links http addresses', () => {
    expect(renderDiscordMarkdown('`**a**` *b*')).toBe('<code>**a**</code> <em>b</em>');
    expect(renderDiscordMarkdown('[x](javascript:alert)')).not.toContain('<a');
    expect(renderDiscordMarkdown('[x](https://a.com/a_b_c)')).toContain('href="https://a.com/a_b_c"');
  });
});
