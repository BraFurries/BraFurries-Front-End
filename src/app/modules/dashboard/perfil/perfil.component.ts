import { ChangeDetectorRef, Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Observable, Subject, catchError, forkJoin, map, of, switchMap, takeUntil, tap } from 'rxjs';
import { CommunityAccess, CommunityAccessService } from '../../../core/services/community-access.service';
import { MemberProfileService } from '../../../core/services/member-profile.service';
import { DiscordLinkPreview, LocalEmailProofStatus, SocialProviderLogin, UserService } from '../../../core/services/user.service';
import { SeoService } from '../../../core/services/seo-service.service';
import { MemberCommunityContextResponse, MemberCommunitySummary, MemberModerationPage, MemberProfileResponse } from '../../../shared/models/api/member-profile/member-profile';

type AccountAction = 'email' | 'disable' | 'unlink' | 'password-verify' | 'password-change' | 'google-enable' | 'google-connect' | 'discord-enable' | 'reset';

const BRAFURRIES_MAIN_GUILD_ID = '753321055682035712';

@Component({ selector: 'app-perfil', standalone: false, templateUrl: './perfil.component.html', styleUrl: './perfil.component.scss' })
export class PerfilComponent implements OnInit, OnDestroy {
  profile: MemberProfileResponse | null = null;
  context: MemberCommunityContextResponse | null = null;
  moderationPage: MemberModerationPage | null = null;
  selectedCommunityId: number | null = null;
  profileLoading = true;
  contextLoading = false;
  moderationLoading = false;
  profileError = '';
  contextError = '';
  moderationError = '';
  displayNameError = '';
  profileImageError = '';
  editingDisplayName = false;
  displayNameDraft = '';
  displayNameSaving = false;
  profileImageUploading = false;
  profileImageDeleting = false;
  readonly moderationPageSize = 10;
  discordLinkStarting = false;
  discordLinkLoading = false;
  discordLinkConfirming = false;
  discordLinkConsolidating = false;
  discordHistoryOwnerConsent = false;
  discordLinkTicket = '';
  discordLinkPreview: DiscordLinkPreview | null = null;
  discordLinkError = '';
  discordLinkSuccess = '';
  securityExpanded = false;
  @ViewChild('accountDialog') private accountDialog?: ElementRef<HTMLDialogElement>;
  accountAction: AccountAction | null = null;
  private actionIdentity: SocialProviderLogin | null = null;
  passwordResetLoading = false;
  credentialChanging = false;
  credentialError = '';
  credentialSuccess = '';
  private passwordTicket = '';
  newPassword = '';
  newPasswordConfirmation = '';
  passwordResetSuccess = '';
  passwordResetError = '';
  socialLogins: SocialProviderLogin[] = [];
  socialLoginsLoading = false;
  socialLoginsError = '';
  socialLoginPassword = '';
  socialLoginChanging = false;
  localEmailProof: LocalEmailProofStatus | null = null;
  localEmailDraft = '';
  localEmailProofLoading = false;
  localEmailProofSaving = false;
  localEmailProofError = '';
  googleLoginStarting = false;
  googleLoginTicket = '';
  googleLoginError = '';
  private readonly destroy$ = new Subject<void>();
  private readonly communitySelection$ = new Subject<number>();
  private readonly moderationRequest$ = new Subject<{ communityId: number; page: number }>();

