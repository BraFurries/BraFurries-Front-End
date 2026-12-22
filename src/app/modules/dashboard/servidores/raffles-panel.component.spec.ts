import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { GuildRafflesService, Raffle } from '../../../core/services/guild-raffles.service';
import { ManagedServersEconomyService } from '../../../core/services/managed-servers-economy.service';
import { RafflesPanelComponent } from './raffles-panel.component';

describe('RafflesPanelComponent', () => {
  const raffle = {
    id: 7, title: 'Natal', channelId: '777', channelName: 'sorteios', messageId: '888', prize: 'Um desenho', prizeCoins: 50,
    prizeRoleName: 'Brilhante', prizeRoleHours: 48, winnerCount: 1, entryPrice: 10, requiredRoleName: null, minLevel: 5,
    minMemberDays: null, endsAt: '2999-12-25T13:00:00Z', status: 'OPEN', problem: null, entryCount: 3, createdByName: 'Ana', winners: []
  } as unknown as Raffle;
  const drawn: Raffle = {
    ...raffle, status: 'DRAWN',
    winners: [{ id: 1, name: 'Bia', username: 'bia', replaced: false, replaceReason: null, replacedByName: null }]
  };
  const role = { position: 1, managed: false, editableByBot: true, sensitive: false, editableByActor: true };

  function create(items: Raffle[] = [raffle], economyEnabled = true) {
    const service = jasmine.createSpyObj<GuildRafflesService>('GuildRafflesService', ['list', 'create', 'finish', 'redraw']);
    service.list.and.returnValue(of(items));
    service.create.and.returnValue(of(raffle));
    service.finish.and.returnValue(of(drawn));
    service.redraw.and.returnValue(of(drawn));
    const economy = { getConfig: () => of({ enabled: economyEnabled, currencyName: 'patinhas', currencySymbol: '🐾' }) };
    TestBed.configureTestingModule({
      declarations: [RafflesPanelComponent], imports: [FormsModule],
      providers: [{ provide: GuildRafflesService, useValue: service }, { provide: ManagedServersEconomyService, useValue: economy }]
    });
    const fixture = TestBed.createComponent(RafflesPanelComponent);
    fixture.componentRef.setInput('guildId', '123');
    fixture.componentRef.setInput('resources', {
      channels: [{ id: '777', name: 'sorteios', type: 'text' }, { id: '778', name: 'voz', type: 'voice' }],
      roles: [{ ...role, id: '123', name: '@everyone' }, { ...role, id: '5', name: 'Brilhante' }, { ...role, id: '6', name: 'Admin', sensitive: true }],
      botCapabilities: { canManageRoles: true }
    });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const click = (label: string) => {
      Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    };
    return { fixture, service, root, click, panel: fixture.componentInstance };
  }

  it('describes prizes and rules, and only finishes after confirmation', () => {
    const { root, click, service } = create();
    expect(root.textContent).toContain('Um desenho + 🐾 50 patinhas + cargo Brilhante por 2 dias');
    expect(root.textContent).toContain('Entrada: 🐾 10 patinhas · nível 5');
    click('Cancelar');
    expect(service.finish).not.toHaveBeenCalled();
    click('Cancelar e devolver entradas');
    expect(service.finish).toHaveBeenCalledOnceWith('123', 7, 'cancel');
  });

  it('publishes with the chosen duration and offers only safe roles as prizes', () => {
    const { panel, service, click } = create([]);
    const dirty: boolean[] = [];
    panel.dirtyChange.subscribe(value => dirty.push(value));
    click('Novo sorteio');
    expect(panel.channels.map(channel => channel.id)).toEqual(['777']);
    expect(panel.prizeRoles.map(item => item.id)).toEqual(['5']);
    expect(panel.roles.map(item => item.id)).toEqual(['5', '6']);
    expect(panel.validationError).not.toBe('');
    Object.assign(panel.form!, { title: ' Natal ', prize: 'Um desenho', channelId: '777', prizeRoleId: '5' });
    panel.roleDuration = { amount: 2, unit: 24 };
    panel.changed();
    expect(panel.validationError).toBe('');
    panel.create();
    expect(service.create.calls.mostRecent().args[1]).toEqual(jasmine.objectContaining({
      title: 'Natal', description: null, prizeRoleId: '5', prizeRoleHours: 48, entryPrice: 0, minLevel: null
    }));
    expect(panel.form).toBeNull();
    expect(dirty).toEqual([true, false]);
  });

  it('keeps the form and refreshes the list when publishing fails', () => {
    const { panel, service } = create([]);
    service.create.and.returnValue(throwError(() => ({ error: { message: 'Você não pode enviar mensagens neste canal' } })));
    panel.open();
    Object.assign(panel.form!, { title: 'Natal', prize: 'Um desenho', channelId: '777' });
    panel.create();
    expect(panel.error).toContain('não pode enviar');
    expect(panel.form?.title).toBe('Natal');
    expect(panel.busy).toBeFalse();
    expect(service.list).toHaveBeenCalledTimes(2);
  });

  it('hides coins when the economy is off', () => {
    const { root, click } = create([], false);
    click('Novo sorteio');
    expect(root.querySelector('[name=entryPrice]')).toBeNull();
    expect(root.querySelector('[name=prizeCoins]')).toBeNull();
  });

  it('asks for a reason before replacing a winner and keeps the history visible', () => {
    const replaced = { id: 2, name: 'Caio', username: 'caio', replaced: true, replaceReason: 'não respondeu', replacedByName: 'Ana' };
    const { root, click, panel, service } = create([{ ...drawn, winners: [replaced, ...drawn.winners] }]);
    expect(root.textContent).toContain('Trocado por Ana: não respondeu');
    click('Sortear de novo');
    panel.redraw();
    expect(service.redraw).not.toHaveBeenCalled();
    panel.redrawing!.reason = ' saiu do servidor ';
    panel.redraw();
    expect(service.redraw).toHaveBeenCalledOnceWith('123', 7, 1, 'saiu do servidor');
    expect(panel.success).toContain('Bia');
  });
});
