import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, RouterModule } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';

import {
  CommunityContextService,
  CommunityContextState
} from '../../../services/community-context.service';
import { UserPermissionsService } from '../../../services/user-permissions.service';
import { GoogleDriveBrowserService } from '../../../services/google-drive-browser.service';
import { PlatformAccessService } from '../../../services/platform-access.service';
import { CommerceArtistService } from '../../../services/commerce-artist.service';
import { CreatorStudioService } from '../../../services/creator-studio.service';
import { AccessInviteService } from '../../../services/access-invite.service';
import { PartnerDiscordService, OwnPartnerPublication } from '../../../services/partner-discord.service';
import { UserService } from '../../../services/user.service';
import { User } from '../../../../shared/models/user';
import { BaseLayoutDashboardComponent } from './base-layout-dashboard.component';

@Component({ standalone: false, template: '' })
class TestDashboardPageComponent {}

describe('BaseLayoutDashboardComponent', () => {
  let component: BaseLayoutDashboardComponent;
  let fixture: ComponentFixture<BaseLayoutDashboardComponent>;
  let user$: BehaviorSubject<User | null>;
  let context$: BehaviorSubject<CommunityContextState>;
  let sessionChanged$: Subject<boolean>;
  let context: jasmine.SpyObj<CommunityContextService>;
  let commerce: jasmine.SpyObj<PlatformAccessService>;
  let files: jasmine.SpyObj<GoogleDriveBrowserService>;
  let partners: jasmine.SpyObj<PartnerDiscordService>;
  let artists: jasmine.SpyObj<CommerceArtistService>;
  let creators: jasmine.SpyObj<CreatorStudioService>;
  let accessInvites: jasmine.SpyObj<AccessInviteService>;
  let router: Router;

  const user: User = {
    id: 1,
    name: 'Luna',
    email: 'luna@example.com',
    roles: [],
    permissions: [],
    profileImageUrl: null
  };

  const community = {
    communityId: 1,
    name: 'BraFurries',
    ownedByMe: false,
    ownerAssigned: true,
    member: true,
    networks: [{ type: 'DISCORD', externalId: '123', name: 'BraFurries', active: true }]
  };

  const baseState: CommunityContextState = {
    status: 'ready',
    communities: [community],
    activeCommunity: community,
    activeAccess: {
      communityId: 1,
      owner: false,
      communityAdmin: false,
      activeMember: true,
      canManageCommunityAdmins: false,
      activeRoleIds: [],
      capabilities: [],
      teamScopes: []
    },
    managedDiscordServers: [],
    managedServersAvailable: true,
    errorMessage: ''
  };

  const ownPublication: OwnPartnerPublication = {
    partnerId: 17,
    partnerName: 'República Indie',
    guildId: '123456789012345678',
    threadId: '234567890123456789'
  };

  beforeEach(async () => {
    sessionStorage.removeItem('brafurries.dashboard.community-section-expanded');
    user$ = new BehaviorSubject<User | null>(user);
    context$ = new BehaviorSubject<CommunityContextState>(baseState);
    sessionChanged$ = new Subject<boolean>();
    context = jasmine.createSpyObj<CommunityContextService>(
      'CommunityContextService',
      ['initialize', 'selectCommunity', 'scopedLocation', 'communityImageUrl', 'canAccessFeature'],
      { state$: context$.asObservable(), sessionChanged$: sessionChanged$.asObservable() }
    );
    files = jasmine.createSpyObj<GoogleDriveBrowserService>('GoogleDriveBrowserService', ['mounts']);
    files.mounts.and.returnValue(of([]));
    commerce = jasmine.createSpyObj<PlatformAccessService>('PlatformAccessService', ['myAccess']);
    partners = jasmine.createSpyObj<PartnerDiscordService>('PartnerDiscordService', ['getMyPublications']);
    partners.getMyPublications.and.returnValue(of([]));
    artists = jasmine.createSpyObj<CommerceArtistService>('CommerceArtistService', ['myAccess']);
    artists.myAccess.and.returnValue(of({ eligible: false }));
    creators = jasmine.createSpyObj<CreatorStudioService>('CreatorStudioService', ['myAccess']);
    accessInvites = jasmine.createSpyObj<AccessInviteService>('AccessInviteService', ['takeResumePrompt']);
    accessInvites.takeResumePrompt.and.returnValue(false);
    creators.myAccess.and.returnValue(of({ allowed: false, tier: null, status: 'NOT_AUTHORIZED', sourceKind: null, expiresAtUtc: null }));
    commerce.myAccess.and.returnValue(of({ enabled: false, owner: false, permissions: [] }));
    context.initialize.and.returnValue(of({ kind: 'ready', state: baseState }));
    context.selectCommunity.and.returnValue(of({ kind: 'ready', state: baseState }));
    context.scopedLocation.and.returnValue(null);
    context.communityImageUrl.and.returnValue(null);
    context.canAccessFeature.and.returnValue(false);

    await TestBed.configureTestingModule({
      declarations: [BaseLayoutDashboardComponent, TestDashboardPageComponent],
      imports: [CommonModule, RouterModule.forRoot([{ path: 'painel/perfil', component: TestDashboardPageComponent }])],
      providers: [
        { provide: UserPermissionsService, useValue: { isAdmin: () => false } },
        { provide: UserService, useValue: { user$: user$.asObservable(), logout: () => of(true) } },
        { provide: CommunityContextService, useValue: context },
        { provide: PlatformAccessService, useValue: commerce },
        { provide: GoogleDriveBrowserService, useValue: files },
        { provide: PartnerDiscordService, useValue: partners },
        { provide: CommerceArtistService, useValue: artists },
        { provide: CreatorStudioService, useValue: creators },
        { provide: AccessInviteService, useValue: accessInvites }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(BaseLayoutDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('uses an overlay sidebar through tablet widths throughout commercial management', () => {
    const root = fixture.nativeElement as HTMLElement;
    component.activePath = '/painel/gestao-comercial/financeiro?tab=sales';
    component.isMobileMenuOpen = false;
    fixture.detectChanges();
    expect(component.commerceCompactLayout).toBeTrue();
    expect(root.querySelector('.dashboard-sidebar')?.classList.contains('xl:relative')).toBeTrue();
    expect(root.querySelector('main > header')?.classList.contains('xl:hidden')).toBeTrue();
    component.toggleMobileMenu();
    fixture.detectChanges();
    expect(root.querySelector('.dashboard-sidebar')?.classList.contains('translate-x-0')).toBeTrue();
    expect(root.querySelector('.dashboard-shell > div.fixed')?.classList.contains('xl:hidden')).toBeTrue();
    component.closeMobileMenu();
    for (const path of ['/painel/gestao-comercial', '/painel/gestao-comercial/catalogo?tab=artworks',
      '/painel/gestao-comercial/catalogo/', '/painel/gestao-comercial#cadastros']) {
      component.activePath = path;
      fixture.detectChanges();
      expect(component.commerceCompactLayout).withContext(path).toBeTrue();
      expect(root.querySelector('.dashboard-sidebar')?.classList.contains('xl:relative')).toBeTrue();
      expect(root.querySelector('main > header')?.classList.contains('xl:hidden')).toBeTrue();
    }
    component.activePath = '/painel/gestao-comercial-extra';
    expect(component.commerceCompactLayout).toBeFalse();
    component.activePath = '/painel/perfil';
    fixture.detectChanges();
    expect(component.commerceCompactLayout).toBeFalse();
    expect(root.querySelector('.dashboard-sidebar')?.classList.contains('md:relative')).toBeTrue();
    expect(root.querySelector('main > header')?.classList.contains('md:hidden')).toBeTrue();
  });

  it('redirects an invalidated dashboard session to login, preserving the current deep link', async () => {
    await router.navigateByUrl('/painel/perfil?aba=seguranca#sessoes');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    user$.next(null);

    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/painel/perfil?aba=seguranca#sessoes' },
      replaceUrl: true
    });
  });

  it('resumes a pending access invite once after a new login', () => {
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    accessInvites.takeResumePrompt.and.returnValue(true);
    user$.next({ ...(user$.value as User), id: 4242 });
    expect(navigate).toHaveBeenCalledWith(['/convite']);
    navigate.calls.reset();
    accessInvites.takeResumePrompt.and.returnValue(false);
    user$.next({ ...(user$.value as User), id: 4243 });
    expect(navigate).not.toHaveBeenCalledWith(['/convite']);
  });

  it('does not override the explicit logout navigation when the session clears', async () => {
    await router.navigateByUrl('/painel/perfil');
    const navigate = spyOn(router, 'navigate').and.resolveTo(true);
    component.isLoggingOut = true;
    user$.next(null);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('hides Minhas Parcerias for users with no eligible published partnerships', () => {
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-parcerias"]')).toBeNull();
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(partners.getMyPublications).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-parcerias"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/painel/perfil"]')).toBeTruthy();
  });

  it('shows Minhas Parcerias only when the authenticated representative has a publication', () => {
    partners.getMyPublications.and.returnValue(of([ownPublication]));
    component.toggleUserMenu();
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector('a[href="/painel/minhas-parcerias"]') as HTMLAnchorElement | null;
    expect(link?.textContent).toContain('Minhas publicações de parceiros');
  });

  it('rechecks eligibility each time the profile menu opens', () => {
    partners.getMyPublications.and.returnValues(of([]), of([ownPublication]), of([]));
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyPartnerPublications).toBeFalse();

    component.toggleUserMenu();
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyPartnerPublications).toBeTrue();

    component.toggleUserMenu();
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyPartnerPublications).toBeFalse();
    expect(partners.getMyPublications).toHaveBeenCalledTimes(3);
  });

  it('clears eligibility on logout and ignores responses from a previous account', () => {
    const previousAccount = new Subject<OwnPartnerPublication[]>();
    partners.getMyPublications.and.returnValues(previousAccount.asObservable(), of([]));
    component.toggleUserMenu();
    user$.next(null);
    user$.next({ ...user, id: 2, name: 'Nova conta' });
    previousAccount.next([ownPublication]);
    fixture.detectChanges();
    expect(component.showMyPartnerPublications).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-parcerias"]')).toBeNull();

    component.toggleUserMenu();
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(partners.getMyPublications).toHaveBeenCalledTimes(2);
    expect(component.showMyPartnerPublications).toBeFalse();
  });

  it('does not expose the link when the eligibility request fails', () => {
    partners.getMyPublications.and.returnValue(throwError(() => new Error('Network unavailable')));
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyPartnerPublications).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-parcerias"]')).toBeNull();
  });

  it('only shows Arquivos for an account with an authorized mount and clears it on logout', () => {
    expect(component.showFilesMenu).toBeFalse();
    files.mounts.and.returnValue(of([{id:'folder_id',name:'Eventos'}]));
    user$.next({ ...user, id: 2 });
    fixture.detectChanges();
    expect(component.showFilesMenu).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/painel/arquivos"]')).toBeTruthy();
    user$.next(null);
    fixture.detectChanges();
    expect(component.showFilesMenu).toBeFalse();
  });

  it('hides the Studio menu from people without explicit Pro authorization', () => {
    expect(creators.myAccess).toHaveBeenCalledTimes(1);
    expect(component.showCreatorStudio).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/painel/creators"]')).toBeNull();
  });

  it('shows the Studio menu only when the authenticated account has active Pro', () => {
    creators.myAccess.and.returnValue(of({
      allowed: true, tier: 'PRO', status: 'ACTIVE',
      sourceKind: 'PILOT', expiresAtUtc: null
    }));
    user$.next({ ...user, id: 2 });
    fixture.detectChanges();
    expect(component.showCreatorStudio).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/painel/creators"]')).toBeTruthy();

    creators.myAccess.and.returnValue(of({
      allowed: true, tier: 'FREE', status: 'ACTIVE',
      sourceKind: 'INVITE', expiresAtUtc: null
    }));
    user$.next({ ...user, id: 3 });
    fixture.detectChanges();
    expect(component.showCreatorStudio).toBeFalse();
    expect(component.showCreatorStudioData).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/painel/creators"]')?.textContent)
      .toContain('Meus dados Creators');
  });

  it('keeps personal data export discoverable when a pilot Pro is revoked', () => {
    creators.myAccess.and.returnValue(of({
      allowed: false, tier: 'PRO', status: 'REVOKED',
      sourceKind: 'PILOT', expiresAtUtc: null
    }));
    user$.next({ ...user, id: 9 });
    fixture.detectChanges();
    expect(component.showCreatorStudio).toBeFalse();
    expect(component.showCreatorStudioData).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/painel/creators"]')?.textContent)
      .toContain('Meus dados Creators');
    user$.next(null);
    fixture.detectChanges();
    expect(component.showCreatorStudioData).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/painel/creators"]')).toBeNull();
  });

  it('hides Minhas Artes for ordinary accounts without an artist link', () => {
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(artists.myAccess).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-artes"]')).toBeNull();
  });

  it('shows Minhas Artes for a linked artist even when no royalties have accrued yet', () => {
    artists.myAccess.and.returnValue(of({ eligible: true }));
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyArtistPortal).toBeTrue();
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-artes"]')?.textContent)
      .toContain('Minhas artes e royalties');
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-parcerias"]')).toBeNull();
  });

  it('rechecks artist eligibility when reopening the profile menu', () => {
    artists.myAccess.and.returnValues(of({ eligible: true }), of({ eligible: false }));
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyArtistPortal).toBeTrue();
    component.toggleUserMenu();
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyArtistPortal).toBeFalse();
    expect(artists.myAccess).toHaveBeenCalledTimes(2);
  });

  it('ignores an old artist lookup after changing accounts', () => {
    const oldLookup = new Subject<{ eligible: boolean }>();
    artists.myAccess.and.returnValues(oldLookup.asObservable(), of({ eligible: false }));
    component.toggleUserMenu();
    user$.next(null);
    user$.next({ ...user, id: 2 });
    oldLookup.next({ eligible: true });
    fixture.detectChanges();
    expect(component.showMyArtistPortal).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-artes"]')).toBeNull();

    component.toggleUserMenu();
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(artists.myAccess).toHaveBeenCalledTimes(2);
    expect(component.showMyArtistPortal).toBeFalse();
  });

  it('does not expose Minhas Artes when the eligibility request fails', () => {
    artists.myAccess.and.returnValue(throwError(() => new Error('offline')));
    component.toggleUserMenu();
    fixture.detectChanges();
    expect(component.showMyArtistPortal).toBeFalse();
    expect(fixture.nativeElement.querySelector('a[href="/painel/minhas-artes"]')).toBeNull();
  });

  it('reinitializes global navigation on a new login but not logout', () => {
    context.initialize.calls.reset();
    sessionChanged$.next(false);
    expect(context.initialize).not.toHaveBeenCalled();
    sessionChanged$.next(true);
    expect(context.initialize).toHaveBeenCalledTimes(1);
    expect(context.initialize).toHaveBeenCalledWith();
  });

  it('initializes the persisted Community context once for global navigation', () => {
    expect(context.initialize).toHaveBeenCalledWith();
    expect(component.activeCommunity?.communityId).toBe(1);
  });

  it('highlights the active Community row with an explicit current badge and no checkmark', () => {
    context$.next({
      ...baseState,
      communities: [
        community,
        { ...community, communityId: 2, name: 'Outra', networks: [] }
      ]
    });
    component.toggleCommunityMenu();
    fixture.detectChanges();

    const activeRow = fixture.nativeElement.querySelector('button.border-braPurple') as HTMLButtonElement | null;

    expect(activeRow).toBeTruthy();
    expect(activeRow?.textContent).toContain('BraFurries');
    expect(activeRow?.textContent).toContain('Atual');
    expect(activeRow?.textContent).not.toContain('✓');
  });

  it('shows the managed Discord icon as the Community photo when available', () => {
    context.communityImageUrl.and.returnValue('https://cdn.example/community.webp');
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector('img[alt="Foto de BraFurries"]') as HTMLImageElement | null;
    expect(image?.src).toContain('https://cdn.example/community.webp');
  });

  it('falls back to the Community initial when the managed Discord icon fails', () => {
    context.communityImageUrl.and.returnValue('https://cdn.example/community.webp');
    fixture.detectChanges();

    const image = fixture.nativeElement.querySelector('img[alt="Foto de BraFurries"]') as HTMLImageElement | null;
    expect(image).toBeTruthy();

    image!.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(component.communityImageUrl(community)).toBeNull();
    expect(fixture.nativeElement.querySelector('img[alt="Foto de BraFurries"]')).toBeFalsy();
  });

  it('updates the sidebar name reactively without reload', () => {
    user$.next({ ...user, name: 'Luna Nova' });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Luna Nova');
  });

  it('shows only capabilities from the active Community', () => {
    context$.next({
      ...baseState,
      communities: [
        community,
        { ...community, communityId: 2, name: 'Outra', networks: [] }
      ],
      activeAccess: {
        ...baseState.activeAccess!,
        capabilities: ['TEAM_VIEW']
      }
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Times');
    expect(text).not.toContain('Membros');
  });

  it('does not leak a capability from another Community into the active sidebar', () => {
    context$.next({
      ...baseState,
      communities: [
        community,
        { ...community, communityId: 2, name: 'Community com membros', networks: [] }
      ],
      activeAccess: {
        ...baseState.activeAccess!,
        capabilities: []
      }
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('Membros');
  });

  it('shows Membros for MEMBERS_VIEW and admin areas only for Owner/Admin', () => {
    context$.next({
      ...baseState,
      activeAccess: {
        ...baseState.activeAccess!,
        communityAdmin: true,
        capabilities: ['MEMBERS_VIEW']
      }
    });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Membros');
    expect(text).not.toContain('Acessos');
    expect(text).toContain('Atividade');
    expect(text).not.toContain('Times');
  });

  it('keeps Coddy dependent on a managed Discord network, not Community Admin', () => {
    context$.next({
      ...baseState,
      activeAccess: {
        ...baseState.activeAccess!,
        communityAdmin: true
      },
      managedDiscordServers: []
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('🤖 Coddy');

    context$.next({
      ...baseState,
      activeAccess: baseState.activeAccess,
      managedDiscordServers: [
        { guildId: '123', name: 'BraFurries', memberCount: 5500, botOnline: true }
      ]
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('🤖 Coddy');
  });

  it('preserves the current scoped feature when switching Community', () => {
    context.scopedLocation.and.returnValue({ communityId: 1, feature: 'membros' });
    spyOn(router, 'navigate').and.resolveTo(true);

    component.selectCommunity(2);

    expect(router.navigate).toHaveBeenCalledWith(['/painel/comunidades', 2, 'membros']);
    expect(context.selectCommunity).not.toHaveBeenCalled();
  });

  it('changes persisted context directly on a global page', () => {
    context.scopedLocation.and.returnValue(null);

    component.selectCommunity(2);

    expect(context.selectCommunity).toHaveBeenCalledWith(2);
  });

  it('leaves the Coddy invitation out of the sidebar links and hides an empty Community group', () => {
    context$.next({
      ...baseState,
      activeAccess: { ...baseState.activeAccess!, owner: false, communityAdmin: false, capabilities: [] },
      managedDiscordServers: []
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('a[href*="discord.com/oauth2"]')).toBeNull();
    expect(component.hasCommunityLinks).toBeFalse();
    expect(root.querySelector('[aria-controls="community-navigation-links"]')).toBeNull();
  });

  it('collapses Community links without hiding the section heading or other navigation', () => {
    context$.next({
      ...baseState,
      activeAccess: { ...baseState.activeAccess!, capabilities: ['MEMBERS_VIEW', 'TEAM_VIEW'] }
    });
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('[aria-controls="community-navigation-links"]') as HTMLButtonElement;
    expect(toggle).toBeTruthy();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector('#community-navigation-links')?.textContent).toContain('Membros');

    toggle.click();
    fixture.detectChanges();

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.nativeElement.querySelector('#community-navigation-links')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Início');
    expect(fixture.nativeElement.textContent).toContain('Community');
    expect(sessionStorage.getItem('brafurries.dashboard.community-section-expanded')).toBe('false');

    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(sessionStorage.getItem('brafurries.dashboard.community-section-expanded')).toBe('true');
  });

  it('restores collapsed Community state within the same tab session', () => {
    context$.next({ ...baseState, activeAccess: { ...baseState.activeAccess!, capabilities: ['MEMBERS_VIEW'] } });
    sessionStorage.setItem('brafurries.dashboard.community-section-expanded', 'false');
    const secondFixture = TestBed.createComponent(BaseLayoutDashboardComponent);
    secondFixture.detectChanges();

    expect(secondFixture.componentInstance.isCommunitySectionExpanded).toBeFalse();
    expect(secondFixture.nativeElement.querySelector('#community-navigation-links')).toBeNull();
    expect(secondFixture.nativeElement.querySelector('[aria-controls="community-navigation-links"]')
      ?.getAttribute('aria-expanded')).toBe('false');
    secondFixture.destroy();
  });

  it('opens and closes the mobile menu explicitly', () => {
    expect(component.isMobileMenuOpen).toBeFalse();

    component.toggleMobileMenu();
    expect(component.isMobileMenuOpen).toBeTrue();

    component.closeMobileMenu();
    expect(component.isMobileMenuOpen).toBeFalse();
  });

  it('closes the mobile menu after successful navigation', async () => {
    component.isMobileMenuOpen = true;

    await router.navigateByUrl('/painel/perfil');
    fixture.detectChanges();

    expect(component.isMobileMenuOpen).toBeFalse();
  });

  it('uses a scrollable mobile-safe sidebar navigation region', () => {
    const sidebar = fixture.nativeElement.querySelector('.dashboard-sidebar') as HTMLElement;
    const nav = fixture.nativeElement.querySelector('.dashboard-nav') as HTMLElement;

    expect(sidebar).toBeTruthy();
    expect(nav).toBeTruthy();
    expect(nav.className).toContain('dashboard-nav');
  });

  it('keeps private commerce independent of the active Community and hides it without access', () => {
    expect(fixture.nativeElement.querySelector('a[href="/painel/gestao-comercial"]')).toBeNull();

    commerce.myAccess.and.returnValue(of({
      enabled: true, owner: true, permissions: ['PAYMENTS_RECORD']
    }));
    user$.next(null);
    user$.next(user);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('a[href="/painel/gestao-comercial"]')).toBeTruthy();
    context$.next({ ...baseState, activeCommunity: null, activeAccess: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/painel/gestao-comercial"]')).toBeTruthy();

    user$.next(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/painel/gestao-comercial"]')).toBeNull();
  });

  it('groups finance navigation under administration, not the general menu', () => {
    commerce.myAccess.and.returnValue(of({ enabled: true, owner: false, permissions: ['FINANCE_VIEW'] }));
    user$.next(null);
    user$.next(user);
    fixture.detectChanges();

    const management = fixture.nativeElement.querySelector('a[href="/painel/gestao-comercial"]') as HTMLElement;
    expect(management).toBeTruthy();
    expect(management.parentElement?.textContent).toContain('Administração');
    expect(management.parentElement?.textContent).not.toContain('Permissões de acesso');
    expect(fixture.nativeElement.querySelectorAll('a[href="/painel/admin/permissoes"]').length).toBe(0);
    expect(fixture.nativeElement.querySelectorAll('a[href="/painel/admin/parceiros"]').length).toBe(0);
  });

  it('shows only partners, not commerce, for an isolated PARTNERS_MANAGE grant', () => {
    commerce.myAccess.and.returnValue(of({ enabled: true, owner: false, permissions: ['PARTNERS_MANAGE'] }));
    user$.next(null);
    user$.next(user);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/painel/admin/parceiros"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('a[href="/painel/gestao-comercial"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('a[href="/painel/admin/permissoes"]')).toBeNull();
    const administration = fixture.nativeElement.querySelector('a[href="/painel/admin/parceiros"]') as HTMLElement;
    expect(administration?.textContent).toContain('Administração');
    expect(administration?.textContent).not.toContain('Permissões');
  });

  it('shows owner-only permissions navigation independent of Community selection', () => {
    commerce.myAccess.and.returnValue(of({ enabled: true, owner: true, permissions: [] }));
    user$.next(null);
    user$.next(user);
    fixture.detectChanges();
    const administration = fixture.nativeElement.querySelector('a[href="/painel/admin/permissoes"]') as HTMLElement;
    expect(administration).toBeTruthy();
    expect(administration.textContent).toContain('Administração');
    expect(administration.textContent).not.toContain('Permissões');

    context$.next({ ...baseState, activeCommunity: null, activeAccess: null });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('a[href="/painel/admin/permissoes"]')).toBeTruthy();
  });

  it('keeps Community management only in the selector dropdown, not in the sidebar links', () => {
    const navigation = fixture.nativeElement.querySelector('.dashboard-nav') as HTMLElement;
    expect(navigation.querySelector('a[href="/painel/comunidades"]')).toBeNull();

    component.toggleCommunityMenu();
    fixture.detectChanges();
    const invite = (fixture.nativeElement as HTMLElement).querySelector('a[href*="discord.com/oauth2"]') as HTMLAnchorElement;
    expect(invite.textContent).toContain('Adicionar o Coddy');
    expect(invite.target).toBe('_blank');
    expect(navigation.contains(invite)).toBeFalse();
    const manageButtons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button');
    const manageButton = Array.from(manageButtons)
      .find(button => button.textContent?.includes('Gerenciar Communities'));
    expect(manageButton).toBeTruthy();

    const navigate = spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));
    manageButton!.click();
    expect(navigate).toHaveBeenCalledOnceWith(['/painel/comunidades']);

    expect(navigation.querySelector('a[href="/painel/membros"]')).toBeFalsy();
    expect(navigation.querySelector('a[href="/painel/servidores"]')).toBeFalsy();
  });
});
