import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CreatorOrdersService, FollowedOrders, TrackedOrder, isOrderToken, orderLink } from '../../core/services/creator-orders.service';
import { SeoService } from '../../core/services/seo-service.service';
import { UserService } from '../../core/services/user.service';
import { MyOrdersComponent } from './my-orders.component';
import { OrderLinkComponent } from './order-link.component';
import { trackingDate, trackingSummary } from './order-tracking-texts';

const TOKEN = 'b'.repeat(64);
const view = (change: Partial<TrackedOrder> = {}): TrackedOrder => ({
  title: 'Ref sheet do Pingo', artistName: 'Zy', status: 'IN_PROGRESS', requestedOn: '2026-12-01', deliveredAtUtc: null, currentStep: 'Cores',
  steps: [{ name: 'Rascunho', state: 'DONE' }, { name: 'Cores', state: 'CURRENT' }], dueOn: null, queuePosition: null, ...change
});

describe('order tracking', () => {
  let api: jasmine.SpyObj<CreatorOrdersService>;
  let user: BehaviorSubject<{ id: number } | null>;
  let harness: RouterTestingHarness;
  const text = () => harness.routeNativeElement!.textContent ?? '';
  const button = (label: string) => Array.from(harness.routeNativeElement!.querySelectorAll('button')).find((item) => item.textContent?.trim() === label);

  const typeCode = (code: string) => {
    const field = harness.routeNativeElement!.querySelector<HTMLInputElement>('input[name=codigo]')!;
    field.value = code;
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();
  };

  beforeEach(() => {
    localStorage.setItem('brf.order-language', 'pt');
    sessionStorage.removeItem('brf.order-to-follow');
    api = jasmine.createSpyObj<CreatorOrdersService>('CreatorOrdersService', ['view', 'followState', 'redeem', 'followed', 'leave']);
    api.view.and.returnValue(of(view()));
    api.followState.and.returnValue(of({ state: 'NONE' }));
    api.redeem.and.returnValue(of({ artistName: 'Zy' }));
    user = new BehaviorSubject<{ id: number } | null>(null);
    TestBed.configureTestingModule({ providers: [
      provideRouter([{ path: 'encomenda', component: OrderLinkComponent }, { path: 'login', children: [] }, { path: 'minhas', component: MyOrdersComponent }]),
      { provide: CreatorOrdersService, useValue: api }, { provide: UserService, useValue: { user$: user } },
      { provide: SeoService, useValue: { updateMetaTags: () => undefined } }
    ] });
  });
  afterEach(() => { localStorage.removeItem('brf.order-language'); sessionStorage.removeItem('brf.order-to-follow'); });

  async function open(url: string): Promise<void> {
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('builds an address whose secret never reaches a server', () => {
    const url = new URL(orderLink(TOKEN));
    expect([url.pathname, url.search, url.hash]).toEqual(['/encomenda', '', `#${TOKEN}`]);
    expect(isOrderToken(TOKEN.toUpperCase())).toBeFalse();
  });

  it('opens without an account and shows where the order is', async () => {
    await open(`/encomenda#${TOKEN}`);
    expect(api.view).toHaveBeenCalledOnceWith(TOKEN);
    expect(api.followState).not.toHaveBeenCalled();
    expect(harness.routeNativeElement!.querySelector('[aria-current=step]')!.textContent).toContain('Cores');
    expect(text()).not.toContain('Previsão de entrega');
    expect(TestBed.inject(Router).url).toContain(TOKEN); // It can be saved and opened again.
  });

  it('switches every label to English and keeps the artist\'s words', async () => {
    await open(`/encomenda#${TOKEN}`);
    button('English')!.click();
    harness.detectChanges();
    expect(text()).toContain('In progress');
    expect(text()).toContain('Rascunho');
    expect(text()).not.toContain('Em produção');
    expect(localStorage.getItem('brf.order-language')).toBe('en');
  });

  it('tells a cancelled link from a failure', async () => {
    api.view.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    await open(`/encomenda#${TOKEN}`);
    expect(text()).toContain('Este link não está disponível');
    api.view.and.returnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    await harness.navigateByUrl(`/encomenda#${'c'.repeat(64)}`);
    harness.detectChanges();
    button('Tentar de novo')!.click();
    api.view.and.returnValue(of(view()));
    button('Tentar de novo')!.click();
    harness.detectChanges();
    expect(text()).toContain('Ref sheet do Pingo');
  });

  it('asks for the link again when the address came incomplete', async () => {
    await open('/encomenda');
    expect(api.view).not.toHaveBeenCalled();
    expect(text()).toContain('Este link não está disponível');
  });

  it('signs in without either secret in the address and then uses the code', async () => {
    await open(`/encomenda#${TOKEN}`);
    typeCode('7k4m9-xq2tb');
    button('Entrar e acompanhar')!.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/login?returnUrl=%2Fencomenda');
    expect(api.redeem).not.toHaveBeenCalled();
    user.next({ id: 3 });
    await harness.navigateByUrl('/encomenda');
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(api.redeem).toHaveBeenCalledOnceWith('7k4m9-xq2tb');
    expect(text()).toContain('Você acompanha suas encomendas com Zy');
    expect(sessionStorage.getItem('brf.order-to-follow')).toBeNull();
  });

  it('keeps a wrong code on screen and says what to do', async () => {
    user.next({ id: 3 });
    api.redeem.and.returnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    await open(`/encomenda#${TOKEN}`);
    typeCode('AAAAA-BBBBB');
    button('Acompanhar')!.click();
    harness.detectChanges();
    expect(text()).toContain('já foi usado. Peça outro ao artista');
    expect(harness.routeNativeElement!.querySelector<HTMLInputElement>('input[name=codigo]')!.value).toBe('AAAAA-BBBBB');
    typeCode('AAAAA-BBBBC');
    expect(text()).not.toContain('já foi usado');
  });

  it('takes a code in the orders page too', async () => {
    api.followed.and.returnValue(of({ artists: [], orders: [] } as FollowedOrders));
    user.next({ id: 3 });
    await open('/minhas');
    typeCode('7K4M9-XQ2TB');
    button('Acompanhar')!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(api.redeem).toHaveBeenCalledOnceWith('7K4M9-XQ2TB');
    expect(api.followed).toHaveBeenCalledTimes(2);
    expect(text()).toContain('Agora você acompanha suas encomendas com Zy');
  });

  it('lists orders by situation and drops them when the account changes', async () => {
    const all: FollowedOrders = { artists: [{ id: 1, artistName: 'Zy' }],
      orders: [{ id: 1, followId: 1, order: view() }, { id: 2, followId: 1, order: view({ title: 'Ícone', status: 'COMPLETED', deliveredAtUtc: '2026-11-02T12:00:00' }) }] };
    api.followed.and.returnValue(of(all));
    user.next({ id: 3 });
    await open('/minhas');
    expect(Array.from(harness.routeNativeElement!.querySelectorAll('h2')).map((item) => item.textContent)).toEqual(['Em andamento', 'Entregues', 'Artistas que você acompanha', 'Tenho um código']);
    api.followed.and.returnValue(new Subject<FollowedOrders>());
    user.next({ id: 4 });
    harness.detectChanges();
    expect(text()).not.toContain('Ref sheet do Pingo');
  });

  it('stops following only after a second step', async () => {
    api.followed.and.returnValue(of({ artists: [{ id: 9, artistName: 'Zy' }], orders: [] } as FollowedOrders));
    api.leave.and.returnValue(of(undefined));
    user.next({ id: 3 });
    await open('/minhas');
    button('Deixar de acompanhar')!.click();
    harness.detectChanges();
    expect(api.leave).not.toHaveBeenCalled();
    button('Confirmar')!.click();
    expect(api.leave).toHaveBeenCalledOnceWith(9);
    expect(api.followed).toHaveBeenCalledTimes(1);
  });

  it('writes dates and situations in the reader\'s language', () => {
    expect(trackingDate('2026-12-01', 'pt')).toBe('1 de dezembro de 2026');
    expect(trackingDate('2026-12-01', 'en')).toBe('December 1, 2026');
    expect(trackingSummary(view(), 'pt')).toBe('Cores');
    expect(trackingSummary(view({ status: 'QUEUED', currentStep: null, queuePosition: 2 }), 'en')).toBe('In the queue, place 2');
  });
});
