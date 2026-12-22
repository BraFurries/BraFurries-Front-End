import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { UserService } from '../../../core/services/user.service';
import { CoddyHandoffComponent } from './coddy-handoff.component';

const CHALLENGE = 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM';

describe('CoddyHandoffComponent', () => {
  let users: jasmine.SpyObj<UserService>;
  let router: jasmine.SpyObj<Router>;
  let redirects: string[];

  function create(query: Record<string, string>): CoddyHandoffComponent {
    TestBed.configureTestingModule({
      imports: [CoddyHandoffComponent],
      providers: [
        { provide: UserService, useValue: users },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } }
      ]
    });
    const fixture = TestBed.createComponent(CoddyHandoffComponent);
    const component = fixture.componentInstance;
    spyOn(component as any, 'redirect').and.callFake((url: string) => redirects.push(url));
    fixture.detectChanges();
    return component;
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }

  beforeEach(() => {
    redirects = [];
    users = jasmine.createSpyObj<UserService>('UserService', ['ensureValidSession', 'requestSessionHandoff']);
    router = jasmine.createSpyObj<Router>('Router', ['navigate'], { url: '/auth/coddy?challenge=x' });
  });

  it('hands a signed-in session to the Coddy site in the URL fragment', async () => {
    users.ensureValidSession.and.returnValue(of(true));
    users.requestSessionHandoff.and.returnValue(of({ code: 'the-code', expires_in: 60 }));
    create({ challenge: CHALLENGE, return: '/servidores/7/123/overview' });
    await settle();

    expect(users.requestSessionHandoff).toHaveBeenCalledWith(environment.coddySiteUrl, CHALLENGE);
    expect(redirects).toEqual([
      `${environment.coddySiteUrl}/auth/retorno#code=the-code&return=%2Fservidores%2F7%2F123%2Foverview`
    ]);
  });

  it('sends anonymous visitors straight back without a login', async () => {
    users.ensureValidSession.and.returnValue(of(false));
    create({ challenge: CHALLENGE });
    await settle();

    expect(users.requestSessionHandoff).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
    expect(redirects).toEqual([`${environment.coddySiteUrl}/auth/retorno#erro=sem-sessao&return=%2Fservidores`]);
  });

  it('shows the BraFurries login when Coddy asked for it', async () => {
    users.ensureValidSession.and.returnValue(of(false));
    create({ challenge: CHALLENGE, entrar: '1' });
    await settle();

    expect(router.navigate).toHaveBeenCalledWith(['/login'],
      { queryParams: { returnUrl: '/auth/coddy?challenge=x' }, replaceUrl: true });
    expect(redirects).toEqual([]);
  });

  it('refuses malformed challenges and unsafe return paths', async () => {
    users.ensureValidSession.and.returnValue(of(true));
    create({ challenge: 'nope', return: '//evil.example' });
    await settle();

    expect(users.requestSessionHandoff).not.toHaveBeenCalled();
    expect(redirects).toEqual([`${environment.coddySiteUrl}/auth/retorno#erro=pedido-invalido&return=%2Fservidores`]);
  });

  it('reports a failed code request back to Coddy', async () => {
    users.ensureValidSession.and.returnValue(of(true));
    users.requestSessionHandoff.and.returnValue(throwError(() => new Error('429')));
    create({ challenge: CHALLENGE });
    await settle();

    expect(redirects).toEqual([`${environment.coddySiteUrl}/auth/retorno#erro=falha&return=%2Fservidores`]);
  });
});
