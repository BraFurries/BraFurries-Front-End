import { Component, OnDestroy, OnInit } from '@angular/core';
import { Observable, Subject, Subscription, catchError, concat, concatMap, defer, of, takeUntil } from 'rxjs';
import { PendingDecision, RecruitmentPendingDecisionsService } from '../../../core/services/recruitment-pending-decisions.service';
import { PendingReview, RecruitmentPendingReviewsService } from '../../../core/services/recruitment-pending-reviews.service';
import { UserService } from '../../../core/services/user.service';
import { CommunityContextService, CommunityContextState, CommunityScopedFeature } from '../../../core/services/community-context.service';
import { DashboardResponse } from '../../../shared/models/api/dashboard/dashboardResponse';
import { CODDY_INVITE_URL } from '../../../core/constants/coddy-invite';

type DashboardEvent = DashboardResponse['events'][number];
type AgendaFilter = 'all' | 'event' | 'meet';
type QueueState = 'idle' | 'loading' | 'complete' | 'partial' | 'unavailable';
type PendingQueue<T> = { items: T[]; state: QueueState };
type RecruitmentAction = 'assessment' | 'vote' | 'decision' | 'objective';
type RecruitmentGroup = { processId: number; stageId: number; title: string; stageName: string; counts: { count: number; label: string }[] };
const MAX_PENDING_PAGES = 3;
const MAX_COMMUNITY_PREVIEW = 2;
const emptyQueue = <T>(state: QueueState = 'idle'): PendingQueue<T> => ({ items: [], state });

type HomeShortcut = { feature: CommunityScopedFeature; label: string; description: string; symbol: string; link: (string | number)[] };

@Component({
  selector: 'app-inicio',
  standalone: false,
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.scss'
})
export class InicioComponent implements OnInit, OnDestroy {
  readonly coddyInviteUrl = CODDY_INVITE_URL;
  dashboardData: DashboardResponse | null = null;
  communityState: CommunityContextState | null = null;
  communitiesExpanded = false;
  isLoading = true;
  dashboardError = '';
  userName = 'visitante';
  userProfileImageUrl: string | null = null;
  userInitial = 'V';
  showDiscordWarning = true;
  discordLinkLoading = false;
  discordLinkError = '';
  agendaFilter: AgendaFilter = 'all';
  readonly agendaFilters: { key: AgendaFilter; label: string }[] = [
    { key: 'all', label: 'Tudo' }, { key: 'event', label: 'Eventos' }, { key: 'meet', label: 'Meets' }
  ];
  agenda: DashboardEvent[] = [];
  selectedServerIndex = 0;
  communityShortcuts: HomeShortcut[] = [];
  responsibilitiesExpanded = true;
  pendingReviews = emptyQueue<PendingReview>();
  pendingDecisions = emptyQueue<PendingDecision>();
  recruitmentGroups: RecruitmentGroup[] = [];
  private pendingCommunityId: number | null = null;
  private pendingRequests = new Subscription();
  private dashboardRequest?: Subscription;
  private readonly destroy$ = new Subject<void>();

  private readonly features: Omit<HomeShortcut, 'link'>[] = [
    { feature: 'inscricoes', label: 'Inscrições', description: 'Participe de processos seletivos', symbol: 'clipboard' },
    { feature: 'triagem', label: 'Triagem', description: 'Acompanhe candidaturas', symbol: 'check' },
    { feature: 'recrutamento', label: 'Processos seletivos', description: 'Organize suas seleções', symbol: 'layers' },
    { feature: 'membros', label: 'Membros', description: 'Consulte os participantes', symbol: 'users' },
    { feature: 'times', label: 'Times', description: 'Conheça e organize equipes', symbol: 'users' },
    { feature: 'coddy', label: 'Coddy', description: 'Acesse as redes gerenciadas', symbol: 'bot' },
    { feature: 'atividade', label: 'Atividade', description: 'Consulte o histórico da comunidade', symbol: 'activity' }
  ];

