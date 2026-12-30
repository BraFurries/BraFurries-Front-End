import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { CommunityContextService } from '../../app/core/services/community-context.service';
import { UserService } from '../../app/core/services/user.service';
import { TOOL_SITE } from '../../app/core/tool-site/tool-site';
import { toolSiteSessionGuard } from '../../app/core/tool-site/tool-site-session.guard';
import { ToolSiteSessionService } from '../../app/core/tool-site/tool-site-session.service';
import { ToolSiteHandoffReturnComponent } from '../../app/core/tool-site/handoff-return.component';
import { CoddyServersComponent } from './pages/servers.component';
import { CoddyLegalComponent } from './pages/legal.component';
import { coddyRoutes } from './coddy-routes';
import { ActivatedRoute } from '@angular/router';

describe('Coddy site', () => {
  let users: jasmine.SpyObj<UserService>;
  let handoff: jasmine.SpyObj<ToolSiteSessionService>;

  beforeEach(() => {
    users = jasmine.createSpyObj<UserService>('UserService',
      ['ensureValidSession', 'hasRecoverableSession', 'completeSessionHandoff']);
    handoff = jasmine.createSpyObj<ToolSiteSessionService>('ToolSiteSessionService',
      ['canTrySilently', 'start', 'takeVerifier', 'resume', 'pause']);
    handoff.start.and.resolveTo();
  });

  describe('session guard', () => {
    function run(url: string): Promise<boolean | UrlTree> {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: UserService, useValue: users },
          { provide: ToolSiteSessionService, useValue: handoff }
        ]
      });
      return TestBed.runInInjectionContext(() => firstValueFrom(
        toolSiteSessionGuard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot) as Observable<boolean | UrlTree>
      ));
    }

    it('lets a signed-in person through', async () => {
      users.ensureValidSession.and.returnValue(of(true));
      expect(await run('/servidores')).toBeTrue();
      expect(handoff.start).not.toHaveBeenCalled();
    });

    it('silently picks up the BraFurries session once', async () => {
      users.ensureValidSession.and.returnValue(of(false));
      users.hasRecoverableSession.and.returnValue(false);
      handoff.canTrySilently.and.returnValue(true);
      expect(await run('/servidores/7/1')).toBeFalse();
      expect(handoff.start).toHaveBeenCalledWith('/servidores/7/1', false);
    });

    it('falls back to the Coddy login after the silent attempt', async () => {
      users.ensureValidSession.and.returnValue(of(false));
      users.hasRecoverableSession.and.returnValue(false);
      handoff.canTrySilently.and.returnValue(false);
      const result = await run('/servidores');
      expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/entrar?returnUrl=%2Fservidores');
    });
  });

  describe('handoff return', () => {
    let router: Router;

    function open(hash: string): void {
      window.history.replaceState(null, '', `${window.location.pathname}${hash}`);
      TestBed.configureTestingModule({
        imports: [ToolSiteHandoffReturnComponent],
        providers: [
          { provide: TOOL_SITE, useValue: { id: 'coddy', home: '/servidores' } },
          provideRouter([]),
          { provide: UserService, useValue: users },
          { provide: ToolSiteSessionService, useValue: handoff }
        ]
      });
      router = TestBed.inject(Router);
      spyOn(router, 'navigateByUrl').and.resolveTo(true);
      spyOn(router, 'navigate').and.resolveTo(true);
      TestBed.createComponent(ToolSiteHandoffReturnComponent).detectChanges();
    }

    it('exchanges the code with the stored verifier and strips it from the URL', () => {
      handoff.takeVerifier.and.returnValue('verifier');
      users.completeSessionHandoff.and.returnValue(of({ id: 1, name: 'Ana' } as any));
      open('#code=abc&return=%2Fservidores%2F7%2F1');

      expect(window.location.hash).toBe('');
      expect(users.completeSessionHandoff).toHaveBeenCalledWith('abc', 'verifier');
      expect(handoff.resume).toHaveBeenCalled();
      expect(router.navigateByUrl).toHaveBeenCalledWith('/servidores/7/1', { replaceUrl: true });
    });

    it('goes to the Coddy login when BraFurries had no session', () => {
      handoff.takeVerifier.and.returnValue('verifier');
      open('#erro=sem-sessao&return=%2Fservidores');
      expect(users.completeSessionHandoff).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/entrar'],
        { queryParams: { returnUrl: '/servidores' }, replaceUrl: true });
    });

    it('never exchanges a code without this tab\'s verifier', () => {
      handoff.takeVerifier.and.returnValue(null);
      open('#code=abc&return=%2F%2Fevil.example');
      expect(users.completeSessionHandoff).not.toHaveBeenCalled();
      expect(router.navigate).toHaveBeenCalledWith(['/entrar'],
        { queryParams: { returnUrl: '/servidores' }, replaceUrl: true });
    });

    it('reports a rejected exchange', () => {
      handoff.takeVerifier.and.returnValue('verifier');
      users.completeSessionHandoff.and.returnValue(throwError(() => new Error('401')));
      open('#code=abc&return=%2Fservidores');
      expect(router.navigate).toHaveBeenCalledWith(['/entrar'],
        { queryParams: { returnUrl: '/servidores', erro: 'falha' }, replaceUrl: true });
    });
  });

  describe('server list', () => {
    const community = (communityId: number) => ({ communityId, name: `C${communityId}`, ownedByMe: true, ownerAssigned: true, member: true, networks: [] });
    const server = (guildId: string) => ({ guildId, name: `Servidor ${guildId}`, botOnline: true });

    function render(targets: any[], available = true) {
      const context = jasmine.createSpyObj<CommunityContextService>('CommunityContextService', ['listManagedServerTargets']);
      context.listManagedServerTargets.and.returnValue(of({ available, targets }));
      TestBed.configureTestingModule({
        imports: [CoddyServersComponent],
        providers: [provideRouter([]), { provide: CommunityContextService, useValue: context }]
      });
      const router = TestBed.inject(Router);
      spyOn(router, 'navigate').and.resolveTo(true);
      const fixture = TestBed.createComponent(CoddyServersComponent);
      fixture.detectChanges();
      return { fixture, router };
    }

    it('lists servers from every Community and links straight to them', () => {
      const { fixture } = render([
        { community: community(7), server: server('111') },
        { community: community(9), server: server('222') }
      ]);
      const links = Array.from(fixture.nativeElement.querySelectorAll('li a')) as HTMLAnchorElement[];
      expect(links.map(link => link.getAttribute('href'))).toEqual(['/servidores/7/111', '/servidores/9/222']);
    });

    it('opens the only server directly', () => {
      const { router } = render([{ community: community(7), server: server('111') }]);
      expect(router.navigate).toHaveBeenCalledWith(['/servidores', 7, '111'], { replaceUrl: true });
    });

    it('explains how to add the bot when there is nothing to configure', () => {
      const { fixture } = render([]);
      expect(fixture.nativeElement.textContent).toContain('Nenhum servidor para configurar');
    });

    it('shows an error when managed servers could not be loaded', () => {
      const { fixture } = render([], false);
      expect(fixture.nativeElement.textContent).toContain('Não foi possível carregar seus servidores');
    });
  });

  describe('legal pages', () => {
    const render = (doc: string) => {
      TestBed.configureTestingModule({
        imports: [CoddyLegalComponent],
        providers: [provideRouter([]), { provide: ActivatedRoute, useValue: { snapshot: { data: { doc } } } }]
      });
      const fixture = TestBed.createComponent(CoddyLegalComponent);
      fixture.detectChanges();
      return fixture.nativeElement.textContent as string;
    };

    it('privacy policy states what is stored, what is not and how to ask for deletion', () => {
      const text = render('privacy');
      expect(text).toContain('Política de Privacidade do Coddy');
      expect(text).toContain('não guarda o texto das suas mensagens');
      expect(text).toContain('OpenAI');
      expect(text).toContain('até 90 dias');
      expect(text).toContain('privacidade@brafurries.com.br');
    });

    it('terms of use cover age, virtual coins and the Discord rules', () => {
      const text = render('terms');
      expect(text).toContain('Termos de Uso do Coddy');
      expect(text).toContain('idade mínima exigida pelo Discord');
      expect(text).toContain('Não têm valor em dinheiro');
    });

    it('has public routes, including the English aliases used in the Discord settings', () => {
      const paths = coddyRoutes.map(route => route.path);
      expect(paths).toContain('privacidade');
      expect(paths).toContain('termos');
      expect(coddyRoutes.find(route => route.path === 'privacy')?.redirectTo).toBe('privacidade');
      expect(coddyRoutes.find(route => route.path === 'termos')?.canActivate).toBeUndefined();
    });
  });
});
