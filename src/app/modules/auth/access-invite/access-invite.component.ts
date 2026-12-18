import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { Subject, takeUntil } from 'rxjs';
import {
  ACCESS_INVITE_PATH,
  AccessInvitePreview,
  AccessInviteRedemption,
  AccessInviteService
} from '../../../core/services/access-invite.service';
import { SeoService } from '../../../core/services/seo-service.service';
import { UserService } from '../../../core/services/user.service';

type InviteState = 'loading' | 'missing' | 'ready' | 'unavailable' | 'done';

/**
 * Public landing for owner-issued access invites. Works for new visitors
 * (sign up, then come back) and signed-in accounts. The token arrives in the
 * URL fragment and is kept locally until the invite reaches a final state.
 */
@Component({
  selector: 'app-access-invite',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './access-invite.component.html'
})
export class AccessInviteComponent implements OnInit, OnDestroy {
  readonly studioLabels: Record<string, string> = {
    FREE: 'Creator Studio (Free)', PILOT_PRO: 'Creator Studio Pro vitalício'
  };
  readonly loginQuery = { returnUrl: ACCESS_INVITE_PATH };

  state: InviteState = 'loading';
  preview: AccessInvitePreview | null = null;
  result: AccessInviteRedemption | null = null;
  unavailableMessage = '';
  errorMessage = '';
  submitting = false;

  private token: string | null = null;
  private readonly destroy$ = new Subject<void>();

  constructor(private readonly invites: AccessInviteService,
              private readonly users: UserService,
              private readonly router: Router,
              private readonly route: ActivatedRoute,
              seo: SeoService) {
    seo.updateMetaTags('Convite de acesso - BraFurries', 'Aceite seu convite de acesso à plataforma BraFurries.');
  }

  get loggedIn(): boolean { return this.users.getUser() !== null; }
  get accountName(): string { return this.users.getUser()?.name ?? ''; }

  ngOnInit(): void {
    const fromLink = this.route.snapshot.fragment;
    if (AccessInviteService.isToken(fromLink)) {
      this.token = fromLink;
      this.invites.rememberPending(fromLink);
      // Keep the token out of the visible address bar and history.
      void this.router.navigate([], { relativeTo: this.route, fragment: undefined, replaceUrl: true });
    } else {
      this.token = this.invites.pendingToken();
    }
    if (!this.token) { this.state = 'missing'; return; }

    this.invites.preview(this.token).pipe(takeUntil(this.destroy$)).subscribe({
      next: preview => {
        this.preview = preview;
        if (preview.status === 'ACTIVE') {
          this.state = 'ready';
        } else {
          this.finishUnavailable(preview.status === 'REDEEMED' ? 'Este convite já foi utilizado.'
            : preview.status === 'EXPIRED' ? 'Este convite expirou. Peça um novo à equipe.'
            : 'Este convite foi cancelado. Peça um novo à equipe.');
        }
      },
      error: err => this.finishUnavailable(err?.status === 404
        ? 'Convite não encontrado. Confira o link ou peça um novo à equipe.'
        : 'Não foi possível verificar o convite agora. Tente novamente em instantes.', err?.status === 404)
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  accept(): void {
    if (!this.token || this.submitting || !this.loggedIn) return;
    this.submitting = true;
    this.errorMessage = '';
    this.invites.redeem(this.token).pipe(takeUntil(this.destroy$)).subscribe({
      next: result => {
        this.submitting = false;
        this.result = result;
        this.state = 'done';
        this.invites.clearPending();
      },
      error: err => {
        this.submitting = false;
        const message = err?.error?.message;
        if (err?.status === 404 || err?.status === 410) {
          this.finishUnavailable(message || 'Este convite não está mais disponível.');
        } else if (err?.status === 401) {
          this.errorMessage = 'Sua sessão expirou. Entre novamente para aceitar o convite.';
        } else {
          this.errorMessage = message || 'Não foi possível aceitar o convite. Tente novamente ou fale com a equipe.';
        }
      }
    });
  }

  /** Signing up goes through e-mail confirmation; the invite resumes after the first login. */
  register(): void {
    void this.router.navigate(['/register']);
  }

  changeAccount(): void {
    const toLogin = () => void this.router.navigate(['/login'], { queryParams: this.loginQuery });
    this.users.logout().pipe(takeUntil(this.destroy$)).subscribe({ next: toLogin, error: toLogin });
  }

  notNow(): void {
    this.invites.clearPending();
    void this.router.navigate([this.loggedIn ? '/painel' : '/']);
  }

  /** Full reload so menus re-check the new access. */
  openDashboard(): void {
    window.location.assign('/painel');
  }

  private finishUnavailable(message: string, final = true): void {
    this.state = 'unavailable';
    this.unavailableMessage = message;
    if (final) this.invites.clearPending();
  }
}