  constructor(
    private readonly memberProfileService: MemberProfileService,
    private readonly communityAccessService: CommunityAccessService,
    private readonly userService: UserService,
    private readonly seoService: SeoService,
    private readonly router: Router,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.seoService.updateMetaTags('Perfil - BraFurries', 'Acesse seus dados de perfil e sua participação nas comunidades BraFurries.');
    this.communitySelection$.pipe(
      tap(() => { this.contextLoading = true; this.contextError = ''; this.context = null; this.moderationPage = null; this.moderationError = ''; }),
      switchMap((communityId) => this.memberProfileService.getCommunityContext(communityId).pipe(
        tap(() => this.loadModeration(communityId, 1)),
        catchError(() => { this.contextError = 'Não foi possível carregar os dados desta comunidade.'; this.contextLoading = false; return EMPTY; })
      )),
      takeUntil(this.destroy$)
    ).subscribe({ next: (context) => { this.context = context; this.contextLoading = false; } });

    this.moderationRequest$.pipe(
      tap(() => { this.moderationLoading = true; this.moderationError = ''; }),
      switchMap(({ communityId, page }) => this.memberProfileService.getModeration(communityId, page, this.moderationPageSize).pipe(
        map((moderationPage) => ({ communityId, moderationPage })),
        catchError(() => { this.moderationError = 'Não foi possível carregar o histórico de moderação.'; this.moderationLoading = false; return EMPTY; })
      )),
      takeUntil(this.destroy$)
    ).subscribe({ next: ({ communityId, moderationPage }) => {
      if (this.selectedCommunityId === communityId) this.moderationPage = moderationPage;
      this.moderationLoading = false;
    } });
    this.loadProfile();
    this.loadSocialLogins();
    this.loadLocalEmailProof();
    this.handleSocialLinkCallbacks();
  }

  ngOnDestroy(): void {
    this.socialLoginPassword = '';
    this.passwordTicket = ''; this.newPassword = ''; this.newPasswordConfirmation = '';
    this.destroy$.next(); this.destroy$.complete();
  }

  get accountActionBusy(): boolean {
    return this.socialLoginChanging || this.localEmailProofSaving || this.passwordResetLoading || this.credentialChanging;
  }

  get accountActionTitle(): string {
    switch (this.accountAction) {
      case 'email': return this.localEmailProof?.verified ? 'Alterar e-mail' : 'Alterar ou confirmar e-mail';
      case 'unlink': return 'Desvincular Google';
      case 'password-verify': return 'Confirme sua senha atual';
      case 'password-change': return 'Escolha uma nova senha';
      case 'disable': return 'Desativar login com ' + (this.actionIdentity?.provider === 'discord' ? 'Discord' : 'Google');
      case 'google-enable': return 'Reativar login com Google';
      case 'google-connect': return 'Conectar Google';
      case 'discord-enable': return 'Reativar login com Discord';
      case 'reset': return 'Redefinir senha';
      default: return 'Confirmar alteração';
    }
  }

  get accountActionDescription(): string {
    switch (this.accountAction) {
      case 'email': return this.localEmailProof?.verified ? 'Seu e-mail atual continuará funcionando até você confirmar o novo endereço. Ao confirmar, será necessário entrar novamente.' : 'Enviaremos um link de confirmação ao endereço informado. As sessões atuais serão encerradas.';
      case 'unlink': return 'O login Google será removido desta conta. Seu histórico comunitário será preservado. Você precisará entrar novamente.';
      case 'password-verify': return 'Confirme sua senha atual para continuar.';
      case 'password-change': return 'Use uma senha de pelo menos oito caracteres. Suas sessões serão encerradas após a alteração.';
      case 'disable': return 'Você continuará com seu vínculo e histórico. Será necessário entrar novamente com outro método.';
      case 'reset': return 'Enviaremos um link de redefinição para seu e-mail BraFurries confirmado.';
      default: return 'Confirme a senha atual para concluir a alteração com segurança.';
    }
  }

  get accountActionError(): string {
    switch (this.accountAction) {
      case 'email': return this.localEmailProof?.verified ? this.credentialError : this.localEmailProofError;
      case 'unlink': case 'password-verify': case 'password-change': return this.credentialError;
      case 'google-enable': case 'google-connect': return this.googleLoginError;
      case 'disable': case 'discord-enable': return this.socialLoginsError;
      case 'reset': return this.passwordResetError;
      default: return '';
    }
  }

