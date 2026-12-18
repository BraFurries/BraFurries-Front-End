import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AccessInvitePreview, AccessInviteService } from '../../../core/services/access-invite.service';
import { SeoService } from '../../../core/services/seo-service.service';
import { UserService } from '../../../core/services/user.service';
import { AccessInviteComponent } from './access-invite.component';

describe('AccessInviteComponent', () => {
  let fixture: ComponentFixture<AccessInviteComponent>;
  let component: AccessInviteComponent;
  let invites: jasmine.SpyObj<AccessInviteService>;
  let router: Router;
  let signedIn: boolean;

  const token = 'c'.repeat(64);
  const preview: AccessInvitePreview = {
    status: 'ACTIVE', platformApproval: true,
    permissions: [{ code: 'PARTNERS_MANAGE', label: 'Gerenciar parceiros' }],
    roles: [{ id: 42, name: 'Staff meet' }], creatorStudio: 'FREE', expiresAtUtc: '2026-12-25T17:00:00'
  };

  async function init(fragment: string | null, pending: string | null = null,
                      result = of(preview) as ReturnType<AccessInviteService['preview']>): Promise<void> {
    invites = jasmine.createSpyObj<AccessInviteService>('AccessInviteService',
      ['preview', 'redeem', 'rememberPending', 'pendingToken', 'clearPending']);
    invites.preview.and.returnValue(result);
    invites.pendingToken.and.returnValue(pending);
    invites.redeem.and.returnValue(of({
      platformApproved: true, permissions: preview.permissions, roles: preview.roles,
      creatorStudio: 'GRANTED', membershipCreated: true, membershipActive: true
    }));
    await TestBed.configureTestingModule({
      imports: [AccessInviteComponent],
      providers: [
        provideRouter([]),
        { provide: AccessInviteService, useValue: invites },
        { provide: ActivatedRoute, useValue: { snapshot: { fragment } } },
        { provide: UserService, useValue: {
          getUser: () => signedIn ? { id: 7, name: 'Ana', email: '', roles: [], permissions: [] } : null,
          logout: () => of(true)
        } },
        { provide: SeoService, useValue: { updateMetaTags: () => undefined } }
      ]
    }).compileComponents();
    router = TestBed.inject(Router);
    spyOn(router, 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(AccessInviteComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  beforeEach(() => { signedIn = false; });

  it('keeps the fragment token for after sign-up and hides it from the address bar', async () => {
    await init(token);
    expect(invites.rememberPending).toHaveBeenCalledWith(token);
    expect(invites.preview).toHaveBeenCalledWith(token);
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({ fragment: undefined, replaceUrl: true }));
    expect(text()).toContain('Staff meet');
    expect(text()).toContain('Criar minha conta');
    expect(invites.redeem).not.toHaveBeenCalled();
  });

  it('resumes from the pending token when the fragment is gone', async () => {
    signedIn = true;
    await init(null, token);
    expect(invites.preview).toHaveBeenCalledWith(token);
    expect(text()).toContain('Ana');
    component.accept();
    expect(invites.redeem).toHaveBeenCalledWith(token);
    expect(invites.clearPending).toHaveBeenCalled();
    expect(component.state).toBe('done');
    fixture.detectChanges();
    expect(text()).toContain('Convite aceito');
  });

  it('never redeems while signed out', async () => {
    await init(token);
    component.accept();
    expect(invites.redeem).not.toHaveBeenCalled();
  });

  it('shows a missing-link message without any token', async () => {
    await init('not-a-token', null);
    expect(component.state).toBe('missing');
    expect(invites.preview).not.toHaveBeenCalled();
  });

  it('forgets used, expired or unknown invites', async () => {
    await init(token, null, of({ ...preview, status: 'EXPIRED' }));
    expect(component.state).toBe('unavailable');
    expect(text()).toContain('expirou');
    expect(invites.clearPending).toHaveBeenCalled();
  });

  it('keeps the pending invite on a transient preview failure', async () => {
    await init(token, null, throwError(() => ({ status: 503 })));
    expect(component.state).toBe('unavailable');
    expect(invites.clearPending).not.toHaveBeenCalled();
  });

  it('turns a redeem conflict into a message without discarding the invite', async () => {
    signedIn = true;
    await init(token);
    invites.redeem.and.returnValue(throwError(() => ({ status: 409, error: { message: 'O próprio emissor não pode usar este convite' } })));
    component.accept();
    expect(component.errorMessage).toContain('próprio emissor');
    expect(invites.clearPending).not.toHaveBeenCalled();
    expect(component.state).toBe('ready');
  });
});
