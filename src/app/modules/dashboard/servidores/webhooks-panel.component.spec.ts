import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, Subject, throwError } from 'rxjs';

import { GuildWebhooksService, GuildWebhooksState, WebhookDelivery } from '../../../core/services/guild-webhooks.service';
import { renderDiscordMarkdown } from './discord-markdown';
import { WebhookMessagePreviewComponent } from './webhook-message-preview.component';
import { WebhooksPanelComponent } from './webhooks-panel.component';

describe('WebhooksPanelComponent', () => {
  let fixture: ComponentFixture<WebhooksPanelComponent>;
  let component: WebhooksPanelComponent;
  let service: jasmine.SpyObj<GuildWebhooksService>;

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
    await TestBed.configureTestingModule({
      declarations: [WebhooksPanelComponent, WebhookMessagePreviewComponent],
      imports: [CommonModule, FormsModule],
      providers: [{ provide: GuildWebhooksService, useValue: service }]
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

  it('keeps code literal and only links http addresses', () => {
    expect(renderDiscordMarkdown('`**a**` *b*')).toBe('<code>**a**</code> <em>b</em>');
    expect(renderDiscordMarkdown('[x](javascript:alert)')).not.toContain('<a');
    expect(renderDiscordMarkdown('[x](https://a.com/a_b_c)')).toContain('href="https://a.com/a_b_c"');
  });
});