  openAccountAction(action: AccountAction, identity?: SocialProviderLogin): void {
    if (this.accountActionBusy || this.accountAction) return;
    this.socialLoginPassword = '';
    this.credentialError = ''; this.credentialSuccess = '';
    this.actionIdentity = identity ?? null;
    if (action === 'email') {
      this.localEmailDraft = this.localEmailProof?.verified ? '' : (this.localEmailProof?.email || '');
      this.localEmailProofError = '';
    } else if (action === 'google-enable' || action === 'google-connect') {
      this.googleLoginError = '';
    } else if (action === 'reset') {
      this.passwordResetError = '';
      this.passwordResetSuccess = '';
    } else {
      this.socialLoginsError = '';
    }
    this.accountAction = action;
    this.changeDetector.detectChanges();
    this.accountDialog?.nativeElement.showModal();
  }

  cancelAccountAction(event?: Event): void {
    event?.preventDefault();
    if (!this.accountActionBusy) this.closeAccountAction();
  }

  private closeAccountAction(): void {
    this.socialLoginPassword = '';
    this.accountAction = null;
    this.actionIdentity = null;
    this.passwordTicket = ''; this.newPassword = ''; this.newPasswordConfirmation = '';
    this.accountDialog?.nativeElement.close();
  }

  get accountActionRequiresCurrentPassword(): boolean {
    return this.accountAction !== 'reset' && this.accountAction !== 'password-change';
  }

  get accountSubmitDisabled(): boolean {
    return this.accountActionBusy || !this.accountAction ||
      (this.accountActionRequiresCurrentPassword && !this.socialLoginPassword) ||
      (this.accountAction === 'email' && !this.localEmailDraft.trim()) ||
      (this.accountAction === 'password-change' && (this.newPassword.length < 8 || this.newPassword !== this.newPasswordConfirmation));
  }

