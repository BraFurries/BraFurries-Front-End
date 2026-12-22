import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { GuildMessagesService, MessageSchedule } from '../../../core/services/guild-messages.service';
import { MessageAutomationListComponent } from './message-automation-list.component';

describe('MessageAutomationListComponent', () => {
  const schedule = {
    id: 5, name: 'Aviso', channelName: 'geral', recurrence: 'WEEKLY', localTime: '10:00', weekdays: [1, 5], status: 'ACTIVE',
    nextRunAt: '2026-12-25T13:00:00Z', problem: null, ownerName: 'Ana'
  } as unknown as MessageSchedule;

  function create(item = schedule) {
    const service = jasmine.createSpyObj<GuildMessagesService>('GuildMessagesService', ['changeSchedule', 'deleteSchedule']);
    service.changeSchedule.and.returnValue(of({} as MessageSchedule));
    service.deleteSchedule.and.returnValue(of(undefined));
    TestBed.configureTestingModule({
      declarations: [MessageAutomationListComponent], imports: [FormsModule],
      providers: [{ provide: GuildMessagesService, useValue: service }]
    });
    const fixture = TestBed.createComponent(MessageAutomationListComponent);
    fixture.componentRef.setInput('guildId', '123');
    fixture.componentRef.setInput('automation', { templates: [], schedules: [item], deliveries: [] });
    fixture.detectChanges();
    return { fixture, service, list: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('describes when it happens and only sends now after confirmation', () => {
    const { fixture, service, root } = create();
    expect(root.textContent).toContain('Seg, Sex às 10:00');
    const click = (label: string) => {
      Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    };
    click('Enviar agora');
    expect(service.changeSchedule).not.toHaveBeenCalled();
    click('Confirmar envio');
    expect(service.changeSchedule).toHaveBeenCalledOnceWith('123', 5, 'send');
  });

  it('explains a pause and offers to resume it', () => {
    const { root, list, service } = create({ ...schedule, status: 'PAUSED', nextRunAt: null, problem: 'Quem agendou não pode mais gerenciar este servidor' });
    expect(root.textContent).toContain('Quem agendou não pode mais gerenciar este servidor');
    expect(root.textContent).toContain('Retomar');
    list.toggle({ ...schedule, status: 'PAUSED' });
    expect(service.changeSchedule).toHaveBeenCalledWith('123', 5, 'resume');
  });

  it('opens a message only from a link of this server', () => {
    const { list } = create();
    const opened: unknown[] = [];
    list.openSent.subscribe(target => opened.push(target));
    list.link = 'https://discord.com/channels/999/777/888';
    list.openLink();
    expect(list.linkError).toContain('outro servidor');
    list.link = 'qualquer coisa';
    list.openLink();
    expect(opened).toEqual([]);
    list.link = ' https://discord.com/channels/123/777/888 ';
    list.openLink();
    expect(opened).toEqual([{ channelId: '777', messageId: '888' }]);
  });
});
