import { HttpErrorResponse } from '@angular/common/http';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CreatorCommission, CreatorCommissionStep, CreatorPace, CreatorSharing, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { GuildWebhooksService } from '../../../app/core/services/guild-webhooks.service';
import { ManagedServersService } from '../../../app/core/services/managed-servers.service';
import { UserService } from '../../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../../app/core/tool-site/tool-site-session.service';
import { CREATOR_STUDIO_BASE } from '../../../app/modules/dashboard/creators/creator-studio-base';
import { addDays, dueLabel, localToday, nextAction, progressOf, stageLabel } from './order-progress';
import { clientMessage } from './client-message';
import { studioRoutes } from './studio-routes';
import { StudioStore } from './studio-store.service';

const order = (id: number, change: Partial<CreatorCommission> = {}): CreatorCommission => ({
  id, title: `Pedido ${id}`, clientName: 'Duda', description: null, privateNotes: null, requestedOn: '2026-12-01', dueOn: null,
  artTypeId: null, status: 'IN_PROGRESS', createdAtUtc: '', updatedAtUtc: '', completedAtUtc: null,
  currentStageName: 'Lineart', totalSteps: 3, completedSteps: 1, ...change
} as CreatorCommission);
const step = (id: number, name: string, status: CreatorCommissionStep['status']): CreatorCommissionStep => ({
  id, commissionId: 1, name, position: id, stageDefinitionId: id, status, notes: 'nota', completedAtUtc: null
} as unknown as CreatorCommissionStep);
const client = (orderId: number, name: string, notes: string | null = null) =>
  ({ orderId, name, totalOrders: 2, openOrders: 1, firstRequestedOn: '2026-03-10', lastRequestedOn: '2026-12-01', notes });
const clientOrders = (id: number, notes: string | null) => ({ client: client(id, 'Duda', notes), orders: [order(1), order(2)] });
const TOKEN = 'a'.repeat(64);
const sharing = (change: Partial<CreatorSharing> = {}): CreatorSharing => ({
  linkToken: null, visibility: { showSteps: true, showDue: false, showQueue: false }, hiddenFromAccount: false, clientCode: null, account: null,
  preview: { title: 'Pedido 1', artistName: 'Ana', status: 'IN_PROGRESS', requestedOn: '2026-12-01', deliveredAtUtc: null, currentStep: 'Lineart', steps: null, dueOn: null, queuePosition: null },
  publicMode: 'NAME', shownPublicly: false, ...change
});
const page = (items: CreatorCommission[]) => ({ items, total: items.length, page: 1, pageSize: 25 });

describe('order progress', () => {
  it('offers one next action for each situation', () => {
    expect(nextAction(order(1)).label).toBe('Concluir Lineart');
    expect(nextAction(order(1, { currentStageName: null })).label).toBe('Marcar como entregue');
    expect(nextAction(order(1, { status: 'QUEUED' })).label).toBe('Começar');
    expect(nextAction(order(1, { status: 'COMPLETED' })).label).toBe('Reabrir pedido');
  });

  it('does not invent progress for orders without steps', () => {
    expect(progressOf(order(1))).toBeCloseTo(1 / 3);
    expect(progressOf(order(1, { totalSteps: 0, completedSteps: 0 }))).toBeNull();
    expect(stageLabel(order(1, { totalSteps: 0, currentStageName: null }))).toBe('Sem etapas');
    expect(stageLabel(order(1, { completedSteps: 3, currentStageName: null }))).toBe('Pronto para entregar');
  });

  it('reads due dates in the artist day, across the year end', () => {
    expect(localToday(new Date(2026, 11, 31, 23, 50))).toBe('2026-12-31');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(dueLabel('2027-01-01', '2026-12-31')).toBe('Entrega amanhã');
    expect(dueLabel('2026-12-28', '2026-12-31')).toBe('Venceu em 28 de dezembro');
    expect(dueLabel('2027-01-08', '2026-12-31')).toBe('8 de janeiro');
  });
});

