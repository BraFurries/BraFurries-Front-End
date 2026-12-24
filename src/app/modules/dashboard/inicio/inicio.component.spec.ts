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
  let sessionChanged$: Subject<boolean>;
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
    sessionChanged$ = new Subject<boolean>();
    context = jasmine.createSpyObj<CommunityContextService>('CommunityContextService', ['canAccessFeature'], {state$: state$.asObservable(), sessionChanged$: sessionChanged$.asObservable()});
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

  it('clears the previous profile and dashboard and ignores late dashboard data on session change', () => {
    const oldRequest = new Subject<DashboardResponse>();
    user.getUser.and.returnValue({id: 1, name: 'Conta A', email: 'a@example.com', roles: [], permissions: [], profileImageUrl: null});
    user.getDashboardData.and.returnValue(oldRequest);
    component.ngOnInit();
    expect(component.userName).toBe('Conta A');

    user.getUser.and.returnValue(null);
    state$.next({...ready, status: 'idle', communities: [], activeCommunity: null, activeAccess: null});
    sessionChanged$.next(false);
    expect(component.userName).toBe('visitante');
    expect(component.dashboardData).toBeNull();

    const data = {analytics: [{name: 'Conta B', data: '0'}]} as DashboardResponse;
    user.getUser.and.returnValue({id: 2, name: 'Conta B', email: 'b@example.com', roles: [], permissions: [], profileImageUrl: null});
    user.getDashboardData.and.returnValue(of(data));
    sessionChanged$.next(true);
    oldRequest.next({analytics: [{name: 'Conta A', data: '1'}]} as DashboardResponse);
    oldRequest.complete();
    expect(component.userName).toBe('Conta B');
    expect(component.dashboardData).toEqual(data);
    expect(user.getDashboardData).toHaveBeenCalledTimes(2);
  });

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

  it('uses no dedicated side column without both useful panels and clears access on a switch', () => {
    const empty = {...ready, communities: [], activeCommunity: null, activeAccess: null};
    state$.next(empty);
    component.ngOnInit();
    expect(component.showCommunityShortcuts).toBeFalse();
    expect(component.showNetworkMetrics).toBeFalse();
    expect(component.hasDedicatedSideColumn).toBeFalse();

    state$.next(ready);
    expect(component.showCommunityShortcuts).toBeTrue();
    expect(component.hasDedicatedSideColumn).toBeFalse();

    user.getDashboardData.and.returnValue(of({analytics: [{name: 'Membros', data: '0'}]} as DashboardResponse));
    component.loadDashboardData();
    expect(component.showNetworkMetrics).toBeTrue();
    expect(component.hasDedicatedSideColumn).toBeTrue();

    state$.next({...ready, status: 'loading'});
    expect(component.showCommunityShortcuts).toBeFalse();
    expect(component.showNetworkMetrics).toBeTrue();
    expect(component.hasDedicatedSideColumn).toBeFalse();

    state$.next({...ready, activeAccess: {...access, capabilities: []}});
    expect(component.showCommunityShortcuts).toBeFalse();
    expect(component.hasDedicatedSideColumn).toBeFalse();
  });

  it('shows actual network metrics independently, and hides empty or unavailable results', () => {
    const request = new Subject<DashboardResponse>();
    user.getDashboardData.and.returnValue(request);
    component.ngOnInit();
    expect(component.showNetworkMetrics).toBeFalse();
    request.next({servers: [{name: 'Discord', totalMembers: 0, newMembers7D: '0', engagement: '0'}]} as DashboardResponse);
    request.complete();
    expect(component.showNetworkMetrics).toBeTrue();

    user.getDashboardData.and.returnValue(of({analytics: [], servers: []} as unknown as DashboardResponse));
    component.loadDashboardData();
    expect(component.showNetworkMetrics).toBeFalse();

    user.getDashboardData.and.returnValue(throwError(() => new Error('indisponível')));
    component.loadDashboardData();
    expect(component.showNetworkMetrics).toBeFalse();
    expect(component.hasDedicatedSideColumn).toBeFalse();
  });

  it('keeps a two-community preview, prioritizes the active one and counts the rest', () => {
    const others = [20, 30, 40, 50, 60].map(communityId => ({...community, communityId, name: 'Comunidade ' + communityId}));
    const communities = [...others, community];
    state$.next({...ready, communities});
    component.ngOnInit();
    expect(component.communityPreview.map(item => item.communityId)).toEqual([10, 20]);
    expect(component.hiddenCommunityCount).toBe(4);
    expect(component.visibleCommunities).toEqual(communities);
    expect(communities.map(item => item.communityId)).toEqual([20, 30, 40, 50, 60, 10]);

    state$.next({...ready, communities, activeCommunity: others[2], activeAccess: {...access, communityId: 40}});
    expect(component.communityPreview.map(item => item.communityId)).toEqual([40, 20]);

    component.communitiesExpanded = true;
    expect(component.communityPreview.map(item => item.communityId)).toEqual([40, 20, 30, 50, 60, 10]);
    expect(component.hiddenCommunityCount).toBe(4);
    component.communitiesExpanded = false;

    state$.next({...ready, communities, activeCommunity: others[2]});
    expect(component.communityPreview.map(item => item.communityId)).toEqual([20, 30]);

    state$.next({...ready, status: 'loading'});
    expect(component.communityPreview).toEqual([]);
    expect(component.hiddenCommunityCount).toBe(0);

    state$.next(ready);
    expect(component.communityPreview).toEqual([community]);
    expect(component.hiddenCommunityCount).toBe(0);
  });

  it('suggests Coddy only after the complete Community list is ready and no active Discord is owned', () => {
    const discord = {type: 'DISCORD', externalId: '123', name: 'Servidor', active: true};
    const member = {...community, networks: [discord]};
    const owner = {...community, communityId: 20, ownedByMe: true, networks: [discord]};
    state$.next({...ready, status: 'loading', communities: [member]});
    component.ngOnInit();
    expect(component.showCoddyInvite).toBeFalse();

    state$.next({...ready, communities: [member], activeCommunity: member,
      activeAccess: {...access, communityAdmin: true},
      managedDiscordServers: [{guildId: '123', name: 'Servidor', botOnline: true}]});
    expect(component.showCoddyInvite).toBeTrue();

    // Being a member/admin of the selected Community doesn't hide the invitation;
    // owning any other active Discord integration does.
    state$.next({...ready, communities: [member, owner], activeCommunity: member});
    expect(component.showCoddyInvite).toBeFalse();

    state$.next({...ready, communities: [{...owner, networks: [{...discord, active: false}]}]});
    expect(component.showCoddyInvite).toBeTrue();
    state$.next({...ready, communities: [{...owner, networks: [{...discord, type: 'TELEGRAM'}]}]});
    expect(component.showCoddyInvite).toBeTrue();
    state$.next({...ready, communities: [], activeCommunity: null, activeAccess: null});
    expect(component.showCoddyInvite).toBeTrue();
    state$.next({...ready, status: 'error', communities: []});
    expect(component.showCoddyInvite).toBeFalse();
  });

  it('does not query recruitment without authorized triage access', () => {
    component.ngOnInit();
    expect(reviews.pending).not.toHaveBeenCalled();
    expect(decisions.pending).not.toHaveBeenCalled();
    expect(component.pendingReviews.items).toEqual([]);
    expect(component.pendingDecisions.items).toEqual([]);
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

  it('counts all confirmed actions across empty and populated scanned pages', () => {
    reviews.pending.and.returnValues(of({items: [], nextBeforeId: 50}), of({items: [review], nextBeforeId: null}));
    decisions.pending.and.returnValue(of({items: [decision], nextBeforeId: null}));
    state$.next(reviewerState());
    component.ngOnInit();
    expect(reviews.pending.calls.allArgs()).toEqual([[10, undefined], [10, 50]]);
    expect(component.pendingReviews.items).toEqual([review]);
    expect(component.pendingDecisions.items).toEqual([decision]);
    expect(component.pendingCount).toBe(2);
    expect(component.pendingCountComplete).toBeTrue();
    expect(component.recruitmentGroups).toEqual([{processId: 2, stageId: 4, title: 'Seleção', stageName: 'Entrevista', counts: [{count: 1, label: 'voto pendente'}, {count: 1, label: 'prova a consolidar'}]}]);
    state$.next(reviewerState());
    expect(decisions.pending).toHaveBeenCalledTimes(1);
  });

  it('keeps independent confirmed queues when the other request is denied', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValue(throwError(() => ({status: 403})));
    decisions.pending.and.returnValue(of({items: [decision], nextBeforeId: null}));
    component.ngOnInit();
    expect(component.pendingReviews.items).toEqual([]);
    expect(component.pendingDecisions.items).toEqual([decision]);
    expect(component.pendingCount).toBe(1);
    expect(component.pendingCountComplete).toBeFalse();
  });

  it('has no pending preview if both queues are empty or unavailable', () => {
    state$.next(reviewerState());
    decisions.pending.and.returnValue(throwError(() => ({status: 404})));
    component.ngOnInit();
    expect(component.pendingReviews.items).toEqual([]);
    expect(component.pendingDecisions.items).toEqual([]);
  });

  it('cancels previous Community requests and clears preview when access is lost', () => {
    const late = new Subject<PendingReviewPage>();
    state$.next(reviewerState());
    reviews.pending.and.returnValues(late, of({items: [], nextBeforeId: null}));
    decisions.pending.and.returnValues(of({items: [decision], nextBeforeId: null}), of({items: [], nextBeforeId: null}));
    component.ngOnInit();
    expect(component.pendingDecisions.items).toEqual([decision]);
    const other = {...community, communityId: 20};
    state$.next({...reviewerState(), activeCommunity: other, status: 'loading'});
    expect(component.pendingDecisions.items).toEqual([]);
    state$.next({...reviewerState(), activeCommunity: other, activeAccess: {...reviewerState().activeAccess!, communityId: 20}});
    late.next({items: [review], nextBeforeId: null});
    expect(component.pendingReviews.items).toEqual([]);
    expect(reviews.pending.calls.allArgs()).toEqual([[10, undefined], [20, undefined]]);
    state$.next({...reviewerState(), activeCommunity: other, activeAccess: {...access, communityId: 20}});
    expect(component.pendingReviews.items).toEqual([]);
    expect(component.pendingDecisions.items).toEqual([]);
  });

  it('stops at a non-progressing pagination cursor', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValue(of({items: [], nextBeforeId: 50}));
    component.ngOnInit();
    expect(reviews.pending).toHaveBeenCalledTimes(2);
    expect(component.pendingReviews.items).toEqual([]);
    expect(component.pendingCountComplete).toBeFalse();
  });

  it('groups and deduplicates confirmed work by process and stage, even across pages', () => {
    state$.next(reviewerState());
    const assessment: PendingReview = {...review, applicationId: 20, action: 'ASSESS'};
    const secondAssessment: PendingReview = {...assessment, applicationId: 21};
    const secondStage: PendingReview = {...review, applicationId: 22, stageId: 5, stageName: 'Entrevista final'};
    reviews.pending.and.returnValues(
      of({items: [assessment, review], nextBeforeId: 50}),
      of({items: [assessment, secondAssessment, secondStage], nextBeforeId: null})
    );
    decisions.pending.and.returnValue(of({items: [decision], nextBeforeId: null}));
    component.ngOnInit();
    expect(component.pendingCount).toBe(5);
    expect(component.pendingCountComplete).toBeTrue();
    expect(component.recruitmentGroups).toEqual([
      {processId: 2, stageId: 4, title: 'Seleção', stageName: 'Entrevista', counts: [
        {count: 2, label: 'candidaturas a avaliar'}, {count: 1, label: 'voto pendente'}, {count: 1, label: 'prova a consolidar'}
      ]},
      {processId: 2, stageId: 5, title: 'Seleção', stageName: 'Entrevista final', counts: [{count: 1, label: 'voto pendente'}]}
    ]);
  });

  it('bounds scans and retains only a confirmed partial count when more pages exist', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValues(
      of({items: [review], nextBeforeId: 50}),
      of({items: [], nextBeforeId: 40}),
      of({items: [{...review, applicationId: 2}], nextBeforeId: 30})
    );
    component.ngOnInit();
    expect(reviews.pending.calls.allArgs()).toEqual([[10, undefined], [10, 50], [10, 40]]);
    expect(component.pendingCount).toBe(2);
    expect(component.pendingCountComplete).toBeFalse();
    expect(component.pendingCountLoading).toBeFalse();
  });

  it('removes previously confirmed queue items if a subsequent page is denied', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValues(
      of({items: [review], nextBeforeId: 50}),
      throwError(() => ({status: 403}))
    );
    component.ngOnInit();
    expect(component.pendingCount).toBe(0);
    expect(component.recruitmentGroups).toEqual([]);
    expect(component.pendingCountComplete).toBeFalse();
    expect(component.hasResponsibilities).toBeFalse();
  });

  it('starts expanded and toggles locally without changing counts or the next instance', () => {
    state$.next(reviewerState());
    reviews.pending.and.returnValue(of({items: [review], nextBeforeId: null}));
    component.ngOnInit();
    expect(component.responsibilitiesExpanded).toBeTrue();
    component.toggleResponsibilities();
    expect(component.responsibilitiesExpanded).toBeFalse();
    expect(component.pendingCount).toBe(1);
    const next = new InicioComponent(user, context, reviews, decisions);
    expect(next.responsibilitiesExpanded).toBeTrue();
    next.ngOnDestroy();
    component.toggleResponsibilities();
    expect(component.responsibilitiesExpanded).toBeTrue();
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