  constructor(
    private readonly userService: UserService,
    private readonly context: CommunityContextService,
    private readonly reviews: RecruitmentPendingReviewsService,
    private readonly decisions: RecruitmentPendingDecisionsService
  ) {}

  ngOnInit(): void {
    this.updateSessionProfile();
    this.context.state$.pipe(takeUntil(this.destroy$)).subscribe(state => {
      this.communityState = state;
      const communityId = state.activeCommunity?.communityId;
      // Never reuse links or access from a previous Community while resolving a new one.
      this.communityShortcuts = state.status === 'ready' && communityId != null &&
        state.activeAccess?.communityId === communityId
        ? this.features.filter(item => this.context.canAccessFeature(item.feature, state))
          .map(item => ({ ...item, link: ['/painel/comunidades', communityId, item.feature] }))
        : [];
      this.loadRecruitmentPreview(this.communityShortcuts.some(item => item.feature === 'triagem')
        ? communityId ?? null : null);
    });
    this.context.sessionChanged$.pipe(takeUntil(this.destroy$)).subscribe(authenticated => {
      this.dashboardRequest?.unsubscribe();
      this.dashboardData = null;
      this.agenda = [];
      this.selectedServerIndex = 0;
      this.agendaFilter = 'all';
      this.dashboardError = '';
      this.discordLinkLoading = false;
      this.discordLinkError = '';
      this.responsibilitiesExpanded = true;
      this.isLoading = authenticated;
      this.updateSessionProfile();
      if (authenticated) this.loadDashboardData();
    });
    this.loadDashboardData();
  }

  private updateSessionProfile(): void {
    const user = this.userService.getUser();
    this.userName = user?.name || 'visitante';
    this.userProfileImageUrl = user?.profileImageUrl || null;
    this.userInitial = this.userName.charAt(0).toUpperCase();
    this.showDiscordWarning = true;
    try {
      if (typeof window !== 'undefined') {
        this.showDiscordWarning = window.localStorage.getItem('hideDiscordWarning') !== 'true';
      }
    } catch { /* Storage may be unavailable. */ }
  }

