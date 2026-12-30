import { HttpErrorResponse } from '@angular/common/http';
import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { LOCALE_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CreatorCommission, CreatorCommissionStep, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { UserService } from '../../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../../app/core/tool-site/tool-site-session.service';
import { CREATOR_STUDIO_BASE } from '../../../app/modules/dashboard/creators/creator-studio-base';
import { addDays, dueLabel, localToday, nextAction, progressOf, stageLabel } from './order-progress';
import { studioRoutes } from './studio-routes';

const order = (id: number, change: Partial<CreatorCommission> = {}): CreatorCommission => ({
  id, title: `Pedido ${id}`, clientName: 'Duda', description: null, privateNotes: null, requestedOn: '2026-12-01', dueOn: null,
  artTypeId: null, status: 'IN_PROGRESS', createdAtUtc: '', updatedAtUtc: '', completedAtUtc: null,
  currentStageName: 'Lineart', totalSteps: 3, completedSteps: 1, ...change
} as CreatorCommission);
const step = (id: number, name: string, status: CreatorCommissionStep['status']): CreatorCommissionStep => ({
  id, commissionId: 1, name, position: id, stageDefinitionId: id, status, notes: 'nota', completedAtUtc: null
} as unknown as CreatorCommissionStep);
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

  beforeEach(() => {
    registerLocaleData(localePt);
    api = jasmine.createSpyObj<CreatorStudioService>('CreatorStudioService', ['myAccess', 'commissions', 'calendar', 'unplannedCalendar',
      'retention', 'artTypes', 'workflows', 'stageDefinitions', 'commissionSteps', 'moveCommissionToStep', 'updateCommissionStep',
      'changeStatus', 'findCommission', 'references', 'create']);
    api.myAccess.and.returnValue(of({ allowed: true, tier: 'PRO', status: 'ACTIVE' } as any));
    api.commissions.and.callFake((status) => of(page(status === 'IN_PROGRESS' ? [order(1), order(2)] : [])));
    api.calendar.and.returnValue(of({ items: [], hasMore: false } as any));
    api.retention.and.returnValue(of({ commissions: [] } as any));
    api.artTypes.and.returnValue(of([]));
    api.workflows.and.returnValue(of([]));
    api.references.and.returnValue(of([]));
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
      dueOn: null, description: null, privateNotes: null, workflowId: null });
    expect(harness.routeNativeElement!.querySelector('dialog')).toBeNull();
    expect(text()).toContain('Badge entrou na fila');
  });
});
