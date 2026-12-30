import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { CreatorPublicQueueService, PublicOrder, PublicQueue } from '../../core/services/creator-public-queue.service';
import { CreatorQueueComponent } from './creator-queue.component';

const item = (title: string | null, change: Partial<PublicOrder> = {}): PublicOrder =>
  ({ title, kind: null, queue: null, step: null, stepsDone: null, stepsTotal: null, finishedOn: null, ...change });
const queue: PublicQueue = {
  artistName: 'Zyria', message: 'Fechada por enquanto', paused: [],
  working: [item('Dragão', { step: 'Lineart', stepsDone: 1, stepsTotal: 4 }), item(null, { kind: 'Fullbody' })],
  waiting: [{ name: null, orders: Array.from({ length: 13 }, (_, index) => item(index === 11 ? 'Árvore' : `Pedido ${index + 1}`)) }, { name: 'Patreon', orders: [item('Lua')] }],
  finished: [item('Teo', { finishedOn: '2026-12-27' })]
};

describe('public creator queue', () => {
  let service: jasmine.SpyObj<CreatorPublicQueueService>;
  let harness: RouterTestingHarness;
  const page = () => harness.routeNativeElement!;
  const press = (label: string) => { Array.from(page().querySelectorAll('button')).find((button) => button.textContent!.trim() === label)!.click(); harness.detectChanges(); };

  async function open(): Promise<void> {
    harness = await RouterTestingHarness.create('/fila/Zyria');
    harness.detectChanges(); await harness.fixture.whenStable(); harness.detectChanges();
  }

  beforeEach(() => {
    localStorage.setItem('brf.order-language', 'pt');
    service = jasmine.createSpyObj<CreatorPublicQueueService>('CreatorPublicQueueService', ['open']);
    service.open.and.returnValue(of(queue));
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'fila/:endereco', component: CreatorQueueComponent }]), { provide: CreatorPublicQueueService, useValue: service }] });
  });
  afterEach(() => localStorage.removeItem('brf.order-language'));

  it('shows the work, each queue with its own places and anonymous orders', async () => {
    await open();
    expect(service.open).toHaveBeenCalledOnceWith('zyria');
    const text = page().textContent!;
    expect(text).toContain('Fila de Zyria');
    expect(text).toContain('1 de 4');
    expect(text).toContain('Anônimo (Fullbody)');
    expect(text).toContain('Fila principal');
    expect(text).toContain('27 de dezembro');
    expect(Array.from(page().querySelectorAll('ol li')).pop()!.textContent).toBe('1Lua');
    expect(text).not.toContain('Pedido 13');
    press('Ver os outros 3');
    expect(page().textContent).toContain('Pedido 13');
  });

  it('finds an order without accents and keeps its real place', async () => {
    await open();
    const search = page().querySelector<HTMLInputElement>('input[type=search]')!;
    search.value = 'arvore'; search.dispatchEvent(new Event('input')); harness.detectChanges();
    expect(Array.from(page().querySelectorAll('ol li')).map((line) => line.textContent)).toEqual(['12Árvore']);
    search.value = 'nada'; search.dispatchEvent(new Event('input')); harness.detectChanges();
    expect(page().textContent).toContain('Nenhum pedido com esse nome.');
  });

  it('is available in English', async () => {
    await open();
    press('English');
    expect(page().textContent).toContain("Zyria's queue");
    expect(page().textContent).toContain('Anonymous (Fullbody)');
    expect(localStorage.getItem('brf.order-language')).toBe('en');
  });

  it('tells a closed queue from a failure', async () => {
    service.open.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    await open();
    expect(page().textContent).toContain('Esta fila não está disponível');
    service.open.and.returnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    await harness.navigateByUrl('/fila/outra');
    harness.detectChanges(); await harness.fixture.whenStable(); harness.detectChanges();
    press('Tentar de novo'); await harness.fixture.whenStable();
    expect(service.open).toHaveBeenCalledTimes(3);
  });
});
