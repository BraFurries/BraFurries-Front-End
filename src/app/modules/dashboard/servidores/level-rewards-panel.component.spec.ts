import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { GuildLevelsService, LevelReward, LevelSetup } from '../../../core/services/guild-levels.service';
import { ManagedServersEconomyService } from '../../../core/services/managed-servers-economy.service';
import { LevelRewardsPanelComponent } from './level-rewards-panel.component';

describe('LevelRewardsPanelComponent', () => {
  const reward: LevelReward = {
    id: 7, trigger: 'EVERY', level: 5, coins: 100, roleName: 'Brilho', roleHours: 48, storeItemId: 3, itemName: 'Caneca',
    itemAvailable: false, createdByName: 'Ana'
  };
  const saved: LevelSetup = { roles: [{ minLevel: 5, roleId: '5', roleName: 'Bronze' }], pendingRemoval: 1, rewards: [reward] };
  const role = { position: 1, managed: false, editableByBot: true, sensitive: false, editableByActor: true };

  function create(setup: LevelSetup = saved) {
    const service = jasmine.createSpyObj<GuildLevelsService>('GuildLevelsService', ['get', 'saveRoles', 'createReward', 'removeReward']);
    service.get.and.returnValue(of(setup));
    const economy = {
      getConfig: () => of({ enabled: true, currencyName: 'patinhas', currencySymbol: '🐾' }),
      listStore: () => of({ items: [{ id: 3, name: 'Caneca', kind: 'ITEM' }, { id: 4, name: 'Serviço', kind: 'LEGACY_SERVICE' }] })
    };
    TestBed.configureTestingModule({
      declarations: [LevelRewardsPanelComponent], imports: [FormsModule],
      providers: [{ provide: GuildLevelsService, useValue: service }, { provide: ManagedServersEconomyService, useValue: economy }]
    });
    const fixture = TestBed.createComponent(LevelRewardsPanelComponent);
    fixture.componentRef.setInput('guildId', '123');
    fixture.componentRef.setInput('resources', {
      roles: [{ ...role, id: '123', name: '@everyone' }, { ...role, id: '5', name: 'Bronze' }, { ...role, id: '6', name: 'Prata' },
        { ...role, id: '7', name: 'Admin', sensitive: true }],
      botCapabilities: { canManageRoles: true }
    });
    const dirty: boolean[] = [];
    fixture.componentInstance.dirtyChange.subscribe(value => dirty.push(value));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const click = (label: string) => {
      Array.from(root.querySelectorAll('button')).find(button => button.textContent?.trim() === label)!.click();
      fixture.detectChanges();
    };
    return { fixture, service, root, click, dirty, panel: fixture.componentInstance };
  }

  it('lists what is configured and what Coddy is still doing', () => {
    const { root } = create();
    expect(root.textContent).toContain('A cada 5 níveis');
    expect(root.textContent).toContain('🐾 100 patinhas + cargo Brilho por 2 dias + item Caneca');
    expect(root.textContent).toContain('O item saiu da loja');
    expect(root.textContent).toContain('1 cargo que saiu');
  });

  it('swaps roles only after a complete list, warning about who loses them', () => {
    const { panel, root, click, dirty, service, fixture } = create();
    click('Adicionar cargo');
    expect(dirty.at(-1)).toBeTrue();
    expect(panel.rolesError).toContain('Escolha o cargo');
    expect(panel.rolesFor(panel.roles[1]).map(item => item.name)).toEqual(['Prata']);
    panel.roles[1].roleId = '6';
    panel.roles[1].minLevel = 5;
    expect(panel.rolesError).toContain('mesmo nível');
    panel.roles[1].minLevel = 10;
    panel.removeRole(panel.roles[0]);
    fixture.detectChanges();
    expect(root.textContent).toContain('tirados de todos: Bronze');
    service.saveRoles.and.returnValue(of({ ...saved, roles: [{ minLevel: 10, roleId: '6', roleName: 'Prata' }] }));
    click('Salvar cargos');
    expect(service.saveRoles).toHaveBeenCalledOnceWith('123', [{ minLevel: 10, roleId: '6' }]);
    expect(dirty.at(-1)).toBeFalse();
    expect(root.textContent).toContain('Cargos de nível salvos');
  });

  it('shows one tab at a time and keeps the draft of the other', () => {
    const { fixture, root, click, panel } = create();
    const panes: string[][] = [];
    panel.dirtyPanes.subscribe(value => panes.push(value));
    click('Adicionar cargo');
    fixture.componentRef.setInput('pane', 'recompensas');
    fixture.detectChanges();
    expect(root.querySelector<HTMLElement>('#level-panel-cargos')!.hidden).toBeTrue();
    expect(root.querySelector<HTMLElement>('#level-panel-recompensas')!.hidden).toBeFalse();
    click('Nova recompensa');
    expect(panes.at(-1)).toEqual(['cargos', 'recompensas']);
    expect(panel.roles.length).toBe(2);
  });

  it('keeps showing a role that is no longer available', () => {
    const { panel } = create({ ...saved, roles: [{ minLevel: 5, roleId: '99', roleName: 'Antigo' }] });
    expect(panel.rolesFor(panel.roles[0])[0]).toEqual({ id: '99', name: 'Antigo' });
  });

  it('creates a reward with the chosen duration and offers only what can be given', () => {
    const { panel, service, click, dirty } = create({ ...saved, rewards: [] });
    click('Nova recompensa');
    expect(panel.formError).toContain('pelo menos um prêmio');
    expect(panel.items.map(item => item.name)).toEqual(['Caneca']);
    expect(panel.prizeRoles.map(item => item.name)).toEqual(['Prata']);
    Object.assign(panel.form!, { level: 10, coins: 500, roleId: '6' });
    panel.roleDuration = { amount: 2, unit: 24 };
    service.createReward.and.returnValue(of(reward));
    panel.createReward();
    expect(service.createReward).toHaveBeenCalledOnceWith('123',
      { trigger: 'LEVEL', level: 10, coins: 500, roleId: '6', roleHours: 48, storeItemId: null });
    expect(panel.setup!.rewards).toEqual([reward]);
    expect(dirty.at(-1)).toBeFalse();
  });

  it('removes only after confirmation and keeps everything when the API refuses', () => {
    const { panel, service, click, root } = create();
    service.removeReward.and.returnValue(throwError(() => ({ error: { message: 'Agora não' } })));
    const remove = Array.from(root.querySelectorAll('button')).filter(button => button.textContent?.trim() === 'Remover');
    remove[remove.length - 1].click();
    expect(service.removeReward).not.toHaveBeenCalled();
    panel.removeReward(reward);
    expect(panel.error).toBe('Agora não');
    expect(panel.setup!.rewards.length).toBe(1);
    void click;
  });
});
