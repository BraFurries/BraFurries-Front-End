import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../environments/environment';
import { AccessInviteService } from './access-invite.service';

describe('AccessInviteService', () => {
  let service: AccessInviteService;
  let http: HttpTestingController;
  const base = environment.apiBaseUrl;
  const token = 'd'.repeat(64);

  beforeEach(() => {
    localStorage.removeItem('pending_access_invite');
    sessionStorage.removeItem('pending_access_invite_prompted');
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(AccessInviteService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem('pending_access_invite');
    sessionStorage.removeItem('pending_access_invite_prompted');
  });

  it('uses the owner endpoints for management', () => {
    service.list('EXPIRED', 2).subscribe();
    const list = http.expectOne(r => r.url === `${base}/user/me/platform-access/invites`);
    expect(list.request.params.get('status')).toBe('EXPIRED');
    expect(list.request.params.get('page')).toBe('2');
    expect(list.request.params.get('pageSize')).toBe('25');
    list.flush({ items: [], page: 2, pageSize: 25, total: 0 });

    service.revoke(9).subscribe();
    http.expectOne({ method: 'POST', url: `${base}/user/me/platform-access/invites/9/revoke` }).flush(null);
    service.renewLink(9).subscribe();
    http.expectOne({ method: 'POST', url: `${base}/user/me/platform-access/invites/9/link` }).flush({});
  });

  it('sends the token in the body, never in the URL', () => {
    service.preview(token).subscribe();
    const preview = http.expectOne({ method: 'POST', url: `${base}/public/access-invites/preview` });
    expect(preview.request.body).toEqual({ token });
    preview.flush({});
    service.redeem(token).subscribe();
    const redeem = http.expectOne({ method: 'POST', url: `${base}/user/me/access-invites/redeem` });
    expect(redeem.request.body).toEqual({ token });
    redeem.flush({});
  });

  it('builds links with the token in the fragment', () => {
    expect(service.linkFor(token, 'https://brafurries.com.br')).toBe(`https://brafurries.com.br/convite#${token}`);
    expect(AccessInviteService.isToken(token)).toBeTrue();
    expect(AccessInviteService.isToken('ABC')).toBeFalse();
  });

  it('remembers a pending invite and prompts to resume once per session', () => {
    expect(service.takeResumePrompt()).toBeFalse();
    service.rememberPending(token);
    expect(service.pendingToken()).toBe(token);
    expect(service.takeResumePrompt()).toBeTrue();
    expect(service.takeResumePrompt()).toBeFalse();
    service.clearPending();
    expect(service.pendingToken()).toBeNull();
  });

  it('ignores tampered pending values', () => {
    localStorage.setItem('pending_access_invite', 'javascript:alert(1)');
    expect(service.pendingToken()).toBeNull();
  });
});
