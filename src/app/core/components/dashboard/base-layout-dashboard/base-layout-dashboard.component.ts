import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { ACCESS_INVITE_PATH, AccessInviteService } from '../../../services/access-invite.service';
import { Subject, takeUntil } from 'rxjs';

import {
  CommunityContextService,
  CommunityContextState,
  CommunityScopedFeature
} from '../../../services/community-context.service';
import { CODDY_INVITE_URL } from '../../../constants/coddy-invite';
import { CommunitySummary } from '../../../services/community-access.service';
import { GoogleDriveBrowserService } from '../../../services/google-drive-browser.service';
import { PlatformAccessService } from '../../../services/platform-access.service';
import { CommerceArtistService } from '../../../services/commerce-artist.service';
import { environment } from '../../../../../environments/environment';
import { CreatorStudioService } from '../../../services/creator-studio.service';
import { PartnerDiscordService } from '../../../services/partner-discord.service';
import { UserPermissionsService } from '../../../services/user-permissions.service';
import { UserService } from '../../../services/user.service';
import { User } from '../../../../shared/models/user';

@Component({
  selector: 'app-base-layout-dashboard',
  standalone: false,
  templateUrl: './base-layout-dashboard.component.html',
  styleUrl: './base-layout-dashboard.component.scss'
})
export class BaseLayoutDashboardComponent implements OnInit, OnDestroy {
  readonly coddyInviteUrl = CODDY_INVITE_URL;
  activePath = '';
  showAdminMenu = false;
  showFilesMenu = false;
  showCommerceMenu = false;
  showPermissionsMenu = false;
  showPartnersMenu = false;
  showMyPartnerPublications = false;
  showMyArtistPortal = false;
  readonly creatorStudioUrl = `${environment.creatorsSiteUrl}/estudio`;
  showCreatorStudio = false;
  showCreatorStudioData = false;
  currentUser: User | null = null;
  isUserMenuOpen = false;
  isCommunityMenuOpen = false;
  isCommunitySectionExpanded = true;
  isMobileMenuOpen = false;
  isLoggingOut = false;

  communities: CommunitySummary[] = [];
  activeCommunity: CommunitySummary | null = null;
  contextLoading = true;
  contextError = '';

  showCoddyMenu = false;
  showMembersMenu = false;
  showTeamsMenu = false;
  showRecruitmentMenu = false;
  showApplicationsMenu = false;
  showTriageMenu = false;
  showCommunityAccessMenu = false;
  showActivityMenu = false;

  private readonly communitySectionStorageKey = 'brafurries.dashboard.community-section-expanded';
  private lastCommerceUserId: number | null = null;
  private partnerPublicationsRequestId = 0;
  private artistAccessRequestId = 0;
  private studioAccessRequestId = 0;
  private filesRequestId = 0;
  private readonly destroy$ = new Subject<void>();
  private readonly failedCommunityImageUrls = new Set<string>();

  @ViewChild('userMenuContainer') userMenuContainer?: ElementRef;
  @ViewChild('communityMenuContainer') communityMenuContainer?: ElementRef;

  constructor(
    private readonly userPermissionsService: UserPermissionsService,
    private readonly userService: UserService,
    private readonly communityContext: CommunityContextService,
    private readonly commerceAccess: PlatformAccessService,
    private readonly partnerDiscord: PartnerDiscordService,
    private readonly commerceArtists: CommerceArtistService,
    private readonly creatorStudio: CreatorStudioService,
    private readonly driveBrowser: GoogleDriveBrowserService,
    private readonly router: Router,
    private readonly accessInvites: AccessInviteService
  ) {
    this.activePath = window.location.pathname;
    this.showAdminMenu = this.userPermissionsService.isAdmin();
    this.isCommunitySectionExpanded = this.restoreCommunitySectionState();

    this.router.events.pipe(takeUntil(this.destroy$)).subscribe(event => {
      if (event instanceof NavigationEnd) {
        this.activePath = event.urlAfterRedirects;
        this.isMobileMenuOpen = false;
      }
    });
  }