describe('Creators studio', () => {
  let api: jasmine.SpyObj<CreatorStudioService>;
  let user: BehaviorSubject<{ id: number; name: string } | null>;
  let harness: RouterTestingHarness;
  const text = () => harness.routeNativeElement!.textContent ?? '';
  const button = (label: string) => Array.from(harness.routeNativeElement!.querySelectorAll('button'))
    .find((item) => item.textContent?.trim() === label);

  afterEach(() => localStorage.removeItem('brf.creators.menu-collapsed'));

  beforeEach(() => {
    registerLocaleData(localePt);
    api = jasmine.createSpyObj<CreatorStudioService>('CreatorStudioService', ['myAccess', 'commissions', 'calendar', 'unplannedCalendar',
      'retention', 'artTypes', 'workflows', 'stageDefinitions', 'commissionSteps', 'moveCommissionToStep', 'updateCommissionStep',
      'changeStatus', 'findCommission', 'references', 'create', 'client', 'clients', 'saveClientNotes', 'allReferences', 'search', 'pace',
      'sharing', 'saveSharing', 'createOrderLink', 'cancelOrderLink', 'sharingDefaults', 'saveSharingDefaults', 'newClientCode', 'removeAccount',
      'queues', 'addQueue', 'removeQueue', 'reorderQueues', 'moveToQueue', 'setPublicMode', 'publicQueue', 'savePublicQueue',
      'importOrders', 'discordNotices', 'saveDiscordNotices', 'disconnectDiscordNotices']);
    api.queues.and.returnValue(of([]));
    api.sharing.and.callFake(() => of(sharing()));
    api.sharingDefaults.and.returnValue(of({ showSteps: true, showDue: false, showQueue: false }));
    api.myAccess.and.returnValue(of({ allowed: true, tier: 'PRO', status: 'ACTIVE' } as any));
    api.commissions.and.callFake((status) => of(page(status === 'IN_PROGRESS' || status === null ? [order(1), order(2)] : [])));
    api.calendar.and.returnValue(of({ items: [], hasMore: false } as any));
    api.retention.and.returnValue(of({ commissions: [] } as any));
    api.artTypes.and.returnValue(of([]));
    api.workflows.and.returnValue(of([]));
    api.references.and.returnValue(of([]));
    api.clients.and.returnValue(of({ items: [], total: 0, page: 1, pageSize: 6 }));
    api.client.and.callFake((id) => of(clientOrders(id, 'Prefere tons frios')));
    api.findCommission.and.callFake((id) => of(order(id)));
    api.commissionSteps.and.returnValue(of([step(1, 'Rascunho', 'DONE'), step(2, 'Lineart', 'IN_PROGRESS'), step(3, 'Cores', 'PENDING')]));
    api.moveCommissionToStep.and.returnValue(of([]));
    api.updateCommissionStep.and.returnValue(of({} as any));
    api.changeStatus.and.returnValue(of(order(1)));
    user = new BehaviorSubject<{ id: number; name: string } | null>({ id: 7, name: 'Ana' });
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'estudio', children: studioRoutes }]),
      { provide: LOCALE_ID, useValue: 'pt-BR' }, { provide: CREATOR_STUDIO_BASE, useValue: '/estudio' },
      { provide: CreatorStudioService, useValue: api }, { provide: UserService, useValue: { user$: user, getUser: () => user.value } },
      { provide: ToolSiteSessionService, useValue: { pause: () => undefined } }
    ] });
  });

  /** Signals reach the debounced search only when the view is checked. */
  function settle(): void {
    tick(300); // the page itself opens asynchronously
    for (let round = 0; round < 3; round++) { harness.detectChanges(); tick(300); }
    harness.detectChanges();
  }

  async function open(url: string): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('puts what was planned for today on top of the desk', async () => {
    api.calendar.and.returnValue(of({ hasMore: false, items: [
      { commissionId: 2, title: 'Pedido 2', clientName: 'Duda', kind: 'STEP', stepId: 1, stepName: 'Lineart', date: localToday(), status: 'IN_PROGRESS', version: 1 }
    ] } as any));
    await open('/estudio');
    const desk = Array.from(harness.routeNativeElement!.querySelectorAll('[data-desk]')).map((item) => item.textContent);
    expect(desk[0]).toContain('Pedido 2');
    expect(desk[0]).toContain('Planejado para hoje');
    expect(desk[1]).toContain('Pedido 1');
  });

  it('finishing a step moves the order to the next one', async () => {
    await open('/estudio');
    button('Concluir Lineart')!.click();
    expect(api.moveCommissionToStep).toHaveBeenCalledOnceWith(1, 3);
    harness.detectChanges();
    expect(text()).toContain('etapa pronta em Pedido 1');
  });

  it('finishing the last step keeps its notes and does not deliver the order', async () => {
    api.commissionSteps.and.returnValue(of([step(1, 'Rascunho', 'DONE'), step(2, 'Lineart', 'IN_PROGRESS')]));
    await open('/estudio');
    button('Concluir Lineart')!.click();
    expect(api.updateCommissionStep).toHaveBeenCalledOnceWith(1, 2,
      { name: 'Lineart', stageDefinitionId: 2, status: 'DONE', notes: 'nota' });
    expect(api.changeStatus).not.toHaveBeenCalled();
  });

  it('changes nothing when the order had already moved elsewhere', async () => {
    api.commissionSteps.and.returnValue(of([step(2, 'Lineart', 'DONE'), step(3, 'Cores', 'IN_PROGRESS')]));
    await open('/estudio');
    const loads = api.commissions.calls.count();
    button('Concluir Lineart')!.click();
    harness.detectChanges();
    expect(api.moveCommissionToStep).not.toHaveBeenCalled();
    expect(api.updateCommissionStep).not.toHaveBeenCalled();
    expect(text()).toContain('já tinha mudado de etapa');
    expect(api.commissions.calls.count()).toBeGreaterThan(loads);
  });

  it('sends one change at a time and explains a refusal', async () => {
    const answer = new Subject<any>();
    api.moveCommissionToStep.and.returnValue(answer);
    await open('/estudio');
    button('Concluir Lineart')!.click();
    button('Concluir Lineart')!.click();
    expect(api.moveCommissionToStep).toHaveBeenCalledTimes(1);
    answer.error(new HttpErrorResponse({ status: 500 }));
    harness.detectChanges();
    expect(text()).toContain('Não deu para salvar a mudança');
  });

  it('opens an old order link beside the board, and closing leaves the board', async () => {
    await open('/estudio/pedido/1');
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/estudio/pedidos?pedido=1');
    expect(harness.routeNativeElement!.querySelector('studio-order-panel')?.textContent).toContain('Agora');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await harness.fixture.whenStable();
    expect(router.url).toBe('/estudio/pedidos');
  });

  it('clears the previous account and shows only what the new one can see', async () => {
    await open('/estudio?pedido=1');
    expect(text()).toContain('Pedido 1');
    api.myAccess.and.returnValue(of({ allowed: false, tier: 'FREE', status: 'ACTIVE' } as any));
    user.next({ id: 8, name: 'Bia' });
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(text()).not.toContain('Pedido 1');
    expect(text()).toContain('por convite');
    expect(harness.routeNativeElement!.querySelector('studio-order-panel')).toBeNull();
  });

  it('a failed access check offers another try instead of saying there is no access', async () => {
    api.myAccess.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    await open('/estudio');
    expect(text()).not.toContain('por convite');
    api.myAccess.and.returnValue(of({ allowed: true, tier: 'PRO', status: 'ACTIVE' } as any));
    button('Tentar de novo')!.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(text()).toContain('Na mesa');
  });

  it('registers an order with only what it is and whose it is', async () => {
    api.create.and.returnValue(of(order(9)));
    await open('/estudio');
    button('Novo pedido')!.click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    const dialog = harness.routeNativeElement!.querySelector('dialog')!;
    ['title', 'clientName'].forEach((name, index) => {
      const input = dialog.querySelector<HTMLInputElement>(`[name=${name}]`)!;
      input.value = ['Badge ', 'Teo'][index];
      input.dispatchEvent(new Event('input'));
    });
    dialog.querySelector('form')!.dispatchEvent(new Event('submit'));
    harness.detectChanges();
    expect(api.create).toHaveBeenCalledOnceWith({ title: 'Badge', clientName: 'Teo', artTypeId: null, requestedOn: localToday(),
      dueOn: null, description: null, privateNotes: null, workflowId: null, queueId: null });
    expect(harness.routeNativeElement!.querySelector('dialog')).toBeNull();
    expect(text()).toContain('Badge entrou na fila');
  });

  it('remembers the client beside the order, and opens the order even without that', async () => {
    await open('/estudio?pedido=1');
    const panel = () => harness.routeNativeElement!.querySelector('studio-order-panel')!.textContent;
    expect(panel()).toContain('Prefere tons frios');
    api.client.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    await TestBed.inject(Router).navigateByUrl('/estudio?pedido=2');
    harness.detectChanges();
    expect(panel()).toContain('Pedido 2');
    expect(panel()).not.toContain('Prefere tons frios');
  });

  it('keeps what is being typed when the orders reload, and after a failed save', async () => {
    await open('/estudio/clientes/2');
    const notes = () => harness.routeNativeElement!.querySelector('textarea')!;
    await harness.fixture.whenStable();
    expect(notes().value).toBe('Prefere tons frios');
    expect(button('Salvar anotação')).toBeUndefined();

    notes().value = 'Paga adiantado';
    notes().dispatchEvent(new Event('input'));
    harness.routeDebugElement!.injector.get(StudioStore).refresh();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(notes().value).toBe('Paga adiantado');

    api.saveClientNotes.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    button('Salvar anotação')!.click();
    harness.detectChanges();
    expect(text()).toContain('Seu texto continua aqui');
    api.saveClientNotes.and.returnValue(of(clientOrders(2, 'Paga adiantado')));
    button('Salvar anotação')!.click();
    harness.detectChanges();
    expect(api.saveClientNotes).toHaveBeenCalledWith(2, 'Paga adiantado');
    expect(button('Salvar anotação')).toBeUndefined();
  });

  it('drops the typed note when another account signs in', async () => {
    await open('/estudio/clientes/2');
    await harness.fixture.whenStable();
    const notes = () => harness.routeNativeElement!.querySelector('textarea')!;
    notes().value = 'Só da Ana';
    notes().dispatchEvent(new Event('input'));
    api.client.and.returnValue(of(clientOrders(2, null)));
    user.next({ id: 8, name: 'Bia' });
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(notes().value).toBe('');
  });

  it('filters clients without putting names in the address', fakeAsync(() => {
    api.clients.and.callFake((q) => of({ items: q ? [] : [client(2, 'Duda')], total: q ? 0 : 1, page: 1, pageSize: 24 }));
    void open('/estudio/clientes');
    tick(300); harness.detectChanges();
    expect(text()).toContain('2 pedidos desde março de 2026, 1 em aberto');
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[type=search]')!;
    input.value = 'teo';
    input.dispatchEvent(new Event('input'));
    settle();
    expect(api.clients).toHaveBeenCalledWith('teo', 1, 24, 'RECENT');
    expect(text()).toContain('Ninguém com esse nome');
    expect(TestBed.inject(Router).url).toBe('/estudio/clientes');
  }));

  it('searches after two letters and opens the order beside the current page', fakeAsync(() => {
    api.allReferences.and.returnValue(of({ items: [], total: 0, page: 1, pageSize: 24 }));
    api.search.and.returnValue(of({ orders: [order(2)], clients: [] }));
    void open('/estudio/referencias');
    tick(300); harness.detectChanges();
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[aria-label="Buscar pedido ou cliente"]')!.click();
    harness.detectChanges(); tick();
    const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('dialog input')!;
    const type = (value: string) => { input.value = value; input.dispatchEvent(new Event('input')); settle(); };
    type('p');
    expect(api.search).not.toHaveBeenCalled();
    type('pe');
    expect(api.search).toHaveBeenCalledOnceWith('pe');
    Array.from(harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('dialog button'))
      .find((item) => item.textContent?.includes('Pedido 2'))!.click();
    tick(); harness.detectChanges(); tick();
    expect(TestBed.inject(Router).url).toBe('/estudio/referencias?pedido=2');
    expect(harness.routeNativeElement!.querySelector('dialog')).toBeNull();
  }));

  const pace = (change: Partial<CreatorPace> = {}): CreatorPace => ({
    orders: 5, deliveries: 3, onTime: { deliveries: 2, of: 3 }, clients: { total: 4, returning: 1, top: [{ orderId: 2, name: 'Duda', orders: 3 }] },
    types: [{ artTypeId: 1, name: 'Badge', orders: 5, deliveries: 3, sinceRequest: { days: 12, deliveries: 3 }, sinceStart: { days: null, deliveries: 0 } }],
    months: [{ month: '2026-12', orders: 4, deliveries: 1 }, { month: '2027-01', orders: 1, deliveries: 2 }], ...change
  });

  it('shows demand, dates, returning clients and what the months add up to', async () => {
    api.pace.and.returnValue(of(pace()));
    await open('/estudio/ritmo');
    expect(api.pace).toHaveBeenCalledOnceWith(6);
    ['5 pedidos', '2 de 3', '1 de 4', 'Quem mais voltou', 'Chegaram 2 pedidos a mais do que você entregou'].forEach((part) => expect(text()).toContain(part));
    expect(harness.routeNativeElement!.querySelector('[aria-label="dezembro de 2026: 4 chegaram, 1 entregues"]')).not.toBeNull();
    api.pace.and.returnValue(of(pace({ orders: 2, deliveries: 3 })));
    button('12 meses')!.click();
    harness.detectChanges();
    expect(api.pace).toHaveBeenCalledWith(12);
    expect(text()).toContain('Você entregou 1 pedido a mais do que recebeu');
  });

  it('counts from the request until there is working time to show', async () => {
    api.pace.and.returnValue(of(pace()));
    await open('/estudio/ritmo');
    expect(text()).toContain('12 dias em 3 entregas');
    button('Do começo à entrega')!.click();
    harness.detectChanges();
    expect(text()).toContain('passou a ser guardado agora');
    expect(text()).not.toContain('12 dias');

    await TestBed.inject(Router).navigateByUrl('/estudio');
    api.pace.and.returnValue(of(pace({ types: [{ ...pace().types[0], sinceStart: { days: 1, deliveries: 1 } }] })));
    await TestBed.inject(Router).navigateByUrl('/estudio/ritmo');
    harness.detectChanges();
    expect(text()).toContain('1 dia em 1 entrega');
  });

  it('says there is nothing to count instead of showing zeros', async () => {
    api.pace.and.returnValue(of(pace({ orders: 0, deliveries: 0, types: [] })));
    await open('/estudio/ritmo');
    expect(text()).toContain('Nada para contar neste período');
    expect(harness.routeNativeElement!.querySelector('studio-pace dl')).toBeNull();
  });

  describe('choosing who the order is for', () => {
    const known = { ...client(2, 'Zé Lobo', 'Paga adiantado'), totalOrders: 3 };
    const field = () => harness.routeNativeElement!.querySelector<HTMLInputElement>('[name=clientName]')!;
    const form = () => harness.routeNativeElement!.querySelector('dialog')!.textContent;
    const press = (key: string) => { const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }); field().dispatchEvent(event); harness.detectChanges(); return event; };
    const write = (value: string) => { field().value = value; field().dispatchEvent(new Event('input')); settle(); };

    beforeEach(() => api.clients.and.callFake((q) => {
      const items = 'ze lobo'.includes(q.toLowerCase().replace('é', 'e')) ? [known] : [];
      return of({ items, total: items.length, page: 1, pageSize: 6 });
    }));

    it('offers who orders the most, and picks by keyboard without sending the form', fakeAsync(() => {
      void open('/estudio');
      settle();
      button('Novo pedido')!.click();
      settle();
      expect(api.clients).toHaveBeenCalledWith('', 1, 6, 'FREQUENT');
      field().dispatchEvent(new Event('focus'));
      harness.detectChanges();
      expect(harness.routeNativeElement!.querySelector('[role=option]')?.textContent).toContain('3 pedidos');
      press('ArrowDown');
      expect(press('Enter').defaultPrevented).toBeTrue();
      settle();
      expect(field().value).toBe('Zé Lobo');
      expect(form()).toContain('Já é cliente, com 3 pedidos');
      expect(form()).toContain('Paga adiantado');
      expect(api.create).not.toHaveBeenCalled();
    }));

    it('tells a new client from one typed in another way', fakeAsync(() => {
      void open('/estudio');
      settle();
      button('Novo pedido')!.click();
      settle();
      write('ze lobo');
      expect(form()).toContain('Já é cliente');
      expect(form()).toContain('Se for outra pessoa');
      write('Teo');
      expect(form()).toContain('Cliente novo');
      expect(form()).not.toContain('Paga adiantado');
    }));

    it('closes the list on the first Escape and keeps the form', fakeAsync(() => {
      void open('/estudio');
      settle();
      button('Novo pedido')!.click();
      settle();
      field().dispatchEvent(new Event('focus'));
      harness.detectChanges();
      expect(press('Escape').defaultPrevented).toBeTrue();
      expect(field().getAttribute('aria-expanded')).toBe('false');
      expect(press('Escape').defaultPrevented).toBeFalse();
    }));

    it('starts with the client whose page is open, and with nobody elsewhere', fakeAsync(() => {
      void open('/estudio/clientes/2');
      settle();
      button('Novo pedido')!.click();
      settle();
      expect(field().value).toBe('Duda');
      button('Cancelar')!.click();
      void TestBed.inject(Router).navigateByUrl('/estudio');
      settle();
      button('Novo pedido')!.click();
      settle();
      expect(field().value).toBe('');
    }));
  });

  it('says how many orders are open and forgets it when the account leaves', async () => {
    await open('/estudio');
    expect(harness.routeNativeElement!.querySelector('[aria-label="Pedidos, 2 em aberto"]')).not.toBeNull();
    api.myAccess.and.returnValue(of({ allowed: false, tier: 'FREE', status: 'ACTIVE' } as any));
    user.next({ id: 8, name: 'Bia' });
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(text()).not.toContain('em aberto');
  });

  it('remembers the collapsed menu and keeps every page named', async () => {
    await open('/estudio');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('[aria-label="Recolher menu"]')!.click();
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('nav [aria-label="Clientes"]')?.getAttribute('title')).toBe('Clientes');
    expect(localStorage.getItem('brf.creators.menu-collapsed')).toBe('1');
  });

  it('shows the account photo, and the initial when it does not load', async () => {
    user.next({ id: 7, name: 'Ana', profileImageUrl: 'data:image/png;base64,quebrada' } as any);
    await open('/estudio');
    const photo = harness.routeNativeElement!.querySelector('studio-account-menu img');
    expect(photo).not.toBeNull();
    photo!.dispatchEvent(new Event('error'));
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('studio-account-menu img')).toBeNull();
    expect(harness.routeNativeElement!.querySelector('studio-account-menu button')?.textContent).toContain('A');
  });

  it('account menu closes on Escape without closing the open order, and on an outside click', async () => {
    await open('/estudio?pedido=1');
    const trigger = harness.routeNativeElement!.querySelector<HTMLButtonElement>('[aria-label="Conta de Ana"]')!;
    const menu = () => harness.routeNativeElement!.querySelector('#menu-da-conta');
    trigger.click();
    harness.detectChanges();
    expect(menu()?.textContent).toContain('Dados e privacidade');
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(menu()).toBeNull();
    expect(TestBed.inject(Router).url).toContain('pedido=1');
    trigger.click();
    harness.detectChanges();
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    harness.detectChanges();
    expect(menu()).toBeNull();
  });

  it('creates one message with the link and the code, and cancels both only after a second step', async () => {
    api.createOrderLink.and.returnValue(of(sharing({ linkToken: TOKEN, clientCode: '7K4M9-XQ2TB' })));
    api.cancelOrderLink.and.returnValue(of(sharing()));
    await open('/estudio/pedidos?pedido=1');
    button('Criar link')!.click();
    harness.detectChanges();
    expect(text()).toContain(`/encomenda#${TOKEN}`);
    expect(text()).toContain('use este código: 7K4M9-XQ2TB');
    button('Em inglês')!.click();
    harness.detectChanges();
    expect(text()).toContain('You can follow your order here');
    button('Cancelar link')!.click();
    harness.detectChanges();
    expect(text()).toContain('O link e o código param de funcionar');
    expect(api.cancelOrderLink).not.toHaveBeenCalled();
    button('Cancelar link')!.click();
    harness.detectChanges();
    expect(api.cancelOrderLink).toHaveBeenCalledOnceWith(1);
    expect(button('Criar link')).toBeTruthy();
  });

  it('leaves the code out of the message once somebody used it', () => {
    expect(clientMessage('https://x/#y', null, 'pt')).toBe('Dá para acompanhar sua encomenda por aqui:\nhttps://x/#y');
    expect(clientMessage('https://x/#y', null, 'en')).not.toContain('code');
  });

  it('keeps the other choices when one of them changes, and the box follows the server', async () => {
    api.sharing.and.returnValue(of(sharing({ hiddenFromAccount: true })));
    api.saveSharing.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    await open('/estudio/pedidos?pedido=1');
    const box = harness.routeNativeElement!.querySelectorAll<HTMLInputElement>('studio-visibility-options input')[1];
    box.click();
    harness.detectChanges();
    expect(api.saveSharing).toHaveBeenCalledOnceWith(1, { showSteps: true, showDue: true, showQueue: false, hiddenFromAccount: true });
    expect(box.checked).toBeFalse();
    expect(text()).toContain('Não deu para salvar a mudança');
  });

  it('never leaves one account looking at the other one\'s link', async () => {
    api.sharing.and.returnValue(of(sharing({ linkToken: TOKEN })));
    await open('/estudio/pedidos?pedido=1');
    api.sharing.and.returnValue(new Subject<CreatorSharing>());
    user.next({ id: 8, name: 'Bia' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.innerHTML).not.toContain(TOKEN);
  });

  it('replaces a code from the client page, and never shows it to another account', async () => {
    api.sharing.and.returnValue(of(sharing({ clientCode: '7K4M9-XQ2TB' })));
    api.newClientCode.and.returnValue(of(sharing({ clientCode: 'AAAAA-BBBBB' })));
    await open('/estudio/clientes/1');
    button('Trocar código')!.click();
    harness.detectChanges();
    expect(api.newClientCode).toHaveBeenCalledOnceWith(1);
    expect(text()).toContain('AAAAA-BBBBB');
    expect(text()).not.toContain('7K4M9-XQ2TB');
    api.client.and.returnValue(new Subject());
    user.next({ id: 8, name: 'Bia' });
    harness.detectChanges();
    expect(text()).not.toContain('AAAAA-BBBBB');
  });

  it('unlinks an account from the client page', async () => {
    api.sharing.and.returnValue(of(sharing({ account: { id: 5, name: 'Dudinha', username: 'duda.fur' } })));
    api.removeAccount.and.returnValue(of(undefined));
    await open('/estudio/clientes/1');
    button('Desvincular')!.click();
    harness.detectChanges();
    expect(api.removeAccount).not.toHaveBeenCalled();
    button('Desvincular')!.click();
    expect(api.removeAccount).toHaveBeenCalledOnceWith(5);
  });

  describe('showing progress', () => {
    const notices = { enabled: true, guildId: '5', guildName: 'Patronos', channelId: '6', channelName: 'fila', name: 'Zy', language: 'pt' as const,
      onStarted: false, onStep: true, onFinished: true, problem: null };
    let webhooks: jasmine.SpyObj<GuildWebhooksService>;
    const send = (label: string) => { button(label)!.click(); harness.detectChanges(); };

    beforeEach(() => {
      webhooks = jasmine.createSpyObj<GuildWebhooksService>('GuildWebhooksService', ['list']);
      webhooks.list.and.callFake((guildId) => of({ guildId, botCanManage: true, webhooks: [],
        channels: [{ id: '6', name: 'fila', canMentionEveryone: false }, { id: '8', name: 'avisos', canMentionEveryone: false }] }));
      TestBed.overrideProvider(GuildWebhooksService, { useValue: webhooks });
      TestBed.overrideProvider(ManagedServersService, { useValue: { getManagedServers: () => of([{ guildId: '5', name: 'Patronos', botOnline: true }, { guildId: '9', name: 'Outro', botOnline: true }]) } });
      api.publicQueue.and.returnValue(of({ enabled: false, handle: 'zyria', message: null, openOrders: 4 }));
      api.discordNotices.and.returnValue(of({ settings: null }));
    });

    it('opens the public queue only when asked, and explains a taken address', async () => {
      await open('/estudio/producao/andamento');
      expect(text()).not.toContain('Copiar');
      api.savePublicQueue.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
      send('Ligar fila pública');
      expect(api.savePublicQueue).toHaveBeenCalledOnceWith({ enabled: true, handle: 'zyria', message: null });
      expect(text()).toContain('já é de outra pessoa');
      api.savePublicQueue.and.returnValue(of({ enabled: true, handle: 'zyria', message: null, openOrders: 4 }));
      send('Ligar fila pública');
      expect(text()).toContain('/fila/zyria');
      expect(text()).toContain('Mostra 4 pedidos em aberto.');
    });

    it('asks for what is missing before creating anything in Discord', async () => {
      await open('/estudio/producao/andamento');
      send('Ligar avisos');
      expect(text()).toContain('Escolha o servidor e o canal.');
      expect(api.saveDiscordNotices).not.toHaveBeenCalled();
    });

    it('turning notices off ignores unfinished changes', async () => {
      api.discordNotices.and.returnValue(of({ settings: notices }));
      api.saveDiscordNotices.and.returnValue(of({ settings: { ...notices, enabled: false } }));
      await open('/estudio/producao/andamento');
      const name = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[name=name]')!;
      name.value = 'Pela metade'; name.dispatchEvent(new Event('input'));
      const off = Array.from(harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('studio-discord-notices button')).find((item) => item.textContent!.trim() === 'Desligar')!;
      off.click(); harness.detectChanges();
      expect(api.saveDiscordNotices).toHaveBeenCalledOnceWith({ enabled: false, guildId: '5', guildName: 'Patronos', channelId: '6', name: 'Zy', avatar: null,
        language: 'pt', onStarted: false, onStep: true, onFinished: true });
      expect(text()).toContain('Avisos desligados.');
    });

    it('says why the notices stopped', async () => {
      api.discordNotices.and.returnValue(of({ settings: { ...notices, enabled: false, problem: 'Você não administra mais esse servidor' } }));
      await open('/estudio/producao/andamento');
      expect(text()).toContain('Os avisos pararam. Você não administra mais esse servidor.');
    });

    it('never keeps one account settings on screen for another', async () => {
      api.discordNotices.and.returnValue(of({ settings: notices }));
      await open('/estudio/producao/andamento');
      expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('input[name=name]')!.value).toBe('Zy');
      api.discordNotices.and.returnValue(new Subject());
      api.publicQueue.and.returnValue(new Subject());
      user.next({ id: 8, name: 'Bia' });
      harness.detectChanges(); await harness.fixture.whenStable(); harness.detectChanges();
      expect(harness.routeNativeElement!.querySelector('input[name=name]')).toBeNull();
      expect(text()).not.toContain('zyria');
    });

    it('offers how the order appears only when something is public', async () => {
      await open('/estudio/pedidos?pedido=1');
      expect(text()).not.toContain('No Discord e na fila pública');
      api.sharing.and.callFake(() => of(sharing({ shownPublicly: true, publicMode: api.setPublicMode.calls.any() ? 'ANONYMOUS' : 'NAME' })));
      api.setPublicMode.and.returnValue(of(undefined));
      await harness.navigateByUrl('/estudio/pedidos?pedido=2');
      harness.detectChanges(); await harness.fixture.whenStable(); harness.detectChanges();
      const options = harness.routeNativeElement!.querySelectorAll<HTMLInputElement>('input[name=public-mode]');
      expect(options[0].checked).toBeTrue();
      options[1].click(); harness.detectChanges();
      expect(api.setPublicMode).toHaveBeenCalledOnceWith(2, 'ANONYMOUS');
      expect(options[1].checked).toBeTrue();
    });

    it('queues appear in orders only for artists who have them', async () => {
      await open('/estudio/pedidos');
      expect(text()).not.toContain('Principal');
      expect(button('+ Separar pedidos em filas')).toBeDefined();
      expect(api.commissions).toHaveBeenCalledWith('QUEUED', 1, 12);
    });

    it('filters by queue and moves an order', async () => {
      api.queues.and.returnValue(of([{ id: 3, name: 'Patreon', openOrders: 1 }]));
      api.moveToQueue.and.returnValue(of(undefined));
      await open('/estudio/pedidos?fila=3&pedido=1');
      expect(api.commissions).toHaveBeenCalledWith('QUEUED', 1, 12, 3);
      const select = Array.from(harness.routeNativeElement!.querySelectorAll('studio-order-panel label')).find((item) => item.textContent!.startsWith('Fila'))!.querySelector('select')!;
      select.selectedIndex = 1; select.dispatchEvent(new Event('change')); harness.detectChanges();
      expect(api.moveToQueue).toHaveBeenCalledOnceWith(1, 3);
      expect(text()).toContain('Pedido 1 foi para Patreon.');
    });

    const patreon = { id: 3, name: 'Patreon', openOrders: 1 };
    const submit = (value: string) => {
      const field = harness.routeNativeElement!.querySelector<HTMLInputElement>('studio-queue-tabs input')!;
      field.value = value; field.closest('form')!.dispatchEvent(new Event('submit')); harness.detectChanges();
    };
    const tabs = () => Array.from(harness.routeNativeElement!.querySelectorAll('[data-queue], [aria-label=Filas] [aria-pressed]')).map((item) => item.textContent!.replace(/\s+/g, ' ').trim());

    it('creates the first queue right in the orders and opens it', async () => {
      api.addQueue.and.returnValue(of([{ ...patreon, openOrders: 0 }]));
      await open('/estudio/pedidos');
      expect(tabs()).toEqual([]);
      send('+ Separar pedidos em filas');
      submit(' Patreon ');
      expect(api.addQueue).toHaveBeenCalledOnceWith('Patreon');
      await harness.fixture.whenStable(); harness.detectChanges();
      expect(TestBed.inject(Router).url).toContain('fila=3');
      expect(text()).toContain('Novo pedido nesta fila');
      expect(api.commissions).toHaveBeenCalledWith('QUEUED', 1, 12, 3);
    });

    it('counts each queue and says where each order is', async () => {
      api.queues.and.returnValue(of([patreon]));
      api.commissions.and.callFake((status) => of(status === null ? { ...page([]), total: 5 } : page(status === 'QUEUED' ? [order(1, { status: 'QUEUED', queueId: 3 }), order(2, { status: 'QUEUED' })] : [])));
      await open('/estudio/pedidos');
      expect(tabs()).toEqual(['Todas5', 'Principal4', 'Patreon1']);
      const cards = Array.from(harness.routeNativeElement!.querySelectorAll('article')).map((card) => card.textContent);
      expect(cards[0]).toContain('Patreon');
      expect(cards[1]).not.toContain('Principal');
    });

    it('explains a repeated name', async () => {
      api.queues.and.returnValue(of([patreon]));
      api.addQueue.and.returnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Você já tem uma fila com esse nome' } })));
      await open('/estudio/pedidos');
      send('+ Nova fila');
      submit('Patreon');
      expect(text()).toContain('Você já tem uma fila com esse nome.');
    });

    it('removing a queue says where its orders go and returns to all of them', async () => {
      api.queues.and.returnValue(of([patreon]));
      api.removeQueue.and.returnValue(of([]));
      await open('/estudio/pedidos?fila=3');
      send('Editar fila');
      send('Excluir');
      expect(text()).toContain('Os pedidos voltam para a fila Principal');
      api.queues.and.returnValue(of([]));
      send('Excluir fila');
      expect(api.removeQueue).toHaveBeenCalledOnceWith(3);
      await harness.fixture.whenStable();
      expect(TestBed.inject(Router).url).not.toContain('fila');
    });

    it('an old link to a queue that is gone shows every order', async () => {
      api.queues.and.returnValue(of([patreon]));
      await open('/estudio/pedidos?fila=99');
      expect(TestBed.inject(Router).url).not.toContain('fila');
    });
  });

  describe('bringing a Trello board', () => {
    const board = JSON.stringify({ name: 'Quadro', lists: [{ id: 'a', name: 'Fila', pos: 1 }, { id: 'b', name: 'Entregues', pos: 2 }],
      cards: [{ id: '6a00a0f00000000000000001', idList: 'a', name: 'Lua 2', pos: 1 }, { id: '6a00a0f00000000000000002', idList: 'a', name: 'Sol', pos: 2 }, { id: '6a00a0f00000000000000003', idList: 'b', name: 'Velho', pos: 1 }] });
    const choose = async (content: string) => {
      const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[type=file]')!;
      const files = new DataTransfer();
      files.items.add(new File([content], 'quadro.json'));
      input.files = files.files;
      input.dispatchEvent(new Event('change'));
      for (let round = 0; round < 5; round++) { await new Promise((next) => setTimeout(next, 10)); harness.detectChanges(); }
    };

    it('sends only what was chosen and says how it went', async () => {
      api.importOrders.and.returnValue(of({ created: 1, skipped: 1 }));
      await open('/estudio/importar');
      await choose('não é um quadro');
      expect(text()).toContain('não é um quadro exportado do Trello');
      await choose(board);
      expect(button('Trazer 2 pedidos')).toBeDefined();
      button('Trazer 2 pedidos')!.click(); harness.detectChanges();
      const [group, ...others] = api.importOrders.calls.mostRecent().args[0];
      expect(others).toEqual([]);
      expect([group.queue, group.status, group.orders.map((item) => [item.title, item.clientName])]).toEqual([null, 'QUEUED', [['Lua 2', 'Lua'], ['Sol', 'Sol']]]);
      expect(text()).toContain('1 pedido chegou');
      expect(text()).toContain('1 já estava aqui');
    });

    it('forgets the board when the account changes', async () => {
      await open('/estudio/importar');
      await choose(board);
      expect(text()).toContain('Lua 2');
      user.next({ id: 8, name: 'Bia' });
      harness.detectChanges(); await harness.fixture.whenStable(); harness.detectChanges();
      expect(text()).not.toContain('Lua 2');
    });
  });
});
