import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { provideRouter, RouterLink } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { UserService } from '../../../core/services/user.service';
import { CommunityContextService, CommunityContextState } from '../../../core/services/community-context.service';
import { DashboardResponse } from '../../../shared/models/api/dashboard/dashboardResponse';
import { InicioComponent } from './inicio.component';

describe('InicioComponent', () => {
  let user: jasmine.SpyObj<UserService>;
  let context: jasmine.SpyObj<CommunityContextService>;
  let state$: BehaviorSubject<CommunityContextState>;
  let component: InicioComponent;
  const community = {communityId: 10, name: 'Comunidade A', ownedByMe: false, ownerAssigned: true, member: true, networks: []};
  const access = {communityId: 10, owner: false, communityAdmin: false, activeMember: true, canManageCommunityAdmins: false, activeRoleIds: [], capabilities: ['MEMBERS_VIEW'], teamScopes: []};
  const ready: CommunityContextState = {status: 'ready', communities: [community], activeCommunity: community, activeAccess: access, managedDiscordServers: [], managedServersAvailable: true, errorMessage: ''};

  beforeEach(() => {
    user = jasmine.createSpyObj<UserService>('UserService', [
      'getUser', 'getDashboardData', 'beginDiscordLink', 'openDiscordLinkOAuth'
    ]);
    user.getUser.and.returnValue(null);
    user.getDashboardData.and.returnValue(of({} as DashboardResponse));
    state$ = new BehaviorSubject<CommunityContextState>(ready);
    context = jasmine.createSpyObj<CommunityContextService>('CommunityContextService', ['canAccessFeature'], {state$: state$.asObservable()});
    context.canAccessFeature.and.callFake((feature, state) => feature === 'membros' && !!state?.activeAccess?.capabilities.includes('MEMBERS_VIEW'));
    component = new InicioComponent(user, context);
  });

  afterEach(() => component.ngOnDestroy());

  it('only exposes authorized links for the current Community and clears them on a switch', () => {
    component.ngOnInit();
    expect(component.communityShortcuts.map(item => item.link)).toEqual([['/painel/comunidades', 10, 'membros']]);
    expect(component.visibleCommunities.map(item => item.name)).toEqual(['Comunidade A']);
    const other = {...community, communityId: 20, name: 'Comunidade B'};
    state$.next({...ready, status: 'loading', activeCommunity: other, communities: [other]});
    expect(component.communityShortcuts).toEqual([]);
    expect(component.activeCommunity).toBeNull();
    state$.next({...ready, activeCommunity: other, communities: [other]});
    expect(component.communityShortcuts).toEqual([]);
    state$.next({...ready, activeCommunity: other, communities: [other], activeAccess: {...access, communityId: 20, capabilities: []}});
    expect(component.communityShortcuts).toEqual([]);
    expect(component.activeCommunity?.communityId).toBe(20);
    state$.next({...ready, activeCommunity: other, communities: [other], activeAccess: {...access, communityId: 20}});
    expect(component.communityShortcuts.map(item => item.link)).toEqual([['/painel/comunidades', 20, 'membros']]);
  });

  it('sorts upcoming and ongoing events, excludes expired ones and deduplicates IDs', () => {
    const now = Date.now();
    const event = (id: number, start: number, end: number, isEvent: boolean) => ({id, eventName: 'Atividade ' + id, point: '', startingDatetime: new Date(now + start).toISOString(), endingDatetime: new Date(now + end).toISOString(), eventLogoUrl: '', isEvent, partnerEvent: false});
    const future = event(1, 60000, 120000, true);
    const ongoing = event(2, -60000, 60000, false);
    user.getDashboardData.and.returnValue(of({events: [future, event(3, -120000, -60000, true)], meets: [ongoing, future]} as DashboardResponse));
    component.ngOnInit();
    expect(component.filteredAgenda.map(item => item.id)).toEqual([2, 1]);
    component.agendaFilter = 'meet';
    expect(component.filteredAgenda.map(item => item.id)).toEqual([2]);
    component.agendaFilter = 'event';
    expect(component.filteredAgenda.map(item => item.id)).toEqual([1]);
  });

  it('shows an explicit failure and keeps community navigation independent', () => {
    user.getDashboardData.and.returnValue(throwError(() => new Error('offline')));
    component.ngOnInit();
    expect(component.isLoading).toBeFalse();
    expect(component.dashboardError).toContain('Não foi possível');
    expect(component.dashboardData).toBeNull();
    expect(component.communityShortcuts.length).toBe(1);
    user.getDashboardData.and.returnValue(of({} as DashboardResponse));
    component.loadDashboardData();
    expect(component.dashboardError).toBe('');
    expect(component.getDisplayValue(0)).toBe(0);
    expect(component.getDisplayValue(null)).toBe('—');
  });

  it('opens OAuth proof when user chooses Connect Discord', () => {
    user.beginDiscordLink.and.returnValue(of({ ticket: 'ticket-123' }));
    component.connectDiscord();
    expect(user.beginDiscordLink).toHaveBeenCalledTimes(1);
    expect(user.openDiscordLinkOAuth).toHaveBeenCalledOnceWith('ticket-123');
  });

  it('never redirects to provider if the authenticated API denies initiation', () => {
    user.beginDiscordLink.and.returnValue(throwError(() => new Error('401')));
    component.connectDiscord();
    expect(user.openDiscordLinkOAuth).not.toHaveBeenCalled();
    expect(component.discordLinkLoading).toBeFalse();
    expect(component.discordLinkError).toContain('Não foi possível iniciar');
  });

  it('does not submit concurrent duplicate link challenges', () => {
    user.beginDiscordLink.and.returnValue(of({ ticket: 'ticket-123' }));
    component.connectDiscord();
    component.connectDiscord();
    expect(user.beginDiscordLink).toHaveBeenCalledTimes(1);
  });
});