  ngOnInit(): void {
    this.userService.user$
      .pipe(takeUntil(this.destroy$))
      .subscribe(user => {
        const hadActiveUser = this.currentUser !== null;
        this.currentUser = user;
        // Route guards only run on navigation. A revoked refresh token or
        // logout from another tab can invalidate an already open dashboard.
        // Keep the full deep link so login returns to the same feature.
        if (!user && hadActiveUser && !this.isLoggingOut &&
            /^\/painel(?:\/|[?#]|$)/.test(this.router.url)) {
          void this.router.navigate(['/login'], {
            queryParams: { returnUrl: this.router.url },
            replaceUrl: true
          });
        }
        this.showAdminMenu = this.userPermissionsService.isAdmin(user);
        this.showPartnersMenu = this.showAdminMenu;
        const userId = user?.id ?? null;
        if (userId === this.lastCommerceUserId) return;
        this.lastCommerceUserId = userId;
        // E-mail sign-up returns through /login without the invite URL.
        if (user && this.accessInvites.takeResumePrompt()) {
          void this.router.navigate([ACCESS_INVITE_PATH]);
        }
        // Never retain an eligibility result across account switches or logout.
        this.partnerPublicationsRequestId++;
        this.showMyPartnerPublications = false;
        this.artistAccessRequestId++;
        this.showMyArtistPortal = false;
        this.studioAccessRequestId++;
        this.showCreatorStudio = false;
        this.showCreatorStudioData = false;
        this.showFilesMenu = false;
        this.filesRequestId++;
        this.showCommerceMenu = false;
        this.showPermissionsMenu = false;
        if (userId == null) return;
        this.refreshFilesMenu();

        // Creator Studio is independent of Community and commercial roles.
        // Navigation is only a convenience; API gates every Pro operation.
        const studioRequestId = this.studioAccessRequestId;
        this.creatorStudio.myAccess().pipe(takeUntil(this.destroy$)).subscribe({
          next: access => {
            if (this.lastCommerceUserId !== userId || studioRequestId !== this.studioAccessRequestId) return;
            this.showCreatorStudio = access.allowed && access.tier === 'PRO';
            // Former subscribers retain a discoverable path to their data archive.
            this.showCreatorStudioData = !this.showCreatorStudio && !!access.sourceKind;
          },
          error: () => {
            if (this.lastCommerceUserId === userId && studioRequestId === this.studioAccessRequestId) {
              this.showCreatorStudio = false;
              this.showCreatorStudioData = false;
            }
          }
        });

        // Private commerce access is independent of the selected Community.
        this.commerceAccess.myAccess()
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: access => {
              if (this.lastCommerceUserId !== userId) return;
              this.showCommerceMenu = access.enabled &&
                (access.owner || access.permissions.some(permission => permission !== 'PARTNERS_MANAGE'));
              this.showPermissionsMenu = access.enabled && access.owner;
              this.showPartnersMenu = this.showAdminMenu || (access.enabled &&
                (access.owner || access.permissions.includes('PARTNERS_MANAGE')));
            },
            error: () => {
              if (this.lastCommerceUserId === userId) {
                this.showCommerceMenu = false;
                this.showPermissionsMenu = false;
                this.showPartnersMenu = this.showAdminMenu;
              }
            }
          });
      });

    this.communityContext.state$
      .pipe(takeUntil(this.destroy$))
      .subscribe(state => this.applyContext(state));

    this.communityContext.sessionChanged$
      .pipe(takeUntil(this.destroy$))
      .subscribe(authenticated => {
        this.isCommunityMenuOpen = false;
        this.failedCommunityImageUrls.clear();
        if (authenticated) this.initializeGlobalContext();
      });
    this.initializeGlobalContext();
  }

