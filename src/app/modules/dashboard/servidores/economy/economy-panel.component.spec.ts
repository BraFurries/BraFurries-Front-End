import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of, throwError } from 'rxjs';

import { GuildResources, GuildRole } from '../../../../core/services/managed-servers.service';
import {
  EconomyConfig,
  ManagedServersEconomyService,
  StoreItem,
  formatCoins
} from '../../../../core/services/managed-servers-economy.service';
import { EconomyBalancesComponent } from './economy-balances.component';
import { EconomyPanelComponent } from './economy-panel.component';
import { EconomyStoreComponent } from './economy-store.component';

const config = (): EconomyConfig => ({
  enabled: true,
  currencyName: 'Patinhas',
  currencySymbol: '🐾',
  birthdayCoins: 50,
  transferTaxPercent: 0,
  betOdds: { triple: 5, doubled: 15, single: 30 },
  messageRewards: { coinsPerMessage: 0, dailyCap: 0, cooldownSeconds: 60 }
});

const role = (id: string, name: string, extra: Partial<GuildRole> = {}): GuildRole => ({
  id, name, position: 5, managed: false, editableByBot: true, sensitive: false, editableByActor: true, ...extra
} as GuildRole);

const resources = {
  guildId: '1',
  roles: [
    role('10', 'Destaque', { position: 9 }),
    role('11', 'Admin', { sensitive: true }),
    role('12', 'Acima do bot', { editableByBot: false }),
    role('13', 'Acima de mim', { editableByActor: false }),
    role('14', 'Bot', { managed: true }),
    role('15', 'Desconhecido', { sensitive: undefined as unknown as boolean })
  ],
  channels: [],
  categories: [],
  botCapabilities: { canManageChannels: true, canManageRoles: true, canApply: true, missingPermissions: [] }
} as unknown as GuildResources;

