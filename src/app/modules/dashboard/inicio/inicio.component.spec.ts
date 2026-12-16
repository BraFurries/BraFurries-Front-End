import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { PendingReview, PendingReviewPage, RecruitmentPendingReviewsService } from '../../../core/services/recruitment-pending-reviews.service';
import { PendingDecision, RecruitmentPendingDecisionsService } from '../../../core/services/recruitment-pending-decisions.service';
import { UserService } from '../../../core/services/user.service';
import { CommunityContextService, CommunityContextState } from '../../../core/services/community-context.service';
import { DashboardResponse } from '../../../shared/models/api/dashboard/dashboardResponse';
import { InicioComponent } from './inicio.component';

describe('InicioComponent', () => {
  let user: jasmine.SpyObj<UserService>;
  let context: jasmine.SpyObj<CommunityContextService>;
  let state$: BehaviorSubject<CommunityContextState>;
  let component: InicioComponent;
  let reviews: jasmine.SpyObj<RecruitmentPendingReviewsService>;
  let decisions: jasmine.SpyObj<RecruitmentPendingDecisionsService>;
  const review: PendingReview = {applicationId: 1, processId: 2, processTitle: 'Seleção', candidateUserId: 3, stageId: 4, stageName: 'Entrevista', submittedAt: '2026-12-01', action: 'VOTE'};
  const decision: PendingDecision = {...review, candidateName: null, objective: true};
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
    context.canAccessFeature.and.callFake((feature, state) =>
      (feature === 'membros' && !!state?.activeAccess?.capabilities.includes('MEMBERS_VIEW')) ||
      (feature === 'triagem' && !!state?.activeAccess?.capabilities.includes('RECRUITMENT_REVIEW_APPLICATIONS')));
    reviews = jasmine.createSpyObj<RecruitmentPendingReviewsService>('RecruitmentPendingReviewsService', ['pending']);
    decisions = jasmine.createSpyObj<RecruitmentPendingDecisionsService>('RecruitmentPendingDecisionsService', ['pending']);
    reviews.pending.and.returnValue(of({items: [], nextBeforeId: null}));
    decisions.pending.and.returnValue(of({items: [], nextBeforeId: null}));
    component = new InicioComponent(user, context, reviews, decisions);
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

  it('does not query recruitment without authorized triage access', () => {
    component.ngOnInit();
    expect(reviews.pending).not.toHaveBeenCalled();
    expect(decisions.pending).not.toHaveBeenCalled();
    expect(component.pendingReview).toBeNull();
    expect(component.pendingDecision).toBeNull();
  });

  const reviewerState = (): CommunityContextState => ({
    ...ready, activeAccess: {...access, capabilities: ['RECRUITMENT_REVIEW_APPLICATIONS']}
  });

  it('shows the responsibility card only for confirmed recruitment work or an event commitment', () => {
    component.ngOnInit();
    expect(component.hasResponsibilities).toBeFalse();

    reviews.pending.and.returnValue(of({items: [review], nextBeforeId: null}));
    state$.next(reviewerState());
    expect(component.responsibilityCommunity?.communityId).toBe(10);
    expect(component.hasResponsibilities).toBeTrue();

    state$.next({...ready, status: 'loading'});
    expect(component.responsibilityCommunity).toBeNull();
    expect(component.hasResponsibilities).toBeFalse();

    const managed = {id: 11, eventName: 'Meet', point: '', startingDatetime: '2026-12-19', endingDatetime: '2026-12-19', eventLogoUrl: ''};
    user.getDashboardData.and.returnValue(of({nextManagedEvent: managed} as DashboardResponse));
    component.loadDashboardData();
    expect(component.hasResponsibilities).toBeTrue();
    expect(component.responsibilityCommunity).toBeNull();

    state$.next(reviewerState());
    expect(component.hasResponsibilities).toBeTrue();
    expect(component.responsibilityCommunity?.communityId).toBe(10);
  });

  it('finds an actual pending item across an empty scanned page and stops once found', () => {
    reviews.pending.and.returnValues(of({items: [], nextBeforeId: 50}), of({items: [review], nextBeforeId: 20}));
    decisions.pending.and.returnValue(of({items: [decision], nextBeforeId: null}));
    state$.next(reviewerState());
    component.ngOnInit();
    expect(reviews.pending.calls.allArgs()).toEqual([[10, undefined], [10, 50]]);
    expect(component.pendingReview).toEqual(review);
    expect(component.pendingDecision).toEqual(decision);
    state$.next(reviewerState());
    expect(decisions.pending).toHaveBeenCalledTimes(1);
  });

  it('keeps independent confirmed queues when the other request is denied', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValue(throwError(() => ({status: 403})));
    decisions.pending.and.returnValue(of({items: [decision], nextBeforeId: null}));
    component.ngOnInit();
    expect(component.pendingReview).toBeNull();
    expect(component.pendingDecision).toEqual(decision);
  });

  it('has no pending preview if both queues are empty or unavailable', () => {
    state$.next(reviewerState());
    decisions.pending.and.returnValue(throwError(() => ({status: 404})));
    component.ngOnInit();
    expect(component.pendingReview).toBeNull();
    expect(component.pendingDecision).toBeNull();
  });

  it('cancels previous Community requests and clears preview when access is lost', () => {
    const late = new Subject<PendingReviewPage>();
    state$.next(reviewerState());
    reviews.pending.and.returnValues(late, of({items: [], nextBeforeId: null}));
    decisions.pending.and.returnValues(of({items: [decision], nextBeforeId: null}), of({items: [], nextBeforeId: null}));
    component.ngOnInit();
    expect(component.pendingDecision).toEqual(decision);
    const other = {...community, communityId: 20};
    state$.next({...reviewerState(), activeCommunity: other, status: 'loading'});
    expect(component.pendingDecision).toBeNull();
    state$.next({...reviewerState(), activeCommunity: other, activeAccess: {...reviewerState().activeAccess!, communityId: 20}});
    late.next({items: [review], nextBeforeId: null});
    expect(component.pendingReview).toBeNull();
    expect(reviews.pending.calls.allArgs()).toEqual([[10, undefined], [20, undefined]]);
    state$.next({...reviewerState(), activeCommunity: other, activeAccess: {...access, communityId: 20}});
    expect(component.pendingReview).toBeNull();
    expect(component.pendingDecision).toBeNull();
  });

  it('stops at a non-progressing pagination cursor', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValue(of({items: [], nextBeforeId: 50}));
    component.ngOnInit();
    expect(reviews.pending).toHaveBeenCalledTimes(2);
    expect(component.pendingReview).toBeNull();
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