  submitAccountAction(): void {
    if (this.accountSubmitDisabled) return;
    switch (this.accountAction) {
      case 'email':
        if (!this.localEmailProof?.verified) { this.requestLocalEmailProof(); break; }
        this.credentialChanging = true;
        this.credentialError = '';
        this.userService.requestAccountEmailChange(this.localEmailDraft.trim(), this.socialLoginPassword)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: () => {
              this.credentialChanging = false;
              this.credentialSuccess = 'Enviamos um link ao novo e-mail. Seu endereço atual permanece ativo até a confirmação.';
              this.closeAccountAction();
            },
            error: () => this.credentialFailure('Não foi possível solicitar a troca. Confira a senha e se o endereço está disponível.')
          });
        break;
      case 'unlink':
        if (!this.actionIdentity?.canUnlink) break;
        this.credentialChanging = true;
        this.credentialError = '';
        this.userService.unlinkSocialLogin(this.actionIdentity.identityId, this.socialLoginPassword)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: () => this.finishCredentialChange(),
            error: () => this.credentialFailure('Não foi possível desvincular. Confira a senha e o domínio do e-mail.')
          });
        break;
      case 'password-verify':
        this.credentialChanging = true;
        this.credentialError = '';
        this.userService.verifyCurrentPassword(this.socialLoginPassword).pipe(takeUntil(this.destroy$)).subscribe({
          next: ({ticket}) => {
            this.credentialChanging = false;
            this.socialLoginPassword = '';
            this.accountDialog?.nativeElement.close();
            this.passwordTicket = ticket;
            this.accountAction = 'password-change';
            this.changeDetector.detectChanges();
            this.accountDialog?.nativeElement.showModal();
          },
          error: () => this.credentialFailure('Não foi possível confirmar a senha atual.')
        });
        break;
      case 'password-change':
        this.credentialChanging = true;
        this.credentialError = '';
        this.userService.changeAccountPassword(this.passwordTicket, this.newPassword, this.newPasswordConfirmation)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: () => this.finishCredentialChange(),
            error: () => {
              this.newPassword = ''; this.newPasswordConfirmation = '';
              this.credentialFailure('Não foi possível alterar a senha. Se a confirmação expirou, reabra o formulário.');
            }
          });
        break;
      case 'disable': if (this.actionIdentity) this.disableSocialLogin(this.actionIdentity); break;
      case 'google-enable': this.reenableGoogleLogin(); break;
      case 'google-connect': this.confirmGoogleConnection(); break;
      case 'discord-enable': this.reenableDiscordLogin(); break;
      case 'reset': {
        const proof = this.localEmailProof;
        if (!proof?.verified || !proof.email) return;
        this.passwordResetLoading = true;
        this.passwordResetError = '';
        this.userService.forgotPassword(proof.email).pipe(takeUntil(this.destroy$)).subscribe({
          next: () => {
            this.passwordResetLoading = false;
            this.passwordResetSuccess = 'Se o e-mail estiver disponível, você receberá um link para redefinir sua senha.';
            this.closeAccountAction();
          },
          error: () => {
            this.passwordResetLoading = false;
            this.passwordResetError = 'Não foi possível solicitar a redefinição. Tente novamente.';
          }
        });
        break;
      }
    }
  }

  private credentialFailure(message: string): void {
    this.credentialChanging = false;
    this.socialLoginPassword = '';
    this.credentialError = message;
  }

  private finishCredentialChange(): void {
    this.credentialChanging = false;
    this.closeAccountAction();
    this.userService.finishSocialLoginSecurityChange();
    this.router.navigate(['/login']);
  }

  toggleSecurity(): void {
    if (this.accountActionBusy || this.discordLinkConfirming || this.discordLinkConsolidating) return;
    this.securityExpanded = !this.securityExpanded;
    // Do not retain a local password after the user leaves security settings.
    if (!this.securityExpanded) this.closeAccountAction();
  }

  private handleSocialLinkCallbacks(): void {
    if (typeof window === 'undefined') return;
    const fragment = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const ticket = fragment.get('discord_link_ticket');
    const googleTicket = fragment.get('google_login_ticket');
    const query = new URLSearchParams(window.location.search);
    const failure = query.get('discord_link_error');
    const googleFailure = query.get('google_login_error');
    if (googleFailure) {
      this.googleLoginError = googleFailure;
      query.delete('google_login_error');
    }
    if (failure) {
      this.discordLinkError = failure;
      query.delete('discord_link_error');
    }
    if (ticket || failure || googleTicket || googleFailure) {
      this.securityExpanded = true;
      // Remove short-lived bearer ticket from visible URL and browser history.
      const rest = query.toString();
      window.history.replaceState(window.history.state, '',
        window.location.pathname + (rest ? '?' + rest : ''));
    }
    if (googleTicket) this.googleLoginTicket = googleTicket;
    if (!ticket) return;

    this.discordLinkTicket = ticket;
    this.discordLinkLoading = true;
    this.userService.previewDiscordLink(ticket).pipe(takeUntil(this.destroy$)).subscribe({
      next: preview => {
        this.discordLinkPreview = preview;
        this.discordHistoryOwnerConsent = false;
        this.discordLinkLoading = false;
      },
      error: () => {
        this.discordLinkTicket = '';
        this.discordLinkLoading = false;
        this.discordLinkError = 'A verificação expirou ou pertence a outra conta. Reinicie a conexão com Discord.';
      }
    });
  }

  startGoogleLoginReactivation(): void {
    if (!this.hasDisabledSocialLogin('google')) return;
    this.startGoogleProof();
  }

  startGoogleConnection(): void {
    if (this.hasSocialLogin('google')) return;
    this.startGoogleProof();
  }

  private startGoogleProof(): void {
    if (this.googleLoginStarting) return;
    this.securityExpanded = true;
    this.googleLoginStarting = true;
    this.googleLoginError = '';
    this.userService.beginGoogleLoginProof().pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ ticket }) => this.userService.openGoogleReactivationOAuth(ticket),
      error: () => {
        this.googleLoginStarting = false;
        this.googleLoginError = 'Não foi possível iniciar a comprovação Google.';
      }
    });
  }

  reenableGoogleLogin(): void {
    if (!this.googleLoginTicket || !this.hasDisabledSocialLogin('google') ||
        !this.socialLoginPassword || this.socialLoginChanging) {
      this.googleLoginError = 'Comprove o Google e confirme sua senha BraFurries.';
      return;
    }
    this.socialLoginChanging = true;
    this.googleLoginError = '';
    this.userService.enableGoogleLogin(this.googleLoginTicket, this.socialLoginPassword)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.socialLoginChanging = false;
          this.googleLoginTicket = '';
          this.closeAccountAction();
          if (result.status === 'RELOGIN_REQUIRED') {
            this.userService.finishSocialLoginSecurityChange();
            this.router.navigate(['/login']);
          } else {
            this.loadSocialLogins();
          }
        },
        error: () => {
          this.socialLoginChanging = false;
          this.socialLoginPassword = '';
          this.googleLoginError =
            'Falha ao reativar o Google. Confira a senha e faça uma nova comprovação.';
        }
      });
  }

  confirmGoogleConnection(): void {
    if (!this.googleLoginTicket || this.hasSocialLogin('google') ||
        !this.socialLoginPassword || this.socialLoginChanging) {
      this.googleLoginError = 'Confirme o Google e informe sua senha BraFurries.';
      return;
    }
    this.socialLoginChanging = true;
    this.googleLoginError = '';
    this.userService.connectGoogleLogin(this.googleLoginTicket, this.socialLoginPassword)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.socialLoginChanging = false;
          this.googleLoginTicket = '';
          this.closeAccountAction();
          if (result.status === 'RELOGIN_REQUIRED') {
            this.userService.finishSocialLoginSecurityChange();
            this.router.navigate(['/login']);
          } else {
            this.loadSocialLogins();
          }
        },
        error: () => {
          this.socialLoginChanging = false;
          this.socialLoginPassword = '';
          this.googleLoginError = 'Não foi possível conectar o Google. Confira a senha, a confirmação de e-mail e se essa identidade já pertence a outra conta.';
        }
      });
  }

  loadLocalEmailProof(): void {
    this.localEmailProofLoading = true;
    this.userService.getLocalEmailProof().pipe(takeUntil(this.destroy$)).subscribe({
      next: proof => {
        this.localEmailProofLoading = false;
        this.localEmailProof = proof;
        this.localEmailDraft = proof.email || '';
      },
      error: () => {
        this.localEmailProofLoading = false;
        this.localEmailProofError = 'Não foi possível consultar a verificação do e-mail.';
      }
    });
  }

  requestLocalEmailProof(): void {
    if (this.localEmailProofSaving || this.localEmailProof?.verified) return;
    const selected = this.localEmailDraft.trim();
    if (!selected || !this.socialLoginPassword) {
      this.localEmailProofError = 'Escolha o e-mail BraFurries e confirme sua senha.';
      return;
    }
    this.localEmailProofSaving = true;
    this.localEmailProofError = '';
    this.userService.requestLocalEmailProof(selected, this.socialLoginPassword)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.localEmailProofSaving = false;
          this.closeAccountAction();
          if (result.status === 'VERIFICATION_SENT_RELOGIN_REQUIRED') {
            this.userService.finishSocialLoginSecurityChange();
            this.router.navigate(['/login']);
          } else {
            this.loadLocalEmailProof();
          }
        },
        error: () => {
          this.localEmailProofSaving = false;
          this.socialLoginPassword = '';
          this.localEmailProofError =
            'Não foi possível enviar a confirmação. Confira a senha e se o e-mail está disponível.';
        }
      });
  }

  loadSocialLogins(): void {
    this.socialLoginsLoading = true;
    this.socialLoginsError = '';
    this.userService.getSocialLogins().pipe(takeUntil(this.destroy$)).subscribe({
      next: identities => {
        this.socialLogins = identities;
        this.socialLoginsLoading = false;
      },
      error: () => {
        this.socialLoginsLoading = false;
        this.socialLoginsError = 'Não foi possível consultar os métodos de acesso.';
      }
    });
  }

  hasSocialLogin(provider: 'google' | 'discord'): boolean {
    return this.socialLogins.some(identity => identity.provider === provider);
  }

  hasDisabledSocialLogin(provider: 'google' | 'discord'): boolean {
    return this.socialLogins.some(identity =>
      identity.provider === provider && !identity.loginEnabled);
  }

  disableSocialLogin(identity: SocialProviderLogin): void {
    if (this.socialLoginChanging || !identity.loginEnabled) return;
    if (!this.socialLoginPassword) {
      this.socialLoginsError = 'Informe sua senha BraFurries antes de desativar o login.';
      return;
    }
    this.socialLoginChanging = true;
    this.socialLoginsError = '';
    this.userService.disableSocialLogin(identity.identityId, this.socialLoginPassword)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.socialLoginChanging = false;
          this.closeAccountAction();
          if (result.status === 'RELOGIN_REQUIRED') {
            this.userService.finishSocialLoginSecurityChange();
            this.router.navigate(['/login']);
          } else {
            this.loadSocialLogins();
          }
        },
        error: () => {
          this.socialLoginChanging = false;
          this.socialLoginPassword = '';
          this.socialLoginsError = 'Não foi possível desativar o provedor. Confira a senha e a verificação de e-mail.';
        }
      });
  }

  reenableDiscordLogin(): void {
    if (!this.hasDisabledSocialLogin('discord') || !this.discordLinkTicket ||
        !this.socialLoginPassword || this.socialLoginChanging) {
      this.socialLoginsError = 'Confirme sua senha e a identidade Discord antes de reativar.';
      return;
    }
    this.socialLoginChanging = true;
    this.socialLoginsError = '';
    this.userService.enableDiscordLogin(this.discordLinkTicket, this.socialLoginPassword)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.socialLoginChanging = false;
          this.closeAccountAction();
          this.discordLinkTicket = '';
          this.discordLinkPreview = null;
          if (result.status === 'RELOGIN_REQUIRED') {
            this.userService.finishSocialLoginSecurityChange();
            this.router.navigate(['/login']);
          } else {
            this.loadSocialLogins();
          }
        },
        error: () => {
          this.socialLoginChanging = false;
          this.socialLoginPassword = '';
          this.socialLoginsError = 'Falha ao reativar. Confira a senha e tente comprovar o Discord novamente.';
        }
      });
  }

  startDiscordLink(): void {
    if (this.discordLinkStarting) return;
    this.securityExpanded = true;
    this.discordLinkStarting = true;
    this.discordLinkError = '';
    this.discordLinkSuccess = '';
    this.userService.beginDiscordLink().pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ ticket }) => this.userService.openDiscordLinkOAuth(ticket),
      error: () => {
        this.discordLinkStarting = false;
        this.discordLinkError = 'Não foi possível abrir o Discord. Tente novamente.';
      }
    });
  }

  get canConsolidateDiscord(): boolean {
    const preview = this.discordLinkPreview;
    return preview?.status === 'PRECHECK_REQUIRED' &&
      preview.consolidationPlan?.status === 'AUTO_MERGE_CANDIDATE' &&
      preview.consolidationPlan.preferredCanonicalAccount === 'DISCORD_HISTORY_OWNER';
  }

  get discordConflictNeedsReview(): boolean {
    const status = this.discordLinkPreview?.status;
    return status === 'RESOLUTION_REQUIRED' || status === 'REVIEW_REQUIRED' ||
      (status === 'PRECHECK_REQUIRED' && !this.canConsolidateDiscord);
  }

  consolidateDiscordAccounts(): void {
    if (!this.canConsolidateDiscord || !this.discordHistoryOwnerConsent ||
        !this.discordLinkTicket || this.discordLinkConsolidating || this.discordLinkConfirming) return;

    this.discordLinkConsolidating = true;
    this.discordLinkError = '';
    this.userService.consolidateDiscordLink(this.discordLinkTicket, true)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.discordLinkConsolidating = false;
          if (result.status !== 'CONSOLIDATED_RELOGIN_REQUIRED') {
            this.discordLinkError = 'Não foi possível confirmar a conclusão da unificação.';
            return;
          }
          this.discordLinkTicket = '';
          this.discordLinkPreview = null;
          this.discordHistoryOwnerConsent = false;
          this.userService.finishAccountConsolidation();
          this.router.navigate(['/login']);
        },
        error: () => {
          this.discordLinkConsolidating = false;
          this.discordLinkError = 'A unificação não foi concluída. Seus dados foram preservados. ' +
            'Pode haver informações ou permissões que precisem de revisão. Verifique novamente antes de continuar.';
        }
      });
  }

  confirmDiscordLink(): void {
    if (this.discordLinkPreview?.status !== 'CONNECT_READY' || !this.discordLinkTicket || this.discordLinkConfirming || this.discordLinkConsolidating) return;
    this.discordLinkConfirming = true;
    this.discordLinkError = '';
    this.userService.confirmDiscordLink(this.discordLinkTicket)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: result => {
          this.discordLinkConfirming = false;
          this.discordLinkTicket = '';
          this.discordLinkPreview = null;
          this.discordLinkSuccess = result.status === 'ALREADY_CONNECTED'
            ? 'Este Discord já estava conectado à sua conta.'
            : 'Discord conectado com sucesso!';
          this.loadProfile();
        },
        error: (error) => {
          this.discordLinkConfirming = false;
          this.discordLinkError = error?.error?.message ||
            'Não foi possível concluir a vinculação. Verifique sua conta e tente novamente.';
        }
      });
  }

  cancelDiscordLink(): void {
    if (this.discordLinkConfirming || this.discordLinkConsolidating) return;
    this.discordHistoryOwnerConsent = false;
    this.discordLinkTicket = '';
    this.discordLinkPreview = null;
    this.discordLinkError = '';
  }

  selectCommunity(communityId: number): void {
    if (this.selectedCommunityId === communityId && this.context) return;
    this.selectedCommunityId = communityId;
    this.communitySelection$.next(communityId);
  }

  loadModeration(communityId: number, page: number): void {
    if (this.selectedCommunityId === communityId) this.moderationRequest$.next({ communityId, page });
  }

  previousModerationPage(): void {
    if (this.selectedCommunityId && this.moderationPage && this.moderationPage.page > 1) this.loadModeration(this.selectedCommunityId, this.moderationPage.page - 1);
  }

  nextModerationPage(): void {
    if (this.selectedCommunityId && this.moderationPage && this.moderationPage.page < this.moderationPage.totalPages) this.loadModeration(this.selectedCommunityId, this.moderationPage.page + 1);
  }

  accountLabel(account: { username: string | null; displayName: string | null }): string | null {
    return account.username?.trim() || account.displayName?.trim() || null;
  }

  profileInitial(): string {
    const value = this.profile?.displayName || this.profile?.username || '?';
    return value.trim().charAt(0).toUpperCase() || '?';
  }

  startDisplayNameEdit(): void {
    if (!this.profile || this.displayNameSaving) return;
    this.displayNameDraft = this.profile.displayName || '';
    this.displayNameError = '';
    this.editingDisplayName = true;
  }

  cancelDisplayNameEdit(): void {
    if (this.displayNameSaving) return;
    this.editingDisplayName = false;
    this.displayNameDraft = this.profile?.displayName || '';
    this.displayNameError = '';
  }

  saveDisplayName(): void {
    if (!this.profile || this.displayNameSaving) return;
    const displayName = this.displayNameDraft.trim();
    if (!displayName) { this.displayNameError = 'Informe um nome de exibição.'; return; }
    if (displayName.length > 32) { this.displayNameError = 'O nome de exibição deve ter no máximo 32 caracteres.'; return; }

    this.displayNameSaving = true;
    this.displayNameError = '';
    this.memberProfileService.updateDisplayName(displayName).pipe(takeUntil(this.destroy$)).subscribe({
      next: (response) => {
        if (this.profile) this.profile = { ...this.profile, displayName: response.displayName };
        this.userService.updateCachedUser({ name: response.displayName });
        this.displayNameDraft = response.displayName;
        this.editingDisplayName = false;
        this.displayNameSaving = false;
      },
      error: () => { this.displayNameError = 'Não foi possível atualizar seu nome de exibição.'; this.displayNameSaving = false; }
    });
  }

  onProfileImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.profileImageUploading || this.profileImageDeleting) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { this.profileImageError = 'Escolha uma imagem JPEG, PNG ou WebP.'; return; }
    if (file.size > 5 * 1024 * 1024) { this.profileImageError = 'A foto deve ter no máximo 5 MB.'; return; }

    this.profileImageUploading = true;
    this.profileImageError = '';
    this.memberProfileService.uploadProfileImage(file).pipe(takeUntil(this.destroy$)).subscribe({
      next: (response) => {
        if (this.profile) this.profile = { ...this.profile, profileImageUrl: response.profileImageUrl };
        this.userService.updateCachedUser({ profileImageUrl: response.profileImageUrl });
        this.profileImageUploading = false;
      },
      error: () => { this.profileImageError = 'Não foi possível atualizar sua foto de perfil.'; this.profileImageUploading = false; }
    });
  }

  removeProfileImage(): void {
    if (!this.profile || this.profileImageUploading || this.profileImageDeleting) return;
    this.profileImageDeleting = true;
    this.profileImageError = '';
    this.memberProfileService.deleteProfileImage().pipe(takeUntil(this.destroy$)).subscribe({
      next: (response) => {
        if (this.profile) this.profile = { ...this.profile, profileImageUrl: response.profileImageUrl };
        this.userService.updateCachedUser({ profileImageUrl: response.profileImageUrl });
        this.profileImageDeleting = false;
      },
      error: () => { this.profileImageError = 'Não foi possível remover sua foto de perfil.'; this.profileImageDeleting = false; }
    });
  }

  private orderCommunities(profile: MemberProfileResponse): Observable<MemberProfileResponse> {
    if (!profile.communities.length) return of(profile);

    return forkJoin(profile.communities.map((community, index) =>
      this.communityAccessService.getAccess(community.communityId).pipe(
        map((access) => ({ community, index, access })),
        catchError(() => of({ community, index, access: null as CommunityAccess | null }))
      )
    )).pipe(
      map((items) => ({
        ...profile,
        communities: items
          .sort((left, right) =>
            this.communityPriority(left.community, left.access) -
              this.communityPriority(right.community, right.access) ||
            left.index - right.index
          )
          .map(({ community }) => community)
      }))
    );
  }

  private communityPriority(community: MemberCommunitySummary, access: CommunityAccess | null): number {
    if (community.guildId === BRAFURRIES_MAIN_GUILD_ID) return 0;
    if (access?.owner) return 1;
    if (access?.communityAdmin) return 2;
    return 3;
  }

  private loadProfile(): void {
    this.profileLoading = true;
    this.profileError = '';
    this.memberProfileService.getProfile().pipe(
      switchMap((profile) => this.orderCommunities(profile)),
      takeUntil(this.destroy$)
    ).subscribe({
      next: (profile) => {
        this.profile = profile;
        this.profileLoading = false;
        if (profile.communities.length > 0) this.selectCommunity(profile.communities[0].communityId);
      },
      error: () => { this.profileError = 'Não foi possível carregar seu perfil agora.'; this.profileLoading = false; }
    });
  }
}