  private initializeGlobalContext(): void {
    if (!this.communityContext.scopedLocation(this.router.url)) {
      this.communityContext.initialize()
        .pipe(takeUntil(this.destroy$))
        .subscribe();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  userInitial(): string {
    return this.currentUser?.name.trim().charAt(0).toUpperCase() || '?';
  }

  communityInitial(community: CommunitySummary): string {
    return community.name.trim().charAt(0).toUpperCase() || '?';
  }

  communityImageUrl(community: CommunitySummary | null): string | null {
    const imageUrl = this.communityContext.communityImageUrl(community);
    if (!imageUrl || this.failedCommunityImageUrls.has(imageUrl)) return null;
    return imageUrl;
  }

  markCommunityImageFailed(community: CommunitySummary): void {
    const imageUrl = this.communityContext.communityImageUrl(community);
    if (imageUrl) this.failedCommunityImageUrls.add(imageUrl);
  }

  scopedLink(feature: CommunityScopedFeature): any[] {
    if (!this.activeCommunity) return ['/painel'];
    return ['/painel/comunidades', this.activeCommunity.communityId, feature];
  }

  selectCommunity(communityId: number): void {
    if (this.activeCommunity?.communityId === communityId) {
      this.isCommunityMenuOpen = false;
      return;
    }

    const scoped = this.communityContext.scopedLocation(this.router.url);
    this.isCommunityMenuOpen = false;

    if (scoped) {
      this.router.navigate(['/painel/comunidades', communityId, scoped.feature]);
      return;
    }

    this.communityContext.selectCommunity(communityId)
      .pipe(takeUntil(this.destroy$))
      .subscribe();
  }

  @HostListener('window:focus')
  refreshFilesMenu(): void {
    const userId = this.currentUser?.id;
    const requestId = ++this.filesRequestId;
    if (userId == null || this.isLoggingOut) {
      this.showFilesMenu = false;
      return;
    }
    this.driveBrowser.mounts().pipe(takeUntil(this.destroy$)).subscribe({
      next: mounts => {
        if (this.currentUser?.id === userId && requestId === this.filesRequestId)
          this.showFilesMenu = mounts.length > 0;
      },
      error: () => {
        if (this.currentUser?.id === userId && requestId === this.filesRequestId)
          this.showFilesMenu = false;
      }
    });
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target;
    if (
      this.isUserMenuOpen
      && this.userMenuContainer
      && !this.userMenuContainer.nativeElement.contains(target)
    ) {
      this.isUserMenuOpen = false;
    }
    if (
      this.isCommunityMenuOpen
      && this.communityMenuContainer
      && !this.communityMenuContainer.nativeElement.contains(target)
    ) {
      this.isCommunityMenuOpen = false;
    }
  }

  toggleUserMenu(): void {
    this.isUserMenuOpen = !this.isUserMenuOpen;
    if (this.isUserMenuOpen) {
      this.isCommunityMenuOpen = false;
      // Re-check when opening so newly activated/withdrawn partnerships are reflected
      // without requiring the user to sign out and back in.
      this.refreshMyPartnerPublications();
      this.refreshMyArtistAccess();
    } else {
      this.partnerPublicationsRequestId++;
      this.showMyPartnerPublications = false;
      this.artistAccessRequestId++;
      this.showMyArtistPortal = false;
    }
  }

  private refreshMyPartnerPublications(): void {
    const userId = this.currentUser?.id;
    const requestId = ++this.partnerPublicationsRequestId;
    // Fail closed in the navigation: the backend still authorizes all requests.
    this.showMyPartnerPublications = false;
    if (userId == null) return;

    this.partnerDiscord.getMyPublications()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: publications => {
          if (requestId !== this.partnerPublicationsRequestId || this.currentUser?.id !== userId) return;
          this.showMyPartnerPublications = publications.length > 0;
        },
        error: () => {
          if (requestId !== this.partnerPublicationsRequestId || this.currentUser?.id !== userId) return;
          this.showMyPartnerPublications = false;
        }
      });
  }