  ngOnDestroy(): void {
    this.dashboardRequest?.unsubscribe();
    this.pendingRequests.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadRecruitmentPreview(communityId: number | null): void {
    if (communityId === this.pendingCommunityId) return;
    this.pendingRequests.unsubscribe();
    this.pendingRequests = new Subscription();
    this.pendingCommunityId = communityId;
    this.pendingReviews = emptyQueue<PendingReview>(communityId === null ? 'idle' : 'loading');
    this.pendingDecisions = emptyQueue<PendingDecision>(communityId === null ? 'idle' : 'loading');
    this.recruitmentGroups = [];
    if (communityId === null) return;

    // Only the authorized queues determine the actor's pending work.
    this.pendingRequests.add(this.collectPending<PendingReview>(cursor => this.reviews.pending(communityId, cursor))
      .subscribe(queue => {
        this.pendingReviews = queue;
        this.updateRecruitmentGroups();
      }));
    this.pendingRequests.add(this.collectPending<PendingDecision>(cursor => this.decisions.pending(communityId, cursor))
      .subscribe(queue => {
        this.pendingDecisions = queue;
        this.updateRecruitmentGroups();
      }));
  }

  private collectPending<T extends { applicationId: number; stageId: number }>(
    load: (cursor?: number) => Observable<{ items: T[]; nextBeforeId: number | null }>
  ): Observable<PendingQueue<T>> {
    return defer(() => {
      const confirmed = new Map<string, T>();
      const snapshot = (state: QueueState): PendingQueue<T> => ({ items: [...confirmed.values()], state });
      const fetchPage = (cursor?: number, pageNumber = 1): Observable<PendingQueue<T>> =>
        load(cursor).pipe(
          concatMap(page => {
            for (const item of page.items) {
              confirmed.set(`${item.applicationId}:${item.stageId}`, item);
            }
            const next = page.nextBeforeId;
            if (next === null) return of(snapshot('complete'));
            // Scanned pages may contain no items. Bound the extra HTTP/audit work per visit.
            if (pageNumber >= MAX_PENDING_PAGES || !Number.isSafeInteger(next) || next <= 0 ||
                (cursor !== undefined && next >= cursor)) return of(snapshot('partial'));
            return concat(of(snapshot('loading')), fetchPage(next, pageNumber + 1));
          }),
          catchError((error: { status?: number }) => {
            if (error?.status === 401 || error?.status === 403 || error?.status === 404) {
              // Do not retain data from a queue which is now unavailable or unauthorized.
              confirmed.clear();
              return of(snapshot('unavailable'));
            }
            return of(snapshot('partial'));
          })
        );
      return fetchPage();
    });
  }

  private updateRecruitmentGroups(): void {
    const groups = new Map<string, { processId: number; stageId: number; title: string; stageName: string; counts: Record<RecruitmentAction, number> }>();
    const add = (item: { processId: number; processTitle: string; stageId: number; stageName: string }, action: RecruitmentAction) => {
      const key = `${item.processId}:${item.stageId}`;
      let group = groups.get(key);
      if (!group) {
        group = { processId: item.processId, stageId: item.stageId, title: item.processTitle, stageName: item.stageName,
          counts: { assessment: 0, vote: 0, decision: 0, objective: 0 } };
        groups.set(key, group);
      }
      group.counts[action]++;
    };
    this.pendingReviews.items.forEach(item => add(item, item.action === 'VOTE' ? 'vote' : 'assessment'));
    this.pendingDecisions.items.forEach(item => add(item, item.objective ? 'objective' : 'decision'));
    const labels: Record<RecruitmentAction, [string, string]> = {
      assessment: ['candidatura a avaliar', 'candidaturas a avaliar'],
      vote: ['voto pendente', 'votos pendentes'],
      decision: ['decisão pendente', 'decisões pendentes'],
      objective: ['prova a consolidar', 'provas a consolidar']
    };
    this.recruitmentGroups = [...groups.values()].map(group => ({
      processId: group.processId,
      stageId: group.stageId,
      title: group.title,
      stageName: group.stageName,
      counts: (Object.keys(labels) as RecruitmentAction[])
        .filter(action => group.counts[action] > 0)
        .map(action => ({ count: group.counts[action], label: labels[action][group.counts[action] === 1 ? 0 : 1] }))
    }));
  }

  loadDashboardData(): void {
    this.dashboardRequest?.unsubscribe();
    this.isLoading = true;
    this.dashboardError = '';
    this.dashboardData = null;
    this.agenda = [];
    this.selectedServerIndex = 0;
    this.dashboardRequest = this.userService.getDashboardData().pipe(takeUntil(this.destroy$)).subscribe({
      next: data => {
        this.dashboardData = data;
        this.agenda = this.buildAgenda(data);
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
        this.dashboardError = 'Não foi possível carregar sua agenda e seus indicadores.';
      }
    });
  }

  private buildAgenda(data: DashboardResponse): DashboardEvent[] {
    const now = Date.now();
    const unique = new Map<number, DashboardEvent>();
    for (const event of [...(data.events ?? []), ...(data.meets ?? [])]) {
      const start = Date.parse(event.startingDatetime);
      const end = event.endingDatetime ? Date.parse(event.endingDatetime) : start;
      if (Number.isFinite(start) && (start >= now || (Number.isFinite(end) && end >= now))) {
        unique.set(event.id, event);
      }
    }
    return [...unique.values()].sort((a, b) =>
      Date.parse(a.startingDatetime) - Date.parse(b.startingDatetime));
  }

  get filteredAgenda(): DashboardEvent[] {
    return this.agenda.filter(event => this.agendaFilter === 'all' ||
      (this.agendaFilter === 'event' ? event.isEvent : !event.isEvent));
  }

  get visibleCommunities() {
    return this.communityState?.status === 'ready' ? this.communityState.communities : [];
  }

  /** The active Community first, limited until the person asks for the rest. */
  get communityPreview() {
    const communities = this.visibleCommunities;
    const activeId = this.activeCommunity?.communityId;
    const activeIndex = communities.findIndex(community => community.communityId === activeId);
    const limit = this.communitiesExpanded ? communities.length : MAX_COMMUNITY_PREVIEW;
    if (activeIndex <= 0) return communities.slice(0, limit);
    // Prioritize the confirmed active Community, without mutating or widening the visible list.
    return [communities[activeIndex], ...communities
      .filter(community => community.communityId !== activeId).slice(0, limit - 1)];
  }

  get showCoddyInvite(): boolean {
    const state = this.communityState;
    // The API returns active Discord integrations and canonical Community ownership.
    // Check the complete user list, independently of the selected Community.
    return state?.status === 'ready' && !state.communities.some(community =>
      community.ownedByMe && community.networks.some(network =>
        network.type === 'DISCORD' && network.active === true));
  }

  get hiddenCommunityCount(): number {
    return Math.max(0, this.visibleCommunities.length - MAX_COMMUNITY_PREVIEW);
  }

  get activeCommunity() {
    const state = this.communityState;
    return state?.status === 'ready' && state.activeCommunity?.communityId === state.activeAccess?.communityId
      ? state.activeCommunity : null;
  }

  get showCommunityShortcuts(): boolean {
    return !!this.activeCommunity && this.communityShortcuts.length > 0;
  }

  get showNetworkMetrics(): boolean {
    return !this.isLoading && !this.dashboardError &&
      !!(this.dashboardData?.analytics?.length || this.dashboardData?.servers?.length);
  }

  get hasDedicatedSideColumn(): boolean {
    return this.showCommunityShortcuts && this.showNetworkMetrics;
  }

  get pendingCount(): number {
    return this.pendingReviews.items.length + this.pendingDecisions.items.length;
  }

  get pendingCountComplete(): boolean {
    return this.pendingReviews.state === 'complete' && this.pendingDecisions.state === 'complete';
  }

  get pendingCountLoading(): boolean {
    return this.pendingReviews.state === 'loading' || this.pendingDecisions.state === 'loading';
  }

  get responsibilityCommunity() {
    const community = this.activeCommunity;
    const hasPartialQueue = this.pendingReviews.state === 'partial' || this.pendingDecisions.state === 'partial';
    return community && community.communityId === this.pendingCommunityId && (this.pendingCount > 0 || hasPartialQueue)
      ? community : null;
  }

  toggleResponsibilities(): void {
    this.responsibilitiesExpanded = !this.responsibilitiesExpanded;
  }

  get hasResponsibilities(): boolean {
    return !!(this.responsibilityCommunity || this.dashboardData?.nextManagedEvent);
  }

  get selectedServer() {
    return this.dashboardData?.servers?.[this.selectedServerIndex] ?? null;
  }

  getDisplayValue(value: string | number | null | undefined): string | number {
    return value == null || value === '' ? '—' : value;
  }

  formatEventDate(start: string, end?: string): string {
    const date = new Date(start);
    if (!Number.isFinite(date.getTime())) return 'Data a confirmar';
    const format = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
    const finish = end ? new Date(end) : null;
    if (finish && Number.isFinite(finish.getTime()) && finish.toDateString() !== date.toDateString()) {
      return format.format(date) + ' – ' + format.format(finish);
    }
    return format.format(date);
  }

  connectDiscord(): void {
    if (this.discordLinkLoading) return;
    this.discordLinkLoading = true;
    this.discordLinkError = '';
    this.userService.beginDiscordLink().pipe(takeUntil(this.context.sessionChanged$), takeUntil(this.destroy$)).subscribe({
      next: ({ ticket }) => this.userService.openDiscordLinkOAuth(ticket),
      error: () => {
        this.discordLinkLoading = false;
        this.discordLinkError = 'Não foi possível iniciar a conexão com o Discord. Tente novamente.';
      }
    });
  }

  dismissDiscordWarning(): void {
    this.showDiscordWarning = false;
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem('hideDiscordWarning', 'true');
    } catch { /* Keep the dismissal for this visit. */ }
  }
}