describe('InicioComponent responsive content structure', () => {
  let user: jasmine.SpyObj<UserService>;
  let state$: BehaviorSubject<CommunityContextState>;
  const community = {communityId: 10, name: 'Comunidade A', ownedByMe: false, ownerAssigned: true, member: true, networks: []};
  const ready: CommunityContextState = {status: 'ready', communities: [community], activeCommunity: community, activeAccess: {communityId: 10, owner: false, communityAdmin: false, activeMember: true, canManageCommunityAdmins: false, activeRoleIds: [], capabilities: ['MEMBERS_VIEW'], teamScopes: []}, managedDiscordServers: [], managedServersAvailable: true, errorMessage: ''};

  beforeEach(async () => {
    user = jasmine.createSpyObj<UserService>('UserService', ['getUser', 'getDashboardData', 'beginDiscordLink', 'openDiscordLinkOAuth']);
    user.getUser.and.returnValue(null);
    user.getDashboardData.and.returnValue(of({events: [], meets: []} as unknown as DashboardResponse));
    state$ = new BehaviorSubject(ready);
    const context = jasmine.createSpyObj<CommunityContextService>('CommunityContextService', ['canAccessFeature'], {state$: state$.asObservable()});
    context.canAccessFeature.and.callFake((feature, state) => feature === 'membros' && !!state?.activeAccess?.capabilities.includes('MEMBERS_VIEW'));
    await TestBed.configureTestingModule({
      declarations: [InicioComponent],
      imports: [CommonModule, FormsModule, RouterLink],
      providers: [provideRouter([]), {provide: UserService, useValue: user}, {provide: CommunityContextService, useValue: context}]
    }).compileComponents();
  });

  it('renders shortcuts in the first row and only a compact agenda when no events exist', () => {
    const fixture = TestBed.createComponent(InicioComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="home-primary"] [data-testid="home-shortcuts"] a[href="/painel/comunidades/10/membros"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="home-agenda-compact"]')?.textContent).toContain('Nenhum evento ou meet próximo');
    expect(root.querySelector('[data-testid="home-agenda-expanded"]')).toBeNull();
    expect(root.querySelector('[data-testid="home-secondary"] [data-testid="home-metrics"]')).not.toBeNull();
  });

  it('expands for upcoming events and keeps filters when a selected category is empty', () => {
    const start = new Date(Date.now() + 86400000).toISOString();
    user.getDashboardData.and.returnValue(of({events: [{id: 5, eventName: 'Encontro real', point: '', startingDatetime: start, endingDatetime: start, eventLogoUrl: '', isEvent: true, partnerEvent: false}], meets: []} as unknown as DashboardResponse));
    const fixture = TestBed.createComponent(InicioComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="home-agenda-expanded"]')?.textContent).toContain('Encontro real');
    expect(root.querySelector('[data-testid="home-agenda-compact"]')).toBeNull();
    fixture.componentInstance.agendaFilter = 'meet';
    fixture.detectChanges();
    const expanded = root.querySelector('[data-testid="home-agenda-expanded"]');
    expect(expanded?.textContent).toContain('Nenhuma atividade próxima neste filtro');
    expect(expanded?.querySelectorAll('button[aria-pressed]').length).toBe(3);
  });

  it('does not announce an empty agenda on API failure or retain shortcuts on tenant switch', () => {
    user.getDashboardData.and.returnValue(throwError(() => new Error('offline')));
    const fixture = TestBed.createComponent(InicioComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="home-agenda-compact"]')?.textContent).toContain('Agenda indisponível');
    expect(root.querySelector('[data-testid="home-agenda-compact"]')?.textContent).not.toContain('Nenhum evento');
    state$.next({...ready, status: 'loading', activeAccess: null});
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="home-shortcuts"] a[href="/painel/comunidades/10/membros"]')).toBeNull();
  });
});