describe('Coddy economy panel', () => {
  let economy: jasmine.SpyObj<ManagedServersEconomyService>;

  beforeEach(async () => {
    economy = jasmine.createSpyObj<ManagedServersEconomyService>('ManagedServersEconomyService', [
      'getConfig', 'updateConfig', 'listStore', 'createItem', 'updateItem', 'archiveItem', 'listBalances', 'adjustBalance'
    ]);
    economy.getConfig.and.returnValue(of(config()));
    economy.listStore.and.returnValue(of({ items: [] }));
    economy.listBalances.and.returnValue(of({ items: [], page: 0, pageSize: 25, total: 0, circulating: 0 }));
    await TestBed.configureTestingModule({
      declarations: [EconomyPanelComponent, EconomyStoreComponent, EconomyBalancesComponent],
      imports: [FormsModule],
      providers: [{ provide: ManagedServersEconomyService, useValue: economy }]
    }).compileComponents();
  });

  it('formats amounts with the guild currency', () => {
    expect(formatCoins(config(), 1500)).toBe('🐾 1.500 Patinhas');
    expect(formatCoins({ currencyName: 'ossos', currencySymbol: '' }, 3)).toBe('3 ossos');
    expect(formatCoins(undefined, 2)).toBe('🪙 2 moedas');
  });

  describe('settings', () => {
    let fixture: ComponentFixture<EconomyPanelComponent>;
    let panel: EconomyPanelComponent;
    let dirty: boolean[];

    beforeEach(() => {
      fixture = TestBed.createComponent(EconomyPanelComponent);
      panel = fixture.componentInstance;
      dirty = [];
      panel.dirtyChange.subscribe(value => dirty.push(value));
      panel.guildId = '1';
      panel.ngOnChanges({ guildId: { currentValue: '1', previousValue: '', firstChange: true, isFirstChange: () => true } });
      fixture.detectChanges();
    });

    it('loads, tracks changes and saves the normalized config', () => {
      expect(panel.settingsDirty).toBeFalse();
      panel.draft!.currencyName = ' Ossos ';
      panel.draft!.transferTaxPercent = '2.5' as unknown as number;
      panel.changed();
      expect(dirty[dirty.length - 1]).toBeTrue();
      const saved = { ...config(), currencyName: 'Ossos', transferTaxPercent: 2.5 };
      economy.updateConfig.and.returnValue(of(saved));

      panel.save();

      expect(economy.updateConfig).toHaveBeenCalledWith('1', jasmine.objectContaining({ currencyName: 'Ossos', transferTaxPercent: 2.5 }));
      expect(panel.settingsDirty).toBeFalse();
      expect(panel.saveMessage).toContain('salvas');
      expect(dirty[dirty.length - 1]).toBeFalse();
    });

    it('blocks invalid odds and message rewards without a daily cap', () => {
      panel.draft!.betOdds.triple = 80;
      panel.changed();
      expect(panel.validationError).toContain('soma');
      expect(panel.canSave).toBeFalse();
      panel.draft!.betOdds.triple = 5;
      panel.draft!.messageRewards = { coinsPerMessage: 10, dailyCap: 5, cooldownSeconds: 60 };
      expect(panel.validationError).toContain('limite diário');
      panel.draft!.messageRewards.dailyCap = 100;
      expect(panel.validationError).toBeNull();
      expect(panel.messagesPerDay).toBe(10);
    });

    it('hides the daily reward until the API supports it, then validates it and shows the best day', () => {
      expect(fixture.nativeElement.textContent).not.toContain('Recompensa diária');
      economy.getConfig.and.returnValue(of({ ...config(), dailyReward: { coins: 0, streakBonus: 0, streakMaxDays: 7 } }));
      panel.load();
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Recompensa diária');
      panel.toggleDailyReward(true);
      expect(panel.draft!.dailyReward).toEqual({ coins: 50, streakBonus: 10, streakMaxDays: 7 });
      expect(panel.dailyBest).toBe(110);
      expect(panel.settingsDirty).toBeTrue();
      panel.draft!.dailyReward!.streakMaxDays = 0;
      expect(panel.validationError).toContain('sequência máxima');
      panel.toggleDailyReward(false);
      expect(panel.validationError).toBeNull();
    });

    it('turns message rewards on with sensible defaults', () => {
      panel.toggleMessageRewards(true);
      expect(panel.draft!.messageRewards).toEqual({ coinsPerMessage: 1, dailyCap: 100, cooldownSeconds: 60 });
      panel.toggleMessageRewards(false);
      expect(panel.draft!.messageRewards.coinsPerMessage).toBe(0);
    });

    it('shows the API error when saving fails', () => {
      panel.draft!.birthdayCoins = 10;
      panel.changed();
      economy.updateConfig.and.returnValue(throwError(() => ({ error: { message: 'A taxa deve ficar entre 0% e 50%' } })));
      panel.save();
      expect(panel.error).toBe('A taxa deve ficar entre 0% e 50%');
      expect(panel.saving).toBeFalse();
    });
  });

  describe('store', () => {
    let store: EconomyStoreComponent;
    const item: StoreItem = {
      id: 7, name: 'Destaque 1 dia', description: null, price: 500, imageUrl: null, stockTotal: null,
      stockAvailable: null, allowMultiple: false, active: true, kind: 'TEMPORARY_ROLE', roleId: '10',
      durationSeconds: 86400, ownersCount: 2
    };

    beforeEach(() => {
      const fixture = TestBed.createComponent(EconomyStoreComponent);
      store = fixture.componentInstance;
      store.guildId = '1';
      store.resources = resources;
      store.config = config();
      economy.listStore.and.returnValue(of({ items: [item] }));
      store.load();
      fixture.detectChanges();
    });

    it('only offers roles Coddy can safely sell', () => {
      expect(store.sellableRoles.map(candidate => candidate.name)).toEqual(['Destaque']);
    });

    it('creates a temporary role item with the duration in seconds', () => {
      store.newItem();
      Object.assign(store.form!, { kind: 'TEMPORARY_ROLE', name: ' VIP semanal ', price: 900, roleId: '10', durationValue: 7, durationUnit: 'days' });
      economy.createItem.and.returnValue(of({ ...item, id: 8, name: 'VIP semanal' }));

      store.save();

      expect(economy.createItem).toHaveBeenCalledWith('1', jasmine.objectContaining({
        kind: 'TEMPORARY_ROLE', name: 'VIP semanal', roleId: '10', durationSeconds: 604800, stockTotal: null
      }));
      expect(store.items.map(candidate => candidate.id)).toEqual([7, 8]);
      expect(store.form).toBeNull();
    });

    it('creates an equippable role once per member, with optional stock and no duration', () => {
      store.newItem();
      Object.assign(store.form!, {
        kind: 'EQUIPPABLE_ROLE', name: 'Cor roxa', price: 300, roleId: '10', allowMultiple: true,
        limitedStock: true, stockTotal: 20, durationValue: 3
      });
      economy.createItem.and.returnValue(of({ ...item, id: 9, kind: 'EQUIPPABLE_ROLE', durationSeconds: null }));

      store.save();

      expect(economy.createItem).toHaveBeenCalledWith('1', jasmine.objectContaining({
        kind: 'EQUIPPABLE_ROLE', roleId: '10', allowMultiple: false, stockTotal: 20, durationSeconds: null
      }));
    });

    it('asks for the role of an equippable item', () => {
      store.newItem();
      Object.assign(store.form!, { kind: 'EQUIPPABLE_ROLE', name: 'Cor', price: 10, roleId: '' });
      store.save();
      expect(store.formError).toContain('cargo');
      expect(economy.createItem).not.toHaveBeenCalled();
    });

    it('sends optional purchase requirements and validates them', () => {
      store.newItem();
      Object.assign(store.form!, { kind: 'ITEM', name: 'Broche', price: 50 });
      economy.createItem.and.returnValue(of({ ...item, id: 10, kind: 'ITEM' }));
      store.save();
      expect(economy.createItem).toHaveBeenCalledWith('1', jasmine.objectContaining({ requiredMinLevel: null, requiredRoleId: null }));

      store.newItem();
      Object.assign(store.form!, { kind: 'ITEM', name: 'Broche', price: 50, requireLevel: true, requiredMinLevel: 0 });
      store.save();
      expect(store.formError).toContain('nível mínimo');
      Object.assign(store.form!, { requiredMinLevel: 10, requireRole: true, requiredRoleId: '' });
      store.save();
      expect(store.formError).toContain('cargo exigido');

      // Any role but @everyone can be required, even one Coddy cannot grant.
      expect(store.requirementRoles.map(role => role.id)).toContain('12');
      expect(store.requirementRoles.map(role => role.id)).toContain('14');
      Object.assign(store.form!, { requiredRoleId: '12' });
      store.save();
      expect(economy.createItem).toHaveBeenCalledWith('1', jasmine.objectContaining({ requiredMinLevel: 10, requiredRoleId: '12' }));
    });

    it('lists requirements and keeps a role required from another server', () => {
      const gated = { ...item, id: 11, kind: 'ITEM' as const, requiredMinLevel: 5, requiredRoleId: '999', requiredRoleName: 'Ativo' };
      store.items = [gated];
      expect(store.requirements(gated)).toBe('Requer nível 5 e cargo Ativo');
      expect(store.requirements(item)).toBe('');
      store.edit(gated);
      expect(store.form!.requireRole).toBeTrue();
      expect(store.foreignRequiredRole).toEqual({ id: '999', name: 'Ativo (de outro servidor)' });
    });

    it('keeps the requirements when pausing an item', () => {
      const gated = { ...item, id: 11, kind: 'ITEM' as const, requiredMinLevel: 5, requiredRoleId: '10', requiredRoleName: 'Destaque' };
      economy.updateItem.and.returnValue(of({ ...gated, active: false }));
      store.toggleActive(gated);
      expect(economy.updateItem).toHaveBeenCalledWith('1', 11, jasmine.objectContaining({
        active: false, requiredMinLevel: 5, requiredRoleId: '10'
      }));
    });

    it('validates before calling the API', () => {
      store.newItem();
      Object.assign(store.form!, { kind: 'TEMPORARY_ROLE', name: 'Cargo', price: 10, roleId: '' });
      store.save();
      expect(store.formError).toContain('cargo');
      expect(economy.createItem).not.toHaveBeenCalled();
    });

    it('pauses and removes items after confirmation', () => {
      economy.updateItem.and.returnValue(of({ ...item, active: false }));
      store.toggleActive(item);
      expect(economy.updateItem).toHaveBeenCalledWith('1', 7, jasmine.objectContaining({ active: false }));
      expect(store.items[0].active).toBeFalse();

      spyOn(window, 'confirm').and.returnValue(true);
      economy.archiveItem.and.returnValue(of(void 0));
      store.archive(store.items[0]);
      expect(window.confirm).toHaveBeenCalledWith(jasmine.stringContaining('2 membros mantêm'));
      expect(store.items).toEqual([]);
    });
  });

  describe('balances', () => {
    let balances: EconomyBalancesComponent;
    const member = { userId: 5, displayName: 'Ana', username: 'ana', balance: 100, rank: 1 };

    beforeEach(() => {
      const fixture = TestBed.createComponent(EconomyBalancesComponent);
      balances = fixture.componentInstance;
      balances.guildId = '1';
      balances.config = config();
      economy.listBalances.and.returnValue(of({ items: [member], page: 0, pageSize: 25, total: 1, circulating: 100 }));
      balances.load();
      fixture.detectChanges();
    });

    it('removes coins as a negative ADD and requires a reason', () => {
      balances.startAdjust(member);
      balances.mode = 'remove';
      balances.amount = 30;
      expect(balances.preview).toBe(70);
      expect(balances.canAdjust).toBeFalse();
      balances.reason = 'Correção de saldo';
      expect(balances.canAdjust).toBeTrue();
      economy.adjustBalance.and.returnValue(of({ userId: 5, previousBalance: 100, balance: 70 }));

      balances.confirmAdjust();

      expect(economy.adjustBalance).toHaveBeenCalledWith('1', 5, 'ADD', -30, 'Correção de saldo');
      expect(balances.message).toContain('🐾 70 Patinhas');
      expect(balances.adjusting).toBeNull();
    });

    it('never lets a balance go negative', () => {
      balances.startAdjust(member);
      balances.mode = 'remove';
      balances.amount = 150;
      balances.reason = 'Correção';
      expect(balances.canAdjust).toBeFalse();
      balances.mode = 'set';
      balances.amount = 0;
      expect(balances.canAdjust).toBeTrue();
    });
  });
});
