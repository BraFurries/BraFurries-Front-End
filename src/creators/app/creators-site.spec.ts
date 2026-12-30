import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Location } from '@angular/common';
import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, Routes, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BehaviorSubject, of } from 'rxjs';
import { PublicAnalyticsComponent } from '../../app/core/analytics/public-analytics.component';
import { UserService } from '../../app/core/services/user.service';
import { TOOL_SITE } from '../../app/core/tool-site/tool-site';
import { ToolSiteSessionService } from '../../app/core/tool-site/tool-site-session.service';
import { CREATOR_STUDIO_BASE } from '../../app/modules/dashboard/creators/creator-studio-base';
import { CreatorsAppComponent } from './creators-app.component';
import { creatorsRoutes } from './creators-routes';
import { CreatorsLandingComponent } from './pages/landing.component';
import { CreatorsLoginComponent } from './pages/login.component';

@Component({ standalone: true, template: '' })
class BlankComponent {}

describe('Creators site', () => {
  const site = { provide: TOOL_SITE, useValue: { id: 'creators', home: '/estudio' } };

  it('keeps the rest of the address when an old studio link is opened', async () => {
    const redirect = creatorsRoutes.find(route => route.path === 'painel/creators')!;
    const routes: Routes = [redirect, { path: 'estudio', children: [{ path: '**', component: BlankComponent }] }];
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/painel/creators/pedido/11');
    expect(TestBed.inject(Router).url).toBe('/estudio/pedido/11');
  });

  it('protects the studio and leaves the front page open', () => {
    const route = (path: string) => creatorsRoutes.find(item => item.path === path)!;
    expect(route('estudio').canActivate?.length).toBe(1);
    expect(route('').canActivate).toBeUndefined();
  });

  it('loads the studio screens with links inside this site', async () => {
    const user = { id: 7, name: 'Ana' };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(creatorsRoutes), provideHttpClient(), provideHttpClientTesting(), site,
        { provide: CREATOR_STUDIO_BASE, useValue: '/estudio' },
        { provide: UserService, useValue: {
          user$: new BehaviorSubject(user), getUser: () => user, ensureValidSession: () => of(true), hasRecoverableSession: () => false
        } }
      ]
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/estudio');
    const http = TestBed.inject(HttpTestingController);
    http.match(request => request.url.endsWith('/access'))
      .forEach(request => request.flush({ allowed: false, tier: 'FREE', status: 'ACTIVE', sourceKind: 'INVITE', expiresAtUtc: null }));
    harness.detectChanges();
    const links = Array.from(harness.routeNativeElement!.querySelectorAll('a')).map(link => link.getAttribute('href'));
    expect(links).toContain('/estudio/producao/dados');
    expect(links.some(link => link?.startsWith('/painel'))).toBeFalse();
  });

  it('opens a studio address without drawing the public header first', () => {
    const frame = (path: string) => {
      TestBed.resetTestingModule().overrideComponent(CreatorsAppComponent, { remove: { imports: [PublicAnalyticsComponent] }, add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] } });
      TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Location, useValue: { path: () => path, subscribe: () => ({ unsubscribe: () => undefined }), prepareExternalUrl: (url: string) => url } },
        { provide: UserService, useValue: { user$: of(null) } }, { provide: ToolSiteSessionService, useValue: {} }] });
      const fixture = TestBed.createComponent(CreatorsAppComponent);
      fixture.detectChanges();
      return !!fixture.nativeElement.querySelector('header');
    };
    expect(['/estudio', '/estudio/pedidos?pedido=1', '/painel/creators/pedido/1'].map(frame)).toEqual([false, false, false]);
    expect(['', '/entrar', '/estudioso'].map(frame)).toEqual([true, true, true]);
  });

  describe('shared session', () => {
    beforeEach(() => { sessionStorage.clear(); localStorage.removeItem('creators.handoff.paused'); });
    afterEach(() => { sessionStorage.clear(); localStorage.removeItem('creators.handoff.paused'); });

    it('asks BraFurries for the session on the Creators path, once per tab', async () => {
      TestBed.configureTestingModule({ providers: [site] });
      const service = TestBed.inject(ToolSiteSessionService);
      const redirect = spyOn(service as any, 'redirect');
      expect(service.canTrySilently()).toBeTrue();
      await service.start('/estudio/pedido/11', false);

      const url = new URL(redirect.calls.mostRecent().args[0] as string);
      expect(url.pathname).toBe('/auth/creators');
      expect(url.searchParams.get('return')).toBe('/estudio/pedido/11');
      expect(url.searchParams.has('entrar')).toBeFalse();
      expect(service.canTrySilently()).toBeFalse();
      expect(service.takeVerifier()?.length).toBe(43);
      expect(service.takeVerifier()).toBeNull();
    });

    it('does not sign back in silently after signing out', () => {
      TestBed.configureTestingModule({ providers: [site] });
      const service = TestBed.inject(ToolSiteSessionService);
      service.pause();
      expect(service.canTrySilently()).toBeFalse();
      expect(localStorage.getItem('coddy.handoff.paused')).toBeNull();
    });
  });

  it('login refuses return addresses outside the site', () => {
    const handoff = jasmine.createSpyObj<ToolSiteSessionService>('ToolSiteSessionService', ['start', 'resume']);
    handoff.start.and.resolveTo();
    TestBed.configureTestingModule({
      imports: [CreatorsLoginComponent],
      providers: [
        provideRouter([]),
        { provide: UserService, useValue: { getAccessToken: () => null } },
        { provide: ToolSiteSessionService, useValue: handoff },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '//evil.example', erro: 'falha' }) } } }
      ]
    });
    const fixture = TestBed.createComponent(CreatorsLoginComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    fixture.componentInstance.brafurries();
    expect(handoff.start).toHaveBeenCalledOnceWith('/estudio', true);
  });

  it('front page says the pilot is by invitation', () => {
    TestBed.configureTestingModule({
      imports: [CreatorsLandingComponent],
      providers: [provideRouter([]), { provide: UserService, useValue: { user$: of(null) } }]
    });
    const fixture = TestBed.createComponent(CreatorsLandingComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Em piloto, por convite');
    expect(fixture.nativeElement.textContent).toContain('Entrar no estúdio');
  });

  it('login unlocks the buttons when the visitor comes back with the browser', () => {
    TestBed.configureTestingModule({
      imports: [CreatorsLoginComponent],
      providers: [
        provideRouter([]),
        { provide: UserService, useValue: { getAccessToken: () => null } },
        { provide: ToolSiteSessionService, useValue: { start: () => Promise.resolve() } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ returnUrl: '/estudio/ritmo' }) } } }
      ]
    });
    const fixture = TestBed.createComponent(CreatorsLoginComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('você volta para a página que abriu');
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    fixture.detectChanges();
    expect(button.disabled).toBeFalse();
  });
});