  private refreshMyArtistAccess(): void {
    const userId = this.currentUser?.id;
    const requestId = ++this.artistAccessRequestId;
    this.showMyArtistPortal = false;
    if (userId == null) return;

    // Eligibility is returned by the API from the canonical signed-in account,
    // including artist profiles without artwork or accrued royalties yet.
    this.commerceArtists.myAccess()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: access => {
          if (requestId !== this.artistAccessRequestId || this.currentUser?.id !== userId) return;
          this.showMyArtistPortal = access.eligible;
        },
        error: () => {
          if (requestId !== this.artistAccessRequestId || this.currentUser?.id !== userId) return;
          this.showMyArtistPortal = false;
        }
      });
  }

  toggleCommunityMenu(): void {
    if (!this.communities.length) return;
    this.isCommunityMenuOpen = !this.isCommunityMenuOpen;
    if (this.isCommunityMenuOpen) this.isUserMenuOpen = false;
  }

  toggleCommunitySection(): void {
    this.isCommunitySectionExpanded = !this.isCommunitySectionExpanded;
    try {
      sessionStorage.setItem(this.communitySectionStorageKey, String(this.isCommunitySectionExpanded));
    } catch {
      // Disabled browser storage must not block sidebar navigation.
    }
  }

  private restoreCommunitySectionState(): boolean {
    try {
      return sessionStorage.getItem(this.communitySectionStorageKey) !== 'false';
    } catch {
      return true;
    }
  }

  get commerceCompactLayout(): boolean {
    return /^\/painel\/gestao-comercial(?:\/|[?#]|$)/.test(this.activePath);
  }

  toggleMobileMenu(): void {
    this.isMobileMenuOpen = !this.isMobileMenuOpen;
  }

  closeMobileMenu(): void {
    this.isMobileMenuOpen = false;
  }

  logout(): void {
    this.isUserMenuOpen = false;
    this.partnerPublicationsRequestId++;
    this.showMyPartnerPublications = false;
    this.artistAccessRequestId++;
    this.showMyArtistPortal = false;
    this.studioAccessRequestId++;
    this.showCreatorStudio = false;
    this.showCreatorStudioData = false;
    this.filesRequestId++;
    this.showFilesMenu = false;
    this.isLoggingOut = true;

    setTimeout(() => {
      this.userService.logout().subscribe(() => {
        this.router.navigate(['/']);
      });
    }, 1500);
  }

  /** Without any link the Community group would be an empty heading. */
  get hasCommunityLinks(): boolean {
    return this.showMembersMenu || this.showTeamsMenu || this.showApplicationsMenu || this.showTriageMenu
      || this.showRecruitmentMenu || this.showActivityMenu || this.showCoddyMenu;
  }

  private applyContext(state: CommunityContextState): void {
    this.communities = state.communities;
    this.activeCommunity = state.activeCommunity;
    this.contextLoading = state.status === 'idle' || state.status === 'loading';
    this.contextError = state.status === 'error' ? state.errorMessage : '';

    const access = state.activeAccess;
    this.showMembersMenu = access?.capabilities.includes('MEMBERS_VIEW') === true;
    this.showTeamsMenu = access?.capabilities.includes('TEAM_VIEW') === true;
    this.showRecruitmentMenu = this.communityContext.canAccessFeature('recrutamento', state);
    this.showApplicationsMenu = this.communityContext.canAccessFeature('inscricoes', state);
    this.showTriageMenu = this.communityContext.canAccessFeature('triagem', state);
    this.showCommunityAccessMenu = access?.owner === true || access?.communityAdmin === true;
    this.showActivityMenu = this.showCommunityAccessMenu;
    this.showCoddyMenu = state.managedServersAvailable && state.managedDiscordServers.length > 0;
  }
}
