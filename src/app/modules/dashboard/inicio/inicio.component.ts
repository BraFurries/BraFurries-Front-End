import { Component, OnDestroy, OnInit } from '@angular/core';
import { EMPTY, Observable, Subject, Subscription, expand, filter, map, take, takeUntil } from 'rxjs';
import { PendingDecision, RecruitmentPendingDecisionsService } from '../../../core/services/recruitment-pending-decisions.service';
import { PendingReview, RecruitmentPendingReviewsService } from '../../../core/services/recruitment-pending-reviews.service';
import { UserService } from '../../../core/services/user.service';
import { CommunityContextService, CommunityContextState, CommunityScopedFeature } from '../../../core/services/community-context.service';
import { DashboardResponse } from '../../../shared/models/api/dashboard/dashboardResponse';

type DashboardEvent = DashboardResponse['events'][number];
type AgendaFilter = 'all' | 'event' | 'meet';
type HomeShortcut = { feature: CommunityScopedFeature; label: string; description: string; symbol: string; link: (string | number)[] };

@Component({
  selector: 'app-inicio',
  standalone: false,
  templateUrl: './inicio.component.html',
  styleUrl: './inicio.component.scss'
})
export class InicioComponent implements OnInit, OnDestroy {
  dashboardData: DashboardResponse | null = null;
  communityState: CommunityContextState | null = null;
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
  pendingReview: PendingReview | null = null;
  pendingDecision: PendingDecision | null = null;
  private pendingCommunityId: number | null = null;
  private pendingRequests = new Subscription();
  private readonly destroy$ = new Subject<void>();

  private readonly features: Omit<HomeShortcut, 'link'>[] = [
    { feature: 'inscricoes', label: 'Inscrições', description: 'Participe de processos seletivos', symbol: 'clipboard' },
    { feature: 'triagem', label: 'Triagem', description: 'Acompanhe candidaturas', symbol: 'check' },
    { feature: 'recrutamento', label: 'Processos seletivos', description: 'Organize suas seleções', symbol: 'layers' },
    { feature: 'membros', label: 'Membros', description: 'Consulte os participantes', symbol: 'users' },
    { feature: 'times', label: 'Times', description: 'Conheça e organize equipes', symbol: 'users' },
    { feature: 'coddy', label: 'Coddy', description: 'Acesse as redes gerenciadas', symbol: 'bot' },
    { feature: 'atividade', label: 'Atividade', description: 'Consulte o histórico da comunidade', symbol: 'activity' },
    { feature: 'acessos', label: 'Acessos', description: 'Gerencie permissões', symbol: 'shield' }
  ];

  constructor(
    private readonly userService: UserService,
    private readonly context: CommunityContextService,
    private readonly reviews: RecruitmentPendingReviewsService,
    private readonly decisions: RecruitmentPendingDecisionsService
  ) {}

  ngOnInit(): void {
    const user = this.userService.getUser();
    if (user) {
      this.userName = user.name || 'visitante';
      this.userProfileImageUrl = user.profileImageUrl || null;
      this.userInitial = this.userName.charAt(0).toUpperCase();
    }
    try {
      if (typeof window !== 'undefined') {
        this.showDiscordWarning = window.localStorage.getItem('hideDiscordWarning') !== 'true';
      }
    } catch { /* Storage may be unavailable. */ }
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
    this.loadDashboardData();
  }

  ngOnDestroy(): void {
    this.pendingRequests.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadRecruitmentPreview(communityId: number | null): void {
    if (communityId === this.pendingCommunityId) return;
    this.pendingRequests.unsubscribe();
    this.pendingRequests = new Subscription();
    this.pendingCommunityId = communityId;
    this.pendingReview = null;
    this.pendingDecision = null;
    if (communityId === null) return;

    // Each queue is authoritative and independent. Only show a confirmed pending item;
    // unavailable or unauthorized queues must not fabricate a count or an empty-state claim.
    this.pendingRequests.add(this.firstPending<PendingReview>(cursor => this.reviews.pending(communityId, cursor))
      .subscribe({ next: item => this.pendingReview = item, error: () => this.pendingReview = null }));
    this.pendingRequests.add(this.firstPending<PendingDecision>(cursor => this.decisions.pending(communityId, cursor))
      .subscribe({ next: item => this.pendingDecision = item, error: () => this.pendingDecision = null }));
  }

  private firstPending<T>(load: (cursor?: number) => Observable<{items: T[]; nextBeforeId: number | null}>): Observable<T> {
    // The API may return an empty scanned page with a continuation cursor.
    // Stop at the first actual item instead of downloading or counting the entire queue.
    let previousCursor = Number.POSITIVE_INFINITY;
    return load().pipe(
      expand(page => {
        const cursor = page.nextBeforeId;
        if (page.items.length || cursor === null || !Number.isFinite(cursor) || cursor <= 0 || cursor >= previousCursor) return EMPTY;
        previousCursor = cursor;
        return load(cursor);
      }),
      filter(page => page.items.length > 0),
      map(page => page.items[0]),
      take(1)
    );
  }

  loadDashboardData(): void {
    this.isLoading = true;
    this.dashboardError = '';
    this.dashboardData = null;
    this.agenda = [];
    this.selectedServerIndex = 0;
    this.userService.getDashboardData().pipe(takeUntil(this.destroy$)).subscribe({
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

  get activeCommunity() {
    const state = this.communityState;
    return state?.status === 'ready' && state.activeCommunity?.communityId === state.activeAccess?.communityId
      ? state.activeCommunity : null;
  }

  get responsibilityCommunity() {
    const community = this.activeCommunity;
    return community && community.communityId === this.pendingCommunityId && (this.pendingReview || this.pendingDecision)
      ? community : null;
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
    this.userService.beginDiscordLink().pipe(takeUntil(this.destroy$)).subscribe({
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
