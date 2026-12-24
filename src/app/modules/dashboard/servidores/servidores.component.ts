import { Component, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { concatMap, firstValueFrom, forkJoin, Observable, of, Subscription, interval, startWith, switchMap, takeWhile } from 'rxjs';
import { ChannelPermissionCopyPreview, ChannelPermissionCopyResult, AutoJoinRolesState, BumpConfigResponse, BumpMonthlyRankingConfig, BumpWarningRequest, CollaborativeModerationConfig, GuildChannel, GuildOperationRequest, GuildOperationResult, GuildResources, GuildRole, BulkRolePreview, RoleMigrationPreview, RoleToolOperation, RoleRecoveryCandidate, LogConfiguration, LogsState, ManagedServer, ManagedServersService, ModerationAccessState, PermissionChange, PortariaBypass, PortariaBypassCreateRequest, PortariaConfig, PortariaFlow, PortariaPublicationRequest, PortariaRoleIds, PortariaState, PreviewSubjectRef, ServerChannelsConfig, StaffRoles, StructurePreview } from '../../../core/services/managed-servers.service';
import { CommunityContextService, CommunityContextState } from '../../../core/services/community-context.service';
import { CODDY_SERVER_LAYOUT, CODDY_SERVER_ROUTES } from './coddy-server-routes';
import { PartnerDiscordService } from '../../../core/services/partner-discord.service';
import { PartnerDiscordPanelComponent } from './partner-discord-panel.component';
import { PortariaClarificationSettingsComponent } from './portaria-clarification-settings.component';
import { CODDY_INVITE_URL } from '../../../core/constants/coddy-invite';

type ServerSection = 'partners' | 'overview' | 'vip' | 'channels' | 'ai' | 'bump' | 'portaria' | 'moderation-access' | 'backups' | 'themes' | 'cargos' | 'tools' | 'logs' | 'leveling' | 'economy' | 'raffles' | 'forms' | 'tickets' | 'webhooks' | 'automations' | 'incidents';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';
type BumpCard = 'processing' | 'warning' | 'individual' | 'monthly';
interface ServerSectionLink { id: ServerSection; label: string; icon: string; status?: 'coming-soon'; group?: string; }
interface ServerSectionGroup { label: string | null; sections: ServerSectionLink[]; }
type RolePane = 'entrada' | 'temporarios' | 'paineis' | 'clonar' | 'massa';
type ModerationPane = 'staff' | 'antispam';
type ToolTab = 'private-area' | 'channel-permissions' | 'bulk-roles' | 'role-migrate' | 'recovery';
interface ToolTabLink { id: ToolTab; label: string; icon: string; }
interface LogDraft { enabled: boolean; targetId: string | null; saving: boolean; testing: boolean; error: string; }
interface PortariaWizardDraft { newFlowName: string; newFlowTargetChannelId: string; isolateVisitors: boolean; visitorRoleName: string; portariaCategoryName: string; portariaStaffRoleIds: string[]; portariaCreationMode: 'template' | 'manual'; createApproved: boolean; createRejected: boolean; manualVisitorRoleId: string; manualWelcomeChannelId: string; manualTargetChannelId: string; manualApprovedChannelId?: string; manualRejectedChannelId?: string; }
interface PrivateAreaDraft { privateCategoryName: string; privateChannelNames: string; privateAllowedRoleIds: string[]; }
interface PortariaBypassDraft { type: 'invite' | 'account'; value: string; accessMode: 'provisorio' | 'completo'; requiresForm: boolean; active: boolean; expiresAt: string; }
type PendingNavigation = { kind: 'route'; guildId: string; section: ServerSection } | { kind: 'flow'; flowId: number } | { kind: 'tool'; tab: ToolTab };
const LOG_DISPLAY_ORDER = ['profile', 'role', 'message_edit', 'message_delete', 'call', 'mute', 'warn', 'ban'];
const BUMP_CARDS: BumpCard[] = ['processing', 'warning', 'individual', 'monthly'];
type PortariaPane = 'geral' | 'entrada' | 'formulario' | 'bypasses' | 'analise';
const PORTARIA_ENTRY_FIELDS = [
  'aprovacaoAcessoProvisorioAtivo', 'aprovacaoAcessoProvisorioDuracaoDias',
  'idadeMinimaContaFichaAtiva', 'idadeMinimaContaFichaDias',
  'idadeMinimaContaAcessoProvisorioAtiva', 'idadeMinimaContaAcessoProvisorioDias',
  'idadeMinimaEntradaServidorAtiva', 'idadeMinimaEntradaServidorAnos',
  'cooldownReprovacaoAtivo', 'cooldownReprovacaoHoras'
] as const;

@Component({ selector: 'app-servidores', standalone: false, templateUrl: './servidores.component.html', styleUrl: './servidores.component.scss' })
export class ServidoresComponent implements OnInit, OnDestroy {
  @ViewChild(PartnerDiscordPanelComponent) partnerPanel?: PartnerDiscordPanelComponent;
  @ViewChild(PortariaClarificationSettingsComponent) clarificationPanel?: PortariaClarificationSettingsComponent;

  unifiedSaving = false;
  unifiedSaveError = '';
  unifiedSaveMessage = '';
  servers: ManagedServer[] = [];
  readonly sections: ServerSectionLink[] = [
    { id: 'overview', label: 'Visão geral', icon: '✨' },

    // Operação e proteção da comunidade.
    { id: 'moderation-access', label: 'Moderação e Proteção', icon: '🛡️', group: 'Proteção' },
    { id: 'portaria', label: 'Portaria', icon: '🚪', group: 'Proteção' },
    { id: 'logs', label: 'Logs', icon: '📜', group: 'Proteção' },
    { id: 'backups', label: 'Backups', icon: '💾', group: 'Proteção' },

    // Membros, reconhecimento e atividade.
    { id: 'cargos', label: 'Cargos', icon: '🏷️', group: 'Membros e engajamento' },
    { id: 'leveling', label: 'XP & Leveling', icon: '🏆', group: 'Membros e engajamento' },
    { id: 'vip', label: 'VIP', icon: '💎', group: 'Membros e engajamento' },
    { id: 'economy', label: 'Economia', icon: '💰', group: 'Membros e engajamento' },
    { id: 'raffles', label: 'Sorteios', icon: '🎉', group: 'Membros e engajamento' },
    { id: 'forms', label: 'Formulários', icon: '📝', group: 'Membros e engajamento' },
    { id: 'bump', label: 'Bump', icon: '🚀', group: 'Membros e engajamento' },
    { id: 'ai', label: 'IA', icon: '🤖', group: 'Membros e engajamento' },
    { id: 'partners', label: 'Parceiros', icon: '🤝', group: 'Membros e engajamento' },

    // Ferramentas pontuais e personalização.
    { id: 'tools', label: 'Ferramentas', icon: '🧰', group: 'Ferramentas e personalização' },
    { id: 'webhooks', label: 'Webhooks', icon: '📣', group: 'Ferramentas e personalização' },
    { id: 'automations', label: 'Automações', icon: '🧵', group: 'Ferramentas e personalização' },
    { id: 'themes', label: 'Temas', icon: '🎨', group: 'Ferramentas e personalização' },
    { id: 'channels', label: 'Canais', icon: '#️⃣', group: 'Ferramentas e personalização' },

    // Recursos planejados permanecem ao final.
    { id: 'tickets', label: 'Tickets', icon: '🎫', status: 'coming-soon', group: 'Em breve' },

    // Diagnóstico fica por último: consulta eventual, não configuração.
    { id: 'incidents', label: 'Erros do Coddy', icon: '🚨', group: 'Diagnóstico' }
  ];
  readonly toolTabs: ToolTabLink[] = [
    { id: 'private-area', label: 'Área privada', icon: '🔐' },
    { id: 'channel-permissions', label: 'Permissões de canais', icon: '🔑' },
    { id: 'recovery', label: 'Recuperar estado', icon: '🛟' }
  ];
  readonly roleToolTabs: ToolTabLink[] = [
    { id: 'bulk-roles', label: 'Adicionar a todos', icon: '👥' },
    { id: 'role-migrate', label: 'Migrar membros', icon: '🔄' }
  ];
  readonly rolePanes: ReadonlyArray<{ id: RolePane; label: string }> = [
    { id: 'entrada', label: 'Entrada' },
    { id: 'temporarios', label: 'Temporários' },
    { id: 'paineis', label: 'Painéis' },
    { id: 'clonar', label: 'Clonar' },
    { id: 'massa', label: 'Em massa' }
  ];
  rolePane: RolePane = 'entrada';
  readonly moderationPanes: ReadonlyArray<{ id: ModerationPane; label: string }> = [
    { id: 'staff', label: 'Staff e reações' },
    { id: 'antispam', label: 'Anti-spam' }
  ];
  moderationPane: ModerationPane = 'staff';
  antiSpamDirty = false;
  private requestedRolePane?: RolePane;
  activeToolTab: ToolTab = 'private-area';
  selectedServerId = '';
  activeSection: ServerSection = 'overview';
  isLoading = true;
  loadError = false;
  invalidGuild = false;
  private readonly failedServerIcons = new Set<string>();
  configurationLoading = false;
  configurationError = '';
  resources?: GuildResources;
  staff?: StaffRoles;
  moderationAccess?: ModerationAccessState;
  collaborativeDraft?: CollaborativeModerationConfig;
  private collaborativeBaseline?: string;
  portariaBypasses: PortariaBypass[] = [];
  bypassPortariaEnabled = true;
  bypassesLoading = false;
  bypassesError = '';
  private bypassRequestGeneration = 0;
  bypassDraft: PortariaBypassDraft = this.emptyBypassDraft();
  private bypassDraftBaseline = JSON.stringify(this.emptyBypassDraft());
  portaria?: PortariaState;
  autoJoinRoles?: AutoJoinRolesState;
  serverChannels?: ServerChannelsConfig;
  logs?: LogsState;
  logDrafts: Record<string, LogDraft> = {};
  logsError = '';
  xpDirty = false;
  xpSaving = false;
  levelsDirty = false;
  levelsSaving = false;
  readonly levelPanes: ReadonlyArray<{ id: string; label: string }> = [
    { id: 'ganho', label: 'Ganho de XP' },
    { id: 'curva', label: 'Curva de níveis' },
    { id: 'aviso', label: 'Aviso de nível' },
    { id: 'cargos', label: 'Cargos' },
    { id: 'recompensas', label: 'Recompensas' }
  ];
  levelPane = 'ganho';
  xpDirtyPanes: string[] = [];
  levelsDirtyPanes: string[] = [];
  aiDirty = false;
  aiSaving = false;
  vipDirty = false;
  vipSaving = false;
  webhooksDirty = false;
  webhooksSaving = false;
  economyDirty = false;
  automationsDirty = false;
  automationsSaving = false;
  economySaving = false;
  rafflesDirty = false;
  rafflesSaving = false;
  formsDirty = false;
  formsSaving = false;
  backupDirty = false;
  backupSaving = false;
  themeDirty = false;
  partnerDiscordDirty = false;
  partnerDiscordSaving = false;
  themeSaving = false;
  private logsRequestGeneration = 0;
  autoJoinRoleId = '';
  staffRoleDraft: string[] = [];
  portariaRoleDraft: PortariaRoleIds = { visitanteRoleId: null, acessoProvisorioRoleId: null, maior18RoleId: null, menor18RoleId: null };
  birthdayChannelId: string | null = null;
  bumpPersisted?: BumpConfigResponse;
  bumpDraft?: BumpConfigResponse;
  bumpSaveState: Record<BumpCard, SaveState> = { processing: 'idle', warning: 'idle', individual: 'idle', monthly: 'idle' };
  bumpSaveError: Partial<Record<BumpCard, string>> = {};
  visitorAutoJoinCleanupRoleId?: string;
  saveState: SaveState = 'idle';
  saveError = '';
  newFlowName = 'Portaria';
  newFlowTargetChannelId = '';
  isolateVisitors = false;
  visitorRoleName = 'Visitante';
  portariaCategoryName = 'Portaria';
  channelCopySourceId = '';
  channelCopyTargetId = '';
  channelCopyPreview: ChannelPermissionCopyPreview | null = null;
  channelCopyResult: ChannelPermissionCopyResult | null = null;
  channelCopyBusy = false;
  channelCopyApplying = false;
  channelCopyConfirmed = false;
  channelCopyError = '';

  bulkRoleId = '';
  bulkRolePreview: BulkRolePreview | null = null;
  migrationSourceRoleId = '';
  migrationTargetRoleId = '';
  migrationPreview: RoleMigrationPreview | null = null;
  migrationConfirmed = false;
  bulkRoleConfirmed = false;
  recoveryChannelId = '';
  recoverySourceBot = 'Dyno';
  recoveryScan: RoleToolOperation | null = null;
  recoveryRoleKey = '';
  recoveryTargetRoleId = '';
  recoveryConfirmed = false;
  roleToolBusy = false;
  roleToolError = '';
  roleToolOperation: RoleToolOperation | null = null;
  roleToolHistory: RoleToolOperation[] = [];
  private roleToolPolling?: Subscription;
  private roleToolRequestKey = '';
  private roleToolRequestSignature = '';
  private channelCopyRequestGeneration = 0;

  privateCategoryName = 'Staff';
  privateChannelNames = 'staff, avisos-staff, logs';
  privateAllowedRoleIds: string[] = [];
  portariaStaffRoleIds: string[] = [];
  portariaCreationMode: 'template' | 'manual' = 'template';
  createApproved = true;
  createRejected = true;
  manualVisitorRoleId = '';
  manualWelcomeChannelId = '';
  manualTargetChannelId = '';
  manualApprovedChannelId?: string;
  manualRejectedChannelId?: string;
  publicationChannelId = '';
  publicationCustomizeMessage = false;
  publicationMessage = '';
  publicationCustomizeButton = false;
  publicationButtonText = 'Abrir formulário';
  mutationInFlight = false;
  pendingConfirmation?: { title: string; summary: string; request: GuildOperationRequest; deleteFlowId?: number };
  operationResult?: GuildOperationResult;
  operationModal?: { state: 'success' | 'error' | 'cancelled'; title: string; message: string; details: string[] };
  private lastSave?: () => void;
  private portariaBaseline?: PortariaState;
  private portariaWizardBaseline?: PortariaWizardDraft;
  private privateAreaBaseline?: PrivateAreaDraft;
  private channelsBaseline?: string;
  private publicationDraftBaseline?: string;
  pendingNavigation?: PendingNavigation;

  private routeSubscription?: Subscription;
  private contextSubscription?: Subscription;
  private activeCommunityId: number | null = null;
  private officialPartnerGuildId: string | null = null;
  private readonly serverRoutes = inject(CODDY_SERVER_ROUTES);
  readonly coddyInviteUrl = CODDY_INVITE_URL;
  readonly sidebarLayout = inject(CODDY_SERVER_LAYOUT) === 'sidebar';

  constructor(
    private readonly managedServersService: ManagedServersService,
    private readonly communityContext: CommunityContextService,
    private readonly partnerDiscord: PartnerDiscordService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    // Partner management is exclusive to the official BraFurries Discord.
    // Resolve through the API instead of hardcoding a Community or guild ID.
    this.partnerDiscord.getSettings().subscribe({
      next: settings => { this.officialPartnerGuildId = settings.guildId; },
      error: () => { this.officialPartnerGuildId = null; }
    });
    this.routeSubscription = this.route.paramMap.subscribe(() => this.resolveRoute());
    this.contextSubscription = this.communityContext.state$.subscribe(state => this.applyCommunityContext(state));
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
    this.contextSubscription?.unsubscribe();
    this.roleToolPolling?.unsubscribe();
  }
  get selectedServer(): ManagedServer | undefined { return this.servers.find(server => server.guildId === this.selectedServerId); }
  get activeSectionDetails(): ServerSectionLink | undefined { return this.sections.find(section => section.id === this.activeSection); }
  get visibleSections(): ServerSectionLink[] {
    return this.sections.filter(section =>
      section.id !== 'partners' || (this.officialPartnerGuildId !== null
        && this.selectedServerId === this.officialPartnerGuildId)
    );
  }
  /** Sections grouped for the sidebar, in the same order as the tabs. */
  get sectionGroups(): ServerSectionGroup[] {
    const groups: ServerSectionGroup[] = [];
    for (const section of this.visibleSections) {
      const label = section.group ?? null;
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.sections.push(section);
      else groups.push({ label, sections: [section] });
    }
    return groups;
  }
  get activeSectionLink(): ServerSectionLink | undefined {
    return this.sections.find(section => section.id === this.activeSection);
  }
  /** Leaves this server for the list of every server the person manages. */
  openServerList(): void {
    const communityId = this.communityContext.snapshot.activeCommunity?.communityId ?? null;
    this.router.navigate(this.serverRoutes.serverList(communityId));
  }
  get selectedFlow(): PortariaFlow | undefined { return this.portaria?.selectedFlow; }
  get orderedLogs(): LogConfiguration[] {
    const order = new Map(LOG_DISPLAY_ORDER.map((type, index) => [type, index]));
    return [...(this.logs?.logs ?? [])].sort((first, second) => (order.get(first.type) ?? LOG_DISPLAY_ORDER.length) - (order.get(second.type) ?? LOG_DISPLAY_ORDER.length));
  }

  loadManagedServers(): void {
    const communityId = this.communityContext.snapshot.activeCommunity?.communityId;
    if (communityId == null) return;

    this.isLoading = true;
    this.loadError = false;
    this.communityContext.resolveCommunity(communityId, true).subscribe(result => {
      if (result.kind === 'error' || !result.state.managedServersAvailable) {
        this.servers = [];
        this.selectedServerId = '';
        this.loadError = true;
        this.isLoading = false;
        return;
      }
      this.applyCommunityContext(result.state);
    });
  }

  private applyCommunityContext(state: CommunityContextState): void {
    if (state.status === 'loading') {
      this.isLoading = true;
      return;
    }

    const communityId = state.activeCommunity?.communityId ?? null;
    if (state.status !== 'ready' || communityId === null) return;

    const serverIds = state.managedDiscordServers.map(server => server.guildId).join(',');
    const currentIds = this.servers.map(server => server.guildId).join(',');
    const changedCommunity = this.activeCommunityId !== communityId;
    const changedServers = serverIds !== currentIds;

    this.activeCommunityId = communityId;
    this.servers = state.managedDiscordServers;
    this.loadError = !state.managedServersAvailable;
    this.isLoading = false;

    if (changedCommunity || changedServers) {
      if (changedCommunity) {
        this.selectedServerId = '';
        this.invalidGuild = false;
        this.clearConfiguration();
      }
      this.resolveRoute();
    }
  }
  loadConfiguration(flowId?: number): void {
    if (!this.selectedServerId) return;
    const guildId = this.selectedServerId;
    this.configurationLoading = true; this.configurationError = ''; this.channelsBaseline = undefined; this.resetPublicationDraft(); this.saveState = 'idle';
    forkJoin({ resources: this.managedServersService.getResources(guildId), moderationAccess: this.managedServersService.getModerationAccess(guildId), portaria: this.managedServersService.getPortaria(guildId, flowId), autoJoinRoles: this.managedServersService.getAutoJoinRoles(guildId), serverChannels: this.managedServersService.getServerChannels(guildId), bump: this.managedServersService.getBump(guildId) }).subscribe({
      next: value => { if (guildId !== this.selectedServerId) return; this.resources = value.resources; this.applyModerationAccess(value.moderationAccess); this.applyPersistedPortariaState(value.portaria); this.autoJoinRoles = value.autoJoinRoles; this.applyServerChannels(value.serverChannels); this.applyBump(value.bump); this.staffRoleDraft = [...value.moderationAccess.staffRoles.roleIds]; this.portariaRoleDraft = this.portariaRoleIds(value.portaria.config); this.privateAllowedRoleIds = [...value.moderationAccess.staffRoles.roleIds]; this.portariaStaffRoleIds = [...value.moderationAccess.staffRoles.roleIds]; this.newFlowTargetChannelId = this.textChannels[0]?.id ?? ''; this.manualVisitorRoleId = this.orderedRoles[0]?.id ?? ''; this.manualWelcomeChannelId = this.textChannels[0]?.id ?? ''; this.manualTargetChannelId = this.textChannels[0]?.id ?? ''; this.resetPublicationDraft(); this.captureDraftBaselines(); this.configurationLoading = false; },
      error: error => { if (guildId !== this.selectedServerId) return; this.channelsBaseline = undefined; this.configurationError = error?.error?.message || 'Não foi possível carregar a configuração deste servidor.'; this.configurationLoading = false; }
    });
  }
  selectServer(event: Event): void {
    const select = event.target as HTMLSelectElement;
    this.requestNavigation(select.value, this.activeSection);
    if (this.pendingNavigation) select.value = this.selectedServerId;
  }
  selectSection(section: ServerSection): void { this.requestNavigation(this.selectedServerId, section); }
  selectToolTab(tab: ToolTab): void {
    const available = this.activeSection === 'tools' ? this.toolTabs : this.activeSection === 'cargos' ? this.roleToolTabs : [];
    if (!available.some(item => item.id === tab)
      || this.unifiedBusy || this.channelCopyApplying
      || this.xpSaving || this.levelsSaving || this.aiSaving || this.vipSaving || this.economySaving || this.automationsSaving || this.rafflesSaving || this.formsSaving || this.webhooksSaving || this.backupSaving
      || this.themeSaving) return;
    if (tab === this.activeToolTab) return;
    if (this.hasUnsavedChanges()) {
      this.pendingNavigation = { kind: 'tool', tab };
      return;
    }
    this.openToolTab(tab);
  }
  private openToolTab(tab: ToolTab): void {
    this.activeToolTab = tab;
    if (tab === 'recovery' || this.roleToolTabs.some(tool => tool.id === tab)) this.loadRoleToolHistory();
  }
  selectRolePane(pane: RolePane): void {
    if (pane === this.rolePane) return;
    this.rolePane = pane;
    if (pane === 'massa') this.loadRoleToolHistory();
  }
  private belongsToOpenRoleTool(operation: RoleToolOperation): boolean {
    const recovery = operation.type === 'RECOVERY_SCAN' || operation.type === 'RECOVERY_APPLY';
    return recovery === (this.activeToolTab === 'recovery');
  }
  /** An operation still running is always shown, because it blocks the other role tools. */
  get visibleRoleToolOperation(): RoleToolOperation | null {
    const operation = this.roleToolOperation;
    return operation && (this.roleToolActive || this.belongsToOpenRoleTool(operation)) ? operation : null;
  }
  get visibleRoleToolHistory(): RoleToolOperation[] {
    return this.roleToolHistory.filter(operation => this.belongsToOpenRoleTool(operation));
  }

  get channelCopyOptions(): { id: string; label: string }[] {
    const options = new Map<string, { id: string; label: string }>();
    for (const category of this.resources?.categories ?? []) {
      options.set(category.id, { id: category.id, label: '📁 ' + category.name });
    }
    for (const channel of this.resources?.channels ?? []) {
      if (!['text', 'news', 'voice', 'stage_voice', 'forum', 'category'].includes(channel.type)) continue;
      const prefix = channel.type === 'voice' || channel.type === 'stage_voice' ? '🔊 ' : '# ';
      options.set(channel.id, { id: channel.id, label: prefix + channel.name });
    }
    return [...options.values()];
  }

  get roleToolAssignableRoles(): GuildRole[] {
    return this.orderedRoles.filter(role => role.editableByBot && !role.managed);
  }
  get recoveryLogChannels(): GuildChannel[] {
    return (this.resources?.channels ?? []).filter(channel =>
      channel.type === 'text' || channel.type === 'news');
  }
  get selectedRecoveryRole(): RoleRecoveryCandidate | undefined {
    return this.recoveryScan?.roles.find(entry => entry.key === this.recoveryRoleKey);
  }
  get roleToolActive(): boolean {
    return this.roleToolOperation?.status === 'PENDING' || this.roleToolOperation?.status === 'RUNNING';
  }
  roleToolStatusLabel(status: RoleToolOperation['status']): string {
    return ({
      PENDING: 'Aguardando início', RUNNING: 'Em execução', READY: 'Análise pronta',
      SUCCEEDED: 'Concluído', PARTIAL: 'Concluído parcialmente',
      FAILED: 'Falha', CANCELLED: 'Cancelado'
    })[status];
  }
  roleToolErrorMessage(error: unknown): string {
    const result = error as { error?: { detail?: string; message?: string }; message?: string };
    return result?.error?.detail || result?.error?.message ||
      'Não foi possível realizar a operação. Confira suas permissões e tente novamente.';
  }
  private requestKeyFor(signature: string): string {
    if (signature !== this.roleToolRequestSignature) {
      this.roleToolRequestSignature = signature;
      this.roleToolRequestKey = crypto.randomUUID();
    }
    return this.roleToolRequestKey;
  }
  private clearRequestKey(): void {
    this.roleToolRequestSignature = '';
    this.roleToolRequestKey = '';
  }
  invalidateBulkPreview(): void {
    this.bulkRolePreview = null;
    this.bulkRoleConfirmed = false;
    this.roleToolError = '';
  }
  previewBulkRole(): void {
    if (!this.selectedServerId || !this.bulkRoleId || this.roleToolBusy || this.roleToolActive) return;
    const guildId = this.selectedServerId;
    const roleId = this.bulkRoleId;
    this.invalidateBulkPreview();
    this.roleToolBusy = true;
    this.managedServersService.previewBulkRole(guildId, roleId).subscribe({
      next: result => {
        if (guildId !== this.selectedServerId || roleId !== this.bulkRoleId) return;
        this.bulkRolePreview = result;
        this.roleToolBusy = false;
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolError = this.roleToolErrorMessage(error);
        this.roleToolBusy = false;
      }
    });
  }
  startBulkRole(): void {
    const preview = this.bulkRolePreview;
    if (!preview || !this.bulkRoleConfirmed || !this.selectedServerId
      || this.roleToolBusy || this.roleToolActive || preview.roleId !== this.bulkRoleId) return;
    const guildId = this.selectedServerId;
    this.roleToolError = '';
    this.roleToolBusy = true;
    const key = this.requestKeyFor(`bulk:${guildId}:${preview.roleId}:${preview.fingerprint}`);
    this.managedServersService.startBulkRole(guildId, preview.roleId, preview.fingerprint, key).subscribe({
      next: operation => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.bulkRolePreview = null;
        this.bulkRoleConfirmed = false;
        this.clearRequestKey();
        this.watchRoleTool(operation);
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolError = this.roleToolErrorMessage(error);
      }
    });
  }
  invalidateMigrationPreview(): void {
    this.migrationPreview = null;
    this.migrationConfirmed = false;
    this.roleToolError = '';
    this.clearRequestKey();
  }
  previewRoleMigration(): void {
    const guildId = this.selectedServerId;
    const source = this.migrationSourceRoleId;
    const target = this.migrationTargetRoleId;
    if (!guildId || !source || !target || source === target
      || this.roleToolBusy || this.roleToolActive) return;
    this.invalidateMigrationPreview();
    this.roleToolBusy = true;
    this.managedServersService.previewRoleMigration(guildId, source, target).subscribe({
      next: preview => {
        if (guildId !== this.selectedServerId
          || source !== this.migrationSourceRoleId || target !== this.migrationTargetRoleId) return;
        this.migrationPreview = preview;
        this.roleToolBusy = false;
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolError = this.roleToolErrorMessage(error);
      }
    });
  }
  startRoleMigration(): void {
    const preview = this.migrationPreview;
    const guildId = this.selectedServerId;
    if (!preview || !guildId || !this.migrationConfirmed || preview.sourceMembers === 0
      || this.roleToolBusy || this.roleToolActive
      || preview.sourceRoleId !== this.migrationSourceRoleId
      || preview.targetRoleId !== this.migrationTargetRoleId) return;
    this.roleToolBusy = true;
    this.roleToolError = '';
    const key = this.requestKeyFor(
      `migrate:${guildId}:${preview.sourceRoleId}:${preview.targetRoleId}:${preview.fingerprint}`);
    this.managedServersService.startRoleMigration(
      guildId, preview.sourceRoleId, preview.targetRoleId, preview.fingerprint, key
    ).subscribe({
      next: operation => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.invalidateMigrationPreview();
        this.watchRoleTool(operation);
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolError = this.roleToolErrorMessage(error);
        if (error?.status === 409) {
          this.migrationPreview = null;
          this.migrationConfirmed = false;
          this.clearRequestKey();
          this.roleToolError = 'Os membros ou cargos mudaram desde a prévia. Gere uma nova prévia.';
        }
      }
    });
  }
  onRecoveryRoleChange(): void {
    const entry = this.selectedRecoveryRole;
    this.recoveryTargetRoleId = entry?.foundRoleId && this.roleToolAssignableRoles.some(
      role => role.id === entry.foundRoleId) ? entry.foundRoleId : '';
    this.recoveryConfirmed = false;
    this.roleToolError = '';
  }
  startRecoveryScan(): void {
    if (!this.recoveryChannelId || !this.selectedServerId || this.roleToolBusy || this.roleToolActive) return;
    const guildId = this.selectedServerId;
    this.roleToolBusy = true;
    this.roleToolError = '';
    this.recoveryScan = null;
    this.recoveryRoleKey = '';
    this.recoveryTargetRoleId = '';
    const key = this.requestKeyFor(`scan:${guildId}:${this.recoveryChannelId}:${this.recoverySourceBot}`);
    this.managedServersService.scanRecoveryRoles(guildId, this.recoveryChannelId, this.recoverySourceBot, key).subscribe({
      next: operation => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.clearRequestKey();
        this.watchRoleTool(operation);
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolError = this.roleToolErrorMessage(error);
      }
    });
  }
  applyRecoveryRole(): void {
    const scan = this.recoveryScan;
    const selected = this.selectedRecoveryRole;
    if (!scan || scan.status !== 'READY' || !selected || !this.recoveryTargetRoleId
      || !this.recoveryConfirmed || this.roleToolBusy || this.roleToolActive) return;
    const guildId = this.selectedServerId;
    this.roleToolBusy = true;
    this.roleToolError = '';
    const key = this.requestKeyFor(`apply:${guildId}:${scan.id}:${selected.key}:${this.recoveryTargetRoleId}`);
    this.managedServersService.applyRecoveryRole(guildId, scan.id, selected.key, this.recoveryTargetRoleId, key).subscribe({
      next: operation => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.recoveryConfirmed = false;
        this.clearRequestKey();
        this.watchRoleTool(operation);
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolError = this.roleToolErrorMessage(error);
      }
    });
  }
  selectRoleToolHistory(operation: RoleToolOperation): void {
    const guildId = this.selectedServerId;
    this.roleToolPolling?.unsubscribe();
    this.managedServersService.getRoleToolOperation(guildId, operation.id).subscribe({
      next: details => {
        if (guildId !== this.selectedServerId) return;
        if (details.type === 'RECOVERY_SCAN' && details.status === 'READY') {
          this.recoveryScan = details;
          this.recoveryRoleKey = '';
          this.recoveryTargetRoleId = '';
          this.recoveryConfirmed = false;
        }
        this.watchRoleTool(details);
      },
      error: error => { if (guildId === this.selectedServerId) this.roleToolError = this.roleToolErrorMessage(error); }
    });
  }
  loadRoleToolHistory(): void {
    if (!this.selectedServerId) return;
    const guildId = this.selectedServerId;
    this.managedServersService.listRoleToolOperations(guildId).subscribe({
      next: operations => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolHistory = operations;
        const active = operations.find(op => op.status === 'PENDING' || op.status === 'RUNNING');
        if (active) this.watchRoleTool(active);
        const ready = operations.find(op => op.type === 'RECOVERY_SCAN' && op.status === 'READY');
        if (ready && !active && !this.recoveryScan) this.selectRoleToolHistory(ready);
      },
      error: error => { if (guildId === this.selectedServerId) this.roleToolError = this.roleToolErrorMessage(error); }
    });
  }
  private watchRoleTool(operation: RoleToolOperation): void {
    const guildId = this.selectedServerId;
    this.roleToolPolling?.unsubscribe();
    this.roleToolOperation = operation;
    const isActive = (status: RoleToolOperation['status']) => status === 'PENDING' || status === 'RUNNING';
    if (!isActive(operation.status)) {
      this.finishedRoleTool(operation);
      return;
    }
    this.roleToolPolling = interval(2000).pipe(
      startWith(0),
      switchMap(() => this.managedServersService.getRoleToolOperation(guildId, operation.id)),
      takeWhile(next => isActive(next.status), true)
    ).subscribe({
      next: next => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolOperation = next;
        if (!isActive(next.status)) this.finishedRoleTool(next);
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolError = this.roleToolErrorMessage(error);
      }
    });
  }
  cancelPendingRoleTool(): void {
    const op = this.roleToolOperation;
    if (!op || op.status !== 'PENDING' || this.roleToolBusy) return;
    const guildId = this.selectedServerId;
    this.roleToolBusy = true;
    this.roleToolError = '';
    this.managedServersService.cancelPendingRoleTool(guildId, op.id).subscribe({
      next: cancelled => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolPolling?.unsubscribe();
        this.roleToolOperation = cancelled;
        this.finishedRoleTool(cancelled);
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.roleToolBusy = false;
        this.roleToolError = this.roleToolErrorMessage(error);
      }
    });
  }
  private finishedRoleTool(operation: RoleToolOperation): void {
    if (operation.type === 'RECOVERY_SCAN' && operation.status === 'READY') {
      this.recoveryScan = operation;
      this.recoveryConfirmed = false;
    }
    this.roleToolHistory = [operation, ...this.roleToolHistory.filter(item => item.id !== operation.id)].slice(0, 30);
  }

  invalidateChannelCopyPreview(): void {
    this.channelCopyRequestGeneration++;
    // A stale request will be ignored by its generation guard.
    // Reset busy as well so selecting another channel never traps the UI.
    this.channelCopyBusy = false;
    this.channelCopyPreview = null;
    this.channelCopyResult = null;
    this.channelCopyConfirmed = false;
    this.channelCopyError = '';
  }

  previewChannelPermissionCopy(): void {
    if (this.channelCopyBusy || this.channelCopyApplying
        || !this.resources?.botCapabilities.canManageChannels
        || !this.channelCopySourceId || !this.channelCopyTargetId
        || this.channelCopySourceId === this.channelCopyTargetId) return;
    this.invalidateChannelCopyPreview();
    const generation = ++this.channelCopyRequestGeneration;
    const guildId = this.selectedServerId;
    const sourceChannelId = this.channelCopySourceId;
    const targetChannelId = this.channelCopyTargetId;
    this.channelCopyBusy = true;
    this.managedServersService.previewChannelPermissionCopy(guildId, { sourceChannelId, targetChannelId }).subscribe({
      next: preview => {
        if (generation !== this.channelCopyRequestGeneration || guildId !== this.selectedServerId
            || sourceChannelId !== this.channelCopySourceId || targetChannelId !== this.channelCopyTargetId) return;
        this.channelCopyPreview = preview;
        this.channelCopyBusy = false;
      },
      error: error => {
        if (generation !== this.channelCopyRequestGeneration || guildId !== this.selectedServerId) return;
        this.channelCopyError = error?.error?.message || 'Não foi possível gerar a prévia. Confira os canais e as permissões.';
        this.channelCopyBusy = false;
      }
    });
  }

  applyChannelPermissionCopy(): void {
    const preview = this.channelCopyPreview;
    if (!preview || !this.channelCopyConfirmed || this.channelCopyBusy || this.channelCopyApplying
        || preview.source.id !== this.channelCopySourceId || preview.target.id !== this.channelCopyTargetId
        || !this.resources?.botCapabilities.canManageChannels) return;
    const generation = ++this.channelCopyRequestGeneration;
    const guildId = this.selectedServerId;
    this.channelCopyApplying = true;
    this.channelCopyError = '';
    this.managedServersService.applyChannelPermissionCopy(guildId, {
      sourceChannelId: preview.source.id, targetChannelId: preview.target.id,
      fingerprint: preview.fingerprint
    }).subscribe({
      next: result => {
        if (generation !== this.channelCopyRequestGeneration || guildId !== this.selectedServerId) return;
        this.channelCopyResult = result;
        this.channelCopyPreview = null;
        this.channelCopyConfirmed = false;
        this.channelCopyApplying = false;
      },
      error: error => {
        if (generation !== this.channelCopyRequestGeneration || guildId !== this.selectedServerId) return;
        this.channelCopyApplying = false;
        this.channelCopyConfirmed = false;
        this.channelCopyPreview = null;
        this.channelCopyError = error?.status === 409
          ? 'As permissões mudaram desde a prévia. Gere uma nova prévia antes de aplicar.'
          : (error?.error?.message || 'Falha ao migrar permissões. Verifique o canal de destino.');
      }
    });
  }

  private applyModerationAccess(value: ModerationAccessState): void {
    this.moderationAccess = structuredClone(value);
    this.staff = structuredClone(value.staffRoles);
    this.collaborativeDraft = structuredClone(value.collaborativeModeration);
    this.collaborativeBaseline = JSON.stringify(value.collaborativeModeration);
  }

  loadPortariaBypasses(): void {
    const guildId = this.selectedServerId;
    if (!guildId) return;
    const generation = ++this.bypassRequestGeneration;
    this.bypassesLoading = true;
    this.bypassesError = '';
    this.managedServersService.getPortariaBypasses(guildId).subscribe({
      next: state => {
        if (guildId !== this.selectedServerId || generation !== this.bypassRequestGeneration) return;
        this.bypassPortariaEnabled = state.portariaEnabled;
        this.portariaBypasses = state.bypasses;
        this.bypassesLoading = false;
      },
      error: error => {
        if (guildId !== this.selectedServerId || generation !== this.bypassRequestGeneration) return;
        this.bypassesLoading = false;
        this.bypassesError = error?.error?.message || 'Não foi possível carregar os bypasses da Portaria.';
      }
    });
  }

  saveCollaborativeModeration(): void {
    const draft = this.collaborativeDraft;
    if (!draft || !this.collaborativeDirty) return;
    const submitted = {
      enabled: draft.enabled,
      emoji: draft.emoji?.trim() || null,
      minReactions: Math.max(1, Number(draft.minReactions || 1))
    };
    this.save(
      () => this.managedServersService.updateCollaborativeModeration(this.selectedServerId, submitted),
      value => {
        this.moderationAccess = structuredClone(value);
        this.staff = structuredClone(value.staffRoles);
        this.collaborativeDraft = structuredClone(value.collaborativeModeration);
        this.collaborativeBaseline = JSON.stringify(value.collaborativeModeration);
      }
    );
  }

  createPortariaBypass(): void {
    const target = this.bypassDraft.value.trim();
    if (!target) return;
    const request: PortariaBypassCreateRequest = {
      type: this.bypassDraft.type,
      value: target,
      active: this.bypassDraft.active,
      expiresAt: this.bypassDraft.expiresAt ? new Date(this.bypassDraft.expiresAt).toISOString() : null
    };
    if (this.bypassDraft.type === 'account') {
      request.accessMode = this.bypassDraft.accessMode;
      request.requiresForm = this.bypassDraft.requiresForm;
    }
    this.invalidateBypassLoad();
    this.save(
      () => this.managedServersService.createPortariaBypass(this.selectedServerId, request),
      value => {
        this.portariaBypasses = [value, ...this.portariaBypasses.filter(item => !this.sameBypass(item, value))];
        this.resetBypassDraft();
        this.bypassFormOpen = false;
      }
    );
  }

  togglePortariaBypass(bypass: PortariaBypass): void {
    this.invalidateBypassLoad();
    this.save(
      () => this.managedServersService.updatePortariaBypass(this.selectedServerId, bypass, { active: !bypass.active }),
      value => this.replacePortariaBypass(value)
    );
  }

  removePortariaBypass(bypass: PortariaBypass): void {
    this.invalidateBypassLoad();
    this.save(
      () => this.managedServersService.removePortariaBypass(this.selectedServerId, bypass),
      () => { this.portariaBypasses = this.portariaBypasses.filter(item => !this.sameBypass(item, bypass)); }
    );
  }

  private replacePortariaBypass(value: PortariaBypass): void {
    this.portariaBypasses = this.portariaBypasses.map(item => this.sameBypass(item, value) ? value : item);
  }

  sameBypass(first: Pick<PortariaBypass, 'type' | 'id'>, second: Pick<PortariaBypass, 'type' | 'id'>): boolean {
    return first.type === second.type && first.id === second.id;
  }

  private invalidateBypassLoad(): void {
    this.bypassRequestGeneration++;
    this.bypassesLoading = false;
  }

  private emptyBypassDraft(): PortariaBypassDraft {
    return { type: 'invite', value: '', accessMode: 'completo', requiresForm: false, active: true, expiresAt: '' };
  }

  bypassFormOpen = false;
  /** The form stays out of the way once bypasses exist; it opens on demand or while a draft is in progress. */
  get showBypassForm(): boolean {
    if (this.bypassesLoading || this.bypassesError) return false;
    return this.bypassFormOpen || this.bypassDraftDirty || this.portariaBypasses.length === 0;
  }
  closeBypassForm(): void {
    this.resetBypassDraft();
    this.bypassFormOpen = false;
  }
  resetBypassDraft(): void {
    this.bypassDraft = this.emptyBypassDraft();
    this.bypassDraftBaseline = JSON.stringify(this.bypassDraft);
  }

  formatBypassExpiration(value: string | null): string {
    if (!value) return 'Sem expiração';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
  }
  loadLogs(): void { const guildId = this.selectedServerId; if (!guildId) return; const generation = ++this.logsRequestGeneration; this.logsError = ''; this.managedServersService.getLogs(guildId).subscribe({ next: logs => { if (guildId !== this.selectedServerId || generation !== this.logsRequestGeneration) return; this.reconcileLogs(logs); }, error: error => { if (guildId === this.selectedServerId && generation === this.logsRequestGeneration) this.logsError = error?.error?.message || 'Não foi possível carregar os logs.'; } }); }
  private reconcileLogs(next: LogsState): void { const previous = this.logs; for (const log of next.logs) { const draft = this.logDrafts[log.type]; const old = previous?.logs.find(item => item.type === log.type); const dirty = !!draft && !!old && (draft.enabled !== old.enabled || draft.targetId !== (old.target?.id ?? null)); if (!draft || !dirty) this.logDrafts[log.type] = { enabled: log.enabled, targetId: log.target?.id ?? null, saving: false, testing: draft?.testing ?? false, error: '' }; } this.logs = next; }
  logOptions(log: LogConfiguration): { id: string; label: string; disabled: boolean }[] {
    const options = (this.logs?.targets ?? []).map(target => ({ id: target.id, label: this.logTargetLabel(target), disabled: false }));
    const persisted = log.target;
    const draftId = this.logDrafts[log.type]?.targetId;
    if (persisted && !options.some(option => option.id === persisted.id)) {
      options.push({ id: persisted.id, label: persisted.missing ? `Destino configurado indisponível — ID ${persisted.id}` : `${this.logTargetLabel(persisted)} — configurado, sem permissão`, disabled: true });
    }
    if (draftId && draftId !== persisted?.id && !options.some(option => option.id === draftId)) {
      options.push({ id: draftId, label: `Destino selecionado indisponível — ID ${draftId}`, disabled: true });
    }
    return options;
  }
  logTargetLabel(target: { type: string | null; name: string | null; parentName: string | null } | null): string {
    if (!target || !target.name) return 'Destino não encontrado';
    return target.type === 'forum_thread' ? `${target.parentName} › ${target.name}` : `# ${target.name}`;
  }
  isLogDirty(log: LogConfiguration): boolean { const draft = this.logDrafts[log.type]; return !!draft && (draft.enabled !== log.enabled || draft.targetId !== (log.target?.id ?? null)); }
  updateLogEnabled(log: LogConfiguration, enabled: boolean): void { this.logDrafts[log.type] = { ...this.logDrafts[log.type], enabled, error: '' }; }
  updateLogTarget(log: LogConfiguration, targetId: string): void { this.logDrafts[log.type] = { ...this.logDrafts[log.type], targetId: targetId || null, error: '' }; }
  saveLog(log: LogConfiguration): void {
    const draft = this.logDrafts[log.type]; if (!draft || draft.saving || (draft.enabled && !draft.targetId)) return;
    const guildId = this.selectedServerId; this.logsRequestGeneration++; draft.saving = true; draft.error = '';
    this.managedServersService.updateLog(guildId, log.type, { enabled: draft.enabled, targetId: draft.targetId }).subscribe({
      next: state => { if (guildId === this.selectedServerId) { this.logs = state; const saved = state.logs.find(item => item.type === log.type); if (saved) this.logDrafts[log.type] = { enabled: saved.enabled, targetId: saved.target?.id ?? null, saving: false, testing: false, error: '' }; } },
      error: error => { draft.saving = false; draft.error = error?.error?.message || 'Não foi possível salvar este log.'; }
    });
  }
  testLog(log: LogConfiguration): void {
    const draft = this.logDrafts[log.type]; if (!draft?.targetId || draft.testing) return;
    draft.testing = true; draft.error = '';
    this.managedServersService.testLog(this.selectedServerId, log.type, draft.targetId).subscribe({ next: () => draft.testing = false, error: error => { draft.testing = false; draft.error = error?.error?.message || 'Não foi possível enviar o teste.'; } });
  }
  selectFlow(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value) this.requestFlowChange(Number(value));
  }
  addRole(list: string[], roleId: string): void { if (!list.includes(roleId)) list.push(roleId); }
  removeRole(list: string[], roleId: string): void { const index = list.indexOf(roleId); if (index >= 0) list.splice(index, 1); }
  addAutomaticRole(): void { if (this.autoJoinRoleId) this.save(() => this.managedServersService.addAutoJoinRole(this.selectedServerId, this.autoJoinRoleId), value => { this.autoJoinRoles = value; this.autoJoinRoleId = ''; }); }
  removeAutomaticRole(roleId: string): void { this.save(() => this.managedServersService.removeAutoJoinRole(this.selectedServerId, roleId), value => { this.autoJoinRoles = value; this.operationModal = { state: 'success', title: 'Cargo removido da entrada', message: 'O cargo continua existindo no Discord e membros atuais não foram alterados.', details: [] }; }); }
  updateAutomaticEnabled(enabled: boolean): void { this.save(() => this.managedServersService.updateAutoJoinEnabled(this.selectedServerId, enabled), value => { this.autoJoinRoles = value; this.operationModal = { state: 'success', title: enabled ? 'Atribuição automática ativada' : 'Atribuição automática desativada', message: enabled ? 'Novos membros voltarão a receber os cargos configurados.' : 'Novos membros deixarão de receber automaticamente os cargos configurados.', details: [] }; }); }
  repairPortariaVisitorAutoJoin(): void {
    const visitorRoleId = this.autoJoinRoles?.portariaVisitorRoleId;
    if (!visitorRoleId) return;
    const alreadyConfigured = this.autoJoinRoles?.roles.some(role => role.id === visitorRoleId);
    this.save(() => {
      if (alreadyConfigured) return this.autoJoinRoles!.enabled
        ? of(this.autoJoinRoles!)
        : this.managedServersService.updateAutoJoinEnabled(this.selectedServerId, true);
      return this.managedServersService.addAutoJoinRole(this.selectedServerId, visitorRoleId).pipe(
        concatMap(state => state.enabled ? of(state) : this.managedServersService.updateAutoJoinEnabled(this.selectedServerId, true))
      );
    }, state => this.autoJoinRoles = state);
  }
  get portariaVisitorAlreadyAutoJoined(): boolean { const id = this.autoJoinRoles?.portariaVisitorRoleId; return !!id && !!this.autoJoinRoles?.roles.some(role => role.id === id); }
  get availableAutoJoinRoles(): GuildRole[] { const configured = new Set(this.autoJoinRoles?.roles.map(role => role.id) || []); return this.orderedRoles.filter(role => !configured.has(role.id) && role.editableByBot && !role.managed); }
  addQuestion(): void { if (this.portaria && this.portaria.questions.length < 5) this.portaria.questions.push({ label: '', placeholder: '', required: true, position: this.portaria.questions.length + 1 }); }
  removeQuestion(index: number): void { this.portaria?.questions.splice(index, 1); this.portaria?.questions.forEach((question, i) => question.position = i + 1); }
  saveStaffRoles(): void {
    const submittedRoleIds = [...this.staffRoleDraft];
    this.save(
      () => this.managedServersService.updateModerationStaffRoles(this.selectedServerId, submittedRoleIds),
      value => {
        this.moderationAccess = structuredClone(value);
        this.staff = structuredClone(value.staffRoles);
        if (this.sameRoleIdSet(this.staffRoleDraft, submittedRoleIds)) this.staffRoleDraft = [...value.staffRoles.roleIds];
      }
    );
  }
  saveBirthdayChannel(): void { this.save(() => this.managedServersService.updateBirthdayChannel(this.selectedServerId, this.birthdayChannelId), value => this.applyServerChannels(value)); }
  saveBumpProcessing(): void {
    const draft = this.bumpDraft; if (!draft) return;
    const submitted = structuredClone(draft.processing);
    this.saveBumpCard('processing', submitted, () => this.managedServersService.updateBumpProcessing(this.selectedServerId, submitted));
  }
  saveBumpWarning(): void {
    const draft = this.bumpDraft; if (!draft) return;
    draft.warning.messages = this.warningMessages(draft.warning.messages);
    const submitted: BumpWarningRequest = {
      enabled: draft.warning.enabled,
      targetChannelId: draft.warning.targetChannelId,
      messages: structuredClone(draft.warning.messages)
    };
    this.saveBumpCard('warning', submitted, () => this.managedServersService.updateBumpWarning(this.selectedServerId, submitted));
  }
  saveBumpIndividualReward(): void {
    const draft = this.bumpDraft; if (!draft) return;
    const submitted = structuredClone(draft.individualReward);
    this.saveBumpCard('individual', submitted, () => this.managedServersService.updateBumpIndividualReward(this.selectedServerId, submitted));
  }
  saveBumpMonthlyRanking(): void {
    const draft = this.bumpDraft; if (!draft) return;
    const submitted: BumpMonthlyRankingConfig = { ...structuredClone(draft.monthlyRanking), rewards: [...draft.monthlyRanking.rewards].sort((a, b) => a.position - b.position) };
    this.saveBumpCard('monthly', submitted, () => this.managedServersService.updateBumpMonthlyRanking(this.selectedServerId, submitted));
  }
  savePortariaRoles(): void {
    const submitted = { ...this.portariaRoleDraft };
    const previousVisitorRoleId = this.portariaBaseline ? this.portariaRoleIds(this.portariaBaseline.config).visitanteRoleId : null;
    this.save(() => this.managedServersService.updatePortariaRoles(this.selectedServerId, submitted), value => {
      if (!this.portaria || !this.portariaBaseline) return;
      const persistedRoleIds = this.portariaRoleIds(value);
      Object.assign(this.portaria.config, persistedRoleIds);
      Object.assign(this.portariaBaseline.config, persistedRoleIds);
      if (this.samePortariaRoles(this.portariaRoleDraft, submitted)) this.portariaRoleDraft = persistedRoleIds;
      const cleanupCandidate = previousVisitorRoleId && previousVisitorRoleId !== persistedRoleIds.visitanteRoleId
        ? previousVisitorRoleId : undefined;
      this.visitorAutoJoinCleanupRoleId = cleanupCandidate;
      this.refreshAutoJoinRoles(cleanupCandidate);
    });
  }
  keepPreviousVisitorAutoJoin(): void {
    const roleId = this.visitorAutoJoinCleanupRoleId;
    if (!roleId) return;
    this.visitorAutoJoinCleanupRoleId = undefined;
    this.operationModal = { state: 'success', title: 'Cargo automático mantido', message: `${this.roleName(roleId)} continuará sendo atribuído a novos membros independentemente da Portaria.`, details: [] };
  }
  removePreviousVisitorAutoJoin(): void {
    const roleId = this.visitorAutoJoinCleanupRoleId;
    if (!roleId) return;
    this.save(() => this.managedServersService.removeAutoJoinRole(this.selectedServerId, roleId), state => {
      this.autoJoinRoles = state;
      this.visitorAutoJoinCleanupRoleId = undefined;
      this.operationModal = { state: 'success', title: 'Cargo anterior removido da entrada', message: `${this.roleName(roleId)} não será mais atribuído automaticamente. O cargo e os membros atuais não foram alterados.`, details: [] };
    });
  }
  updatePortariaEnabled(enabled: boolean): void {
    if (!this.portaria || this.portaria.config.enabled === enabled) return;
    this.save(
      () => this.managedServersService.updatePortariaEnabled(this.selectedServerId, enabled),
      value => {
        if (!this.portaria || !this.portariaBaseline) return;
        this.portaria.config.enabled = value.config.enabled;
        this.portariaBaseline.config.enabled = value.config.enabled;
        this.bypassPortariaEnabled = value.config.enabled;
        this.portariaBypasses = this.portariaBypasses.map(bypass => ({
          ...bypass,
          effective: value.config.enabled && bypass.active && !bypass.expired
        }));
      }
    );
  }
  readonly portariaPanes: ReadonlyArray<{ id: PortariaPane; label: string }> = [
    { id: 'geral', label: 'Visão geral' },
    { id: 'entrada', label: 'Entrada' },
    { id: 'formulario', label: 'Formulário' },
    { id: 'analise', label: 'Análise' },
    { id: 'bypasses', label: 'Bypasses' }
  ];
  portariaPane: PortariaPane = 'geral';
  portariaPaneDirty(pane: PortariaPane): boolean {
    switch (pane) {
      case 'geral': return this.portariaEnabledDirty || this.portariaRolesDirty;
      case 'entrada': return this.portariaEntryDirty;
      case 'formulario': return this.portariaFormDirty || this.publicationDraftDirty;
      case 'bypasses': return this.bypassDraftDirty;
      case 'analise': return this.portariaResultDirty || this.portariaApprovalWelcomeDirty || !!this.clarificationPanel?.dirty;
    }
  }
  get portariaBypassSummary(): string {
    if (this.bypassesLoading) return 'Carregando…';
    const active = this.portariaBypasses.filter(bypass => bypass.active && !bypass.expired).length;
    return active ? (active === 1 ? '1 ativo' : `${active} ativos`) : 'Nenhum ativo';
  }
  get portariaEntrySummary(): string {
    const config = this.portaria?.config;
    if (!config) return '';
    const rules = [config.idadeMinimaContaFichaAtiva, config.idadeMinimaEntradaServidorAtiva, config.cooldownReprovacaoAtivo].filter(Boolean).length;
    const parts = [rules ? (rules === 1 ? '1 regra ativa' : `${rules} regras ativas`) : 'Sem regras'];
    if (config.aprovacaoAcessoProvisorioAtivo) parts.push('Carteirinha provisória');
    return parts.join(' · ');
  }
  get approvalWelcomeInvalid(): boolean {
    const config = this.portaria?.config;
    if (!config?.boasVindasAprovacaoAtiva) return false;
    const message = (config.boasVindasAprovacaoMensagem ?? '').trim();
    return !config.boasVindasAprovacaoCanalId || !message || message.length > 1500;
  }
  approvalWelcomePreview(): string {
    const config = this.portaria?.config;
    const template = (config?.boasVindasAprovacaoMensagem ?? '').trim();
    if (!template) return '';
    const text = template.replaceAll('{membro}', '@NovoMembro').replaceAll('{nome}', 'Novo Membro').replaceAll('{servidor}', this.selectedServer?.name ?? 'seu servidor');
    return template.includes('{membro}') ? text : `@NovoMembro ${text}`;
  }
  private approvalWelcomeSnapshot(config: PortariaConfig): string {
    return JSON.stringify([!!config.boasVindasAprovacaoAtiva, config.boasVindasAprovacaoCanalId || null, (config.boasVindasAprovacaoMensagem ?? '').trim() || null]);
  }
  get portariaApprovalWelcomeDirty(): boolean {
    return !!this.portaria && !!this.portariaBaseline && this.portaria.config.boasVindasAprovacaoAtiva !== undefined
      && this.approvalWelcomeSnapshot(this.portaria.config) !== this.approvalWelcomeSnapshot(this.portariaBaseline.config);
  }
  saveEntry(): void { if (this.portaria) this.save(() => this.managedServersService.updatePortariaEntry(this.selectedServerId, this.portaria!.config, this.selectedFlow?.id), value => this.applyPersistedPortariaState(value)); }
  saveForm(): void { if (this.portaria && this.selectedFlow) this.save(() => this.managedServersService.updatePortariaForm(this.selectedServerId, this.selectedFlow!.id, this.portaria!.config.formularioPortariaAtivo, this.portaria!.questions), value => this.applyPersistedPortariaState(value)); }
  saveResult(): void { if (this.selectedFlow) this.save(() => this.managedServersService.updatePortariaResult(this.selectedServerId, this.selectedFlow!.id, this.selectedFlow!), value => this.applyPersistedPortariaState(value)); }
  publishPortariaFlow(): void {
    const flow = this.selectedFlow;
    if (!flow || !this.publicationChannelId || !this.canPublishPortariaFlow) return;
    const request: PortariaPublicationRequest = { channelId: this.publicationChannelId };
    if (this.publicationCustomizeMessage) request.message = this.publicationMessage;
    if (this.publicationCustomizeButton) request.buttonText = this.publicationButtonText;
    this.save(() => this.managedServersService.publishPortariaFlow(this.selectedServerId, flow.id, request), result => {
      this.operationModal = {
        state: 'success',
        title: 'Publicação concluída',
        message: result.created
          ? 'Mensagem de acesso publicada com sucesso.'
          : result.updated
            ? 'Publicação atualizada com sucesso.'
            : result.reused
            ? 'Este formulário já possui uma publicação ativa nesse canal.'
            : 'Mensagem de acesso confirmada com sucesso.',
        details: []
      };
      this.capturePublicationDraftBaseline();
    }, () => this.publishPortariaFlow());
  }
  createFlow(): void { if (this.newFlowName.trim() && this.newFlowTargetChannelId) this.save(() => this.managedServersService.createPortariaFlow(this.selectedServerId, this.newFlowName, this.newFlowTargetChannelId), value => { this.applyPersistedPortariaState(value); this.captureDraftBaselines(); }); }
  createPrivateArea(): void {
    const channelNames = this.normalizedPrivateChannelNames;
    if (!this.privateAllowedRoleIds.length) return;
    this.prepareConfirmation('Criar área privada', `Categoria ${this.normalizedPrivateCategoryName} com ${channelNames.join(', ')}.`, {
      operation: 'private-area', categoryName: this.normalizedPrivateCategoryName, channelNames,
      allowedRoleIds: [...this.privateAllowedRoleIds]
    });
  }
  preparePortaria(): void {
    const selectedStaff = [...this.portariaStaffRoleIds];
    if (!selectedStaff.length && !this.resources?.roles.length) return;
    const request: GuildOperationRequest = this.portariaCreationMode === 'template'
      ? { operation: 'portaria-template', visitorRoleName: this.visitorRoleName.trim() || 'Visitante', categoryName: this.portariaCategoryName.trim() || 'Portaria', createApproved: this.createApproved, createRejected: this.createRejected, staffAccessRoleIds: selectedStaff }
      : { operation: 'portaria-manual', visitorRoleId: this.manualVisitorRoleId, welcomeChannelId: this.manualWelcomeChannelId, targetChannelId: this.manualTargetChannelId, approvedTargetChannelId: this.manualApprovedChannelId || null, rejectedTargetChannelId: this.manualRejectedChannelId || null, staffAccessRoleIds: selectedStaff };
    this.prepareConfirmation('Configurar Portaria', selectedStaff.length ? `Aplicará acesso para ${selectedStaff.length} cargo(s) selecionado(s).` : 'Nenhum cargo de staff receberá novo acesso; confirme esta escolha.', request);
  }
  repairPortaria(operation: Extract<GuildOperationRequest, { operation: 'visitor-isolation' | 'portaria-repair-roles' | 'portaria-repair-structure' }>): void {
    this.prepareConfirmation('Reparar Portaria', 'O Coddy reconciliará somente os recursos funcionais existentes.', operation);
  }
  preparePermissionsRepair(): void { this.prepareConfirmation('Reparar permissões', 'Aplicará allows aos cargos selecionados sem remover overwrites customizados.', { operation: 'portaria-permissions', staffAccessRoleIds: [...this.portariaStaffRoleIds] }); }
  confirmPending(): void {
    const pending = this.pendingConfirmation;
    if (!pending) return;
    this.pendingConfirmation = undefined;
    if (pending.deleteFlowId != null) { this.save(() => this.managedServersService.deletePortariaFlow(this.selectedServerId, pending.deleteFlowId!), result => { this.operationModal = { state: 'success', title: 'Formulário removido', message: result.warnings?.length ? 'O formulário foi removido, com um aviso de limpeza.' : 'O formulário e suas publicações foram removidos. Canais e cargos foram preservados.', details: [`Publicações removidas: ${result.deletedPublications}`, ...(result.warnings || [])] }; this.loadConfiguration(); }); return; }
    const snapshot = structuredClone(pending.request);
    this.save(() => this.managedServersService.applyOperation(this.selectedServerId, snapshot), result => { this.operationResult = result; this.operationModal = { state: 'success', title: 'Operação concluída', message: 'As alterações foram aplicadas.', details: this.operationDetails(result) }; this.applyCreatedResource(snapshot, result); if (snapshot.operation === 'portaria-create-role' || snapshot.operation === 'portaria-create-channel') this.refreshResources(); });
  }
  cancelPending(): void { if (!this.mutationInFlight) { this.pendingConfirmation = undefined; this.operationModal = { state: 'cancelled', title: 'Operação cancelada', message: 'Nenhuma alteração foi aplicada.', details: [] }; } }
  closeOperationModal(): void { this.operationModal = undefined; }
  createFunctionalRole(rolePurpose: 'visitor' | 'provisional' | 'minor' | 'adult'): void { this.prepareConfirmation('Criar cargo funcional', 'O Coddy criará ou reutilizará o cargo canônico e atualizará a configuração da Portaria.', { operation: 'portaria-create-role', rolePurpose }); }
  createRoleForField(field: string): void { const purpose: Record<string, 'visitor' | 'provisional' | 'minor' | 'adult'> = { visitanteRoleId: 'visitor', acessoProvisorioRoleId: 'provisional', menor18RoleId: 'minor', maior18RoleId: 'adult' }; if (purpose[field]) this.createFunctionalRole(purpose[field]); }
  createFunctionalChannel(channelPurpose: 'entry' | 'target' | 'approved' | 'rejected'): void { this.prepareConfirmation('Criar canal funcional', 'O Coddy criará ou reutilizará o canal canônico.', { operation: 'portaria-create-channel', channelPurpose, flowId: this.selectedFlow?.id }); }
  deleteSelectedFlow(): void {
    if (!this.selectedFlow) return;
    const flow = this.selectedFlow;
    this.pendingConfirmation = { title: 'Excluir formulário', summary: `${flow.name} (#${flow.id}) e suas publicações serão removidos. Canais, categoria e cargos não serão apagados.`, request: { operation: 'portaria-repair-structure' }, deleteFlowId: flow.id };
  }
  retrySave(): void { if (!this.mutationInFlight) this.lastSave?.(); }
  serverInitials(server: ManagedServer): string { return server.name.split(' ').slice(0, 2).map(part => part.charAt(0)).join('').toUpperCase(); }
  hasServerIcon(server: ManagedServer): boolean { return !!server.iconUrl && !this.failedServerIcons.has(server.guildId); }
  markServerIconFailed(server: ManagedServer): void { this.failedServerIcons.add(server.guildId); }
  formatMemberCount(memberCount?: number): string { return memberCount == null ? '—' : new Intl.NumberFormat('pt-BR').format(memberCount); }
  get textChannels(): GuildChannel[] { return (this.resources?.channels ?? []).filter(channel => channel.type === 'text' || channel.type === 'news'); }
  get portariaPublicationHasUnsavedChanges(): boolean { return this.portariaDirty || this.portariaRolesDirty; }
  private resetPublicationDraft(): void { this.publicationChannelId = ''; this.publicationCustomizeMessage = false; this.publicationMessage = ''; this.publicationCustomizeButton = false; this.publicationButtonText = 'Abrir formulário'; this.capturePublicationDraftBaseline(); }
  private publicationDraftSnapshot(): string { return JSON.stringify({ channelId: this.publicationChannelId, customizeMessage: this.publicationCustomizeMessage, message: this.publicationMessage, customizeButton: this.publicationCustomizeButton, buttonText: this.publicationButtonText }); }
  private capturePublicationDraftBaseline(): void { this.publicationDraftBaseline = this.publicationDraftSnapshot(); }
  get publicationDraftDirty(): boolean { return this.publicationDraftBaseline !== undefined && this.publicationDraftSnapshot() !== this.publicationDraftBaseline; }
  get defaultPortariaPublicationMessage(): string { return `📋 **${this.selectedFlow?.name ?? 'Portaria'}**\nClique no botão para abrir o formulário.`; }
  get canPublishPortariaFlow(): boolean { return !!this.selectedFlow && !!this.publicationChannelId && !this.mutationInFlight && !this.portariaPublicationHasUnsavedChanges && (!this.publicationCustomizeMessage || this.publicationMessage.length <= 2000) && (!this.publicationCustomizeButton || (this.publicationButtonText.trim().length > 0 && this.publicationButtonText.length <= 80)); }
  channelMissing(channelId: string | null): boolean { return !!channelId && !this.textChannels.some(channel => channel.id === channelId); }
  channelLabel(channelId: string | null): string { const channel = this.textChannels.find(item => item.id === channelId); return channel ? `# ${channel.name}` : `Canal removido (${channelId})`; }
  bumpChannelOptions(channelId: string | null): { id: string; label: string; disabled: boolean }[] {
    const options = this.textChannels.map(channel => ({ id: channel.id, label: `# ${channel.name}`, disabled: false }));
    if (channelId && !options.some(option => option.id === channelId)) options.push({ id: channelId, label: `Canal configurado indisponível — ID ${channelId}`, disabled: true });
    return options;
  }
  get bumpRoleOptions(): { id: string; label: string; disabled: boolean }[] {
    return this.orderedRoles.filter(role => role.editableByBot && !role.managed).map(role => ({ id: role.id, label: role.name, disabled: false }));
  }
  bumpRoleOptionsFor(roleId: string | null): { id: string; label: string; disabled: boolean }[] {
    const options = [...this.bumpRoleOptions];
    if (roleId && !options.some(option => option.id === roleId)) options.push({ id: roleId, label: `Cargo configurado indisponível — ID ${roleId}`, disabled: true });
    return options;
  }
  warningMessagesText(): string { return this.bumpDraft?.warning.messages.join('\n') ?? ''; }
  updateWarningMessages(value: string): void { if (this.bumpDraft) this.bumpDraft.warning.messages = this.warningMessages(value.split(/\r?\n/)); }
  warningTimestamp(value: string | null): string { return value ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : 'Ainda não registrado'; }
  get monthlyTiers() { return [...(this.bumpDraft?.monthlyRanking.rewards ?? [])].sort((a, b) => a.position - b.position); }
  isBumpCardDirty(card: BumpCard): boolean { return !!this.bumpDraft && !!this.bumpPersisted && this.bumpCardSnapshot(this.bumpDraft, card) !== this.bumpCardSnapshot(this.bumpPersisted, card); }
  get bumpMutationInFlight(): boolean { return (['processing', 'warning', 'individual', 'monthly'] as BumpCard[]).some(card => this.bumpSaveState[card] === 'saving'); }
  get orderedRoles(): GuildRole[] { return [...(this.resources?.roles ?? [])].sort((first, second) => second.position - first.position); }
  get persistedStaffRoleIds(): string[] { return this.staff?.roleIds ?? []; }
  get visitorAutoJoinCleanupRoleName(): string { return this.visitorAutoJoinCleanupRoleId ? this.roleName(this.visitorAutoJoinCleanupRoleId) : ''; }
  get portariaRolesDirty(): boolean { return !!this.portariaBaseline && !this.samePortariaRoles(this.portariaRoleDraft, this.portariaRoleIds(this.portariaBaseline.config)); }
  private portariaRoleIds(config: PortariaRoleIds | PortariaConfig): PortariaRoleIds {
    return { visitanteRoleId: config.visitanteRoleId ?? null, acessoProvisorioRoleId: config.acessoProvisorioRoleId ?? null,
      maior18RoleId: config.maior18RoleId ?? null, menor18RoleId: config.menor18RoleId ?? null };
  }
  private samePortariaRoles(first: PortariaRoleIds, second: PortariaRoleIds): boolean {
    return first.visitanteRoleId === second.visitanteRoleId && first.acessoProvisorioRoleId === second.acessoProvisorioRoleId
      && first.maior18RoleId === second.maior18RoleId && first.menor18RoleId === second.menor18RoleId;
  }
  get staffRolesDirty(): boolean {
    return !this.sameRoleIdSet(this.persistedStaffRoleIds, this.staffRoleDraft);
  }
  get pendingStaffRemovals(): GuildRole[] { return this.orderedRoles.filter(role => this.persistedStaffRoleIds.includes(role.id) && !this.staffRoleDraft.includes(role.id)); }
  restoreStaffRole(roleId: string): void { this.addRole(this.staffRoleDraft, roleId); }
  get portariaPreview(): StructurePreview { return this.buildPortariaPreview(); }
  get privateAreaPreview(): StructurePreview { return this.buildPrivateAreaPreview(); }

  previewTargetLabel(target: { kind: string; name?: string }): string {
    return target.name ? `${this.resourceTypeLabel(target.kind)} ${target.name}` : this.resourceTypeLabel(target.kind);
  }
  previewSubjectLabel(subject: { kind: string; id?: string; name?: string }): string {
    if (subject.kind === 'everyone') return '@everyone';
    return subject.name || this.resources?.roles.find(role => role.id === subject.id)?.name || `Cargo ${subject.id || 'planejado'}`;
  }
  resourceTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      category: 'Categoria', text: 'Canal', news: 'Canal de anúncios', voice: 'Canal de voz',
      stage_voice: 'Palco', forum: 'Fórum', media: 'Mídia', 'planned-channel': 'Canal planejado'
    };
    return labels[type] || 'Canal';
  }

  private save<T>(requestFactory: () => Observable<T>, success: (value: T) => void, retry?: () => void): void {
    if (this.mutationInFlight || this.unifiedSaving) return;
    const guildId = this.selectedServerId;
    this.lastSave = retry ?? (() => this.save(requestFactory, success));
    this.mutationInFlight = true; this.saveState = 'saving'; this.saveError = '';
    requestFactory().subscribe({
      next: value => {
        if (guildId !== this.selectedServerId) return;
        success(value); this.mutationInFlight = false; this.saveState = 'saved'; this.lastSave = undefined;
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.mutationInFlight = false; this.saveState = 'error';
        this.saveError = error?.error?.message || 'Não foi possível salvar. Seu rascunho foi mantido.';
        this.operationModal = { state: 'error', title: 'Não foi possível concluir', message: this.saveError, details: [] };
      }
    });
  }
  private buildPortariaPreview(): StructurePreview {
    const categoryName = this.portariaCategoryName.trim() || 'Portaria';
    const visitorName = this.visitorRoleName.trim() || 'Visitante';
    const channels = ['boas-vindas', 'fichas', ...(this.createApproved ? ['aprovados'] : []), ...(this.createRejected ? ['reprovados'] : [])];
    const visitor: PreviewSubjectRef = { kind: 'planned-role', name: visitorName };
    const changes: PermissionChange[] = [];
    channels.forEach((name, index) => {
      const target = { kind: 'planned-channel', name };
      changes.push({ target, subject: { kind: 'everyone' }, permission: 'VIEW_CHANNEL', effect: 'deny' });
      if (index === 0) {
        changes.push({ target, subject: visitor, permission: 'VIEW_CHANNEL', effect: 'allow' });
        this.portariaStaffRoleIds.forEach(id => changes.push({ target, subject: { kind: 'role', id }, permission: 'VIEW_CHANNEL', effect: 'allow' }));
      } else {
        changes.push({ target, subject: visitor, permission: 'VIEW_CHANNEL', effect: 'deny' });
        this.portariaStaffRoleIds.forEach(id => changes.push({ target, subject: { kind: 'role', id }, permission: 'VIEW_CHANNEL', effect: 'allow' }));
      }
    });
    const affectedExistingResources = this.isolateVisitors ? this.existingResources : [];
    affectedExistingResources.forEach(resource => changes.push({ target: { kind: resource.type, id: resource.id, name: resource.name }, subject: visitor, permission: 'VIEW_CHANNEL', effect: 'deny' }));
    return this.structurePreview('portaria', [{ name: visitorName }], categoryName, channels, changes, this.selectedRolesWarning(this.staffRoleDraft), affectedExistingResources);
  }
  private buildPrivateAreaPreview(): StructurePreview {
    const categoryName = this.normalizedPrivateCategoryName;
    const plannedChannels = this.normalizedPrivateChannelNames;
    const roleIds = [...new Set(this.privateAllowedRoleIds)];
    const changes = plannedChannels.flatMap(name => {
      const target = { kind: 'planned-channel', name };
      return [
        { target, subject: { kind: 'everyone' } as PreviewSubjectRef, permission: 'VIEW_CHANNEL', effect: 'deny' as const },
        ...roleIds.map(id => ({ target, subject: { kind: 'role' as const, id }, permission: 'VIEW_CHANNEL', effect: 'allow' as const }))
      ];
    });
    return this.structurePreview('private-area', [], categoryName, plannedChannels, changes, this.selectedRolesWarning(roleIds));
  }
  get portariaDirty(): boolean { return !!this.portaria && !!this.portariaBaseline && this.portariaSnapshot(this.portaria) !== this.portariaSnapshot(this.portariaBaseline); }
  get portariaWizardDirty(): boolean { return !!this.portariaWizardBaseline && this.portariaWizardSnapshot() !== JSON.stringify(this.portariaWizardBaseline); }
  get privateAreaDirty(): boolean { return !!this.privateAreaBaseline && this.privateAreaSnapshot() !== JSON.stringify(this.privateAreaBaseline); }
  get channelsDirty(): boolean { return this.channelsBaseline !== undefined && this.channelsSnapshot() !== this.channelsBaseline; }
  get collaborativeDirty(): boolean { return !!this.collaborativeDraft && this.collaborativeBaseline !== undefined && JSON.stringify(this.collaborativeDraft) !== this.collaborativeBaseline; }
  get bypassDraftDirty(): boolean { return JSON.stringify(this.bypassDraft) !== this.bypassDraftBaseline; }
  hasUnsavedChanges(): boolean { return !!this.clarificationPanel?.dirty || this.antiSpamDirty || this.xpDirty || this.levelsDirty || this.aiDirty || this.vipDirty || this.economyDirty || this.automationsDirty || this.rafflesDirty || this.formsDirty || this.webhooksDirty || this.backupDirty || this.themeDirty || this.partnerDiscordDirty || this.channelsDirty || this.staffRolesDirty || this.collaborativeDirty || this.bypassDraftDirty || this.portariaRolesDirty || this.portariaDirty || this.portariaWizardDirty || this.privateAreaDirty || this.publicationDraftDirty || (['processing', 'warning', 'individual', 'monthly'] as BumpCard[]).some(card => this.isBumpCardDirty(card)) || this.orderedLogs.some(log => this.isLogDirty(log)); }

  get showUnifiedSaveBar(): boolean {
    return (['bump', 'portaria', 'moderation-access', 'partners', 'logs'] as ServerSection[])
      .includes(this.activeSection) && !this.configurationLoading && !this.configurationError
      && (this.activeSection !== 'portaria' || !!this.portaria?.configured);
  }

  get unifiedDirty(): boolean {
    switch (this.activeSection) {
      case 'bump': return BUMP_CARDS.some(card => this.isBumpCardDirty(card));
      case 'portaria':
        return this.portariaRolesDirty || this.portariaEnabledDirty || this.portariaEntryDirty
          || this.portariaApprovalWelcomeDirty || this.portariaFormDirty || this.portariaResultDirty || !!this.clarificationPanel?.dirty;
      case 'moderation-access': return this.staffRolesDirty || this.collaborativeDirty;
      case 'partners': return this.partnerPanel?.dirty ?? this.partnerDiscordDirty;
      case 'logs': return this.orderedLogs.some(log => this.isLogDirty(log));
      default: return false;
    }
  }

  /** Keep the bar while a consolidated save finishes, not during unrelated operational actions. */
  get unifiedSaveInProgress(): boolean {
    return this.unifiedSaving || (this.activeSection === 'partners' && this.partnerDiscordSaving);
  }

  get unifiedBusy(): boolean {
    return this.unifiedSaving || this.mutationInFlight || this.partnerDiscordSaving
      || this.bumpMutationInFlight || !!this.clarificationPanel?.saving;
  }

  get unifiedCanSave(): boolean {
    if (!this.showUnifiedSaveBar || !this.unifiedDirty || this.unifiedBusy) return false;
    if (this.activeSection === 'portaria' && this.clarificationPanel?.dirty
        && !this.clarificationPanel.canSave) return false;
    if (this.activeSection === 'logs' && this.orderedLogs.some(log =>
      this.isLogDirty(log) && this.logDrafts[log.type].enabled && !this.logDrafts[log.type].targetId)) return false;
    if (this.activeSection === 'partners' && !this.partnerPanel?.canSaveAll) return false;
    return true;
  }

  saveActiveSection(): void {
    if (!this.unifiedCanSave) return;
    switch (this.activeSection) {
      case 'bump': void this.saveBumpTab(); break;
      case 'portaria': void this.savePortariaTab(); break;
      case 'moderation-access': void this.saveModerationTab(); break;
      case 'logs': void this.saveLogsTab(); break;
      case 'partners': void this.partnerPanel?.saveAll(); break;
    }
  }

  discardActiveSection(): void {
    if (!this.unifiedDirty || this.unifiedBusy) return;
    this.unifiedSaveError = ''; this.unifiedSaveMessage = '';
    switch (this.activeSection) {
      case 'bump':
        if (this.bumpPersisted) this.bumpDraft = structuredClone(this.bumpPersisted);
        this.bumpSaveState = { processing: 'idle', warning: 'idle', individual: 'idle', monthly: 'idle' };
        this.bumpSaveError = {};
        break;
      case 'portaria':
        if (this.portariaBaseline) {
          this.portaria = structuredClone(this.portariaBaseline);
          this.portariaRoleDraft = this.portariaRoleIds(this.portariaBaseline.config);
        }
        this.clarificationPanel?.discard();
        break;
      case 'moderation-access':
        this.staffRoleDraft = [...this.persistedStaffRoleIds];
        if (this.moderationAccess) {
          this.collaborativeDraft = structuredClone(this.moderationAccess.collaborativeModeration);
          this.collaborativeBaseline = JSON.stringify(this.moderationAccess.collaborativeModeration);
        }
        break;
      case 'logs':
        for (const log of this.logs?.logs ?? []) {
          this.logDrafts[log.type] = {
            enabled: log.enabled, targetId: log.target?.id ?? null,
            saving: false, testing: false, error: ''
          };
        }
        break;
      case 'partners': this.partnerPanel?.discard(); break;
    }
  }

  private async persistUnified(label: string, actions: Array<() => Promise<void>>): Promise<void> {
    if (this.unifiedBusy || !actions.length) return;
    const guildId = this.selectedServerId;
    this.unifiedSaving = true;
    this.unifiedSaveError = '';
    this.unifiedSaveMessage = '';
    try {
      for (const action of actions) {
        if (guildId !== this.selectedServerId) return;
        await action();
      }
      if (guildId === this.selectedServerId) this.unifiedSaveMessage = label + ' salvo com sucesso.';
    } catch (failure: any) {
      if (guildId === this.selectedServerId) {
        this.unifiedSaveError = (failure?.error?.message || failure?.message
          || 'Falha ao salvar uma configuração.')
          + ' As alterações ainda pendentes foram preservadas. Tente salvar novamente.';
      }
    } finally {
      this.unifiedSaving = false;
    }
  }

  private async saveBumpTab(): Promise<void> {
    const draft = this.bumpDraft ? structuredClone(this.bumpDraft) : undefined;
    if (!draft) return;
    const guild = this.selectedServerId;
    const pending = BUMP_CARDS.filter(card => this.isBumpCardDirty(card));
    const actions = pending.map(card => async () => {
      let response: BumpConfigResponse;
      switch (card) {
        case 'processing':
          response = await firstValueFrom(this.managedServersService.updateBumpProcessing(guild, draft.processing));
          break;
        case 'warning':
          response = await firstValueFrom(this.managedServersService.updateBumpWarning(guild, {
            enabled: draft.warning.enabled,
            targetChannelId: draft.warning.targetChannelId,
            messages: this.warningMessages(draft.warning.messages)
          }));
          break;
        case 'individual':
          response = await firstValueFrom(this.managedServersService.updateBumpIndividualReward(guild, draft.individualReward));
          break;
        case 'monthly':
          response = await firstValueFrom(this.managedServersService.updateBumpMonthlyRanking(guild, draft.monthlyRanking));
          break;
      }
      if (guild !== this.selectedServerId || !this.bumpDraft) return;
      const dirtyBefore = new Map(BUMP_CARDS.map(item => [item, this.isBumpCardDirty(item)]));
      this.bumpPersisted = structuredClone(response);
      for (const item of BUMP_CARDS) {
        if (item === card || !dirtyBefore.get(item)) this.replaceBumpCard(this.bumpDraft, response, item);
      }
    });
    await this.persistUnified('Bump', actions);
  }

  private async saveModerationTab(): Promise<void> {
    const guild = this.selectedServerId;
    const staff = [...this.staffRoleDraft];
    const collaborative = this.collaborativeDraft ? structuredClone(this.collaborativeDraft) : undefined;
    const actions: Array<() => Promise<void>> = [];
    if (this.staffRolesDirty) actions.push(async () => {
      const collaborativeWasEdited = this.collaborativeDirty;
      const response = await firstValueFrom(this.managedServersService.updateModerationStaffRoles(guild, staff));
      if (guild !== this.selectedServerId) return;
      this.moderationAccess = structuredClone(response);
      this.staff = structuredClone(response.staffRoles);
      this.staffRoleDraft = [...response.staffRoles.roleIds];
      // Staff roles are also the protected staff role IDs returned inside the
      // collaborative config. Refresh an untouched draft so changing staff alone
      // doesn't leave a phantom "unsaved change".
      if (!collaborativeWasEdited) {
        this.collaborativeDraft = structuredClone(response.collaborativeModeration);
      }
      this.collaborativeBaseline = JSON.stringify(response.collaborativeModeration);
    });
    if (this.collaborativeDirty && collaborative) actions.push(async () => {
      const response = await firstValueFrom(this.managedServersService.updateCollaborativeModeration(guild, {
        enabled: collaborative.enabled,
        emoji: collaborative.emoji?.trim() || null,
        minReactions: Math.max(1, Number(collaborative.minReactions || 1))
      }));
      if (guild !== this.selectedServerId) return;
      this.moderationAccess = structuredClone(response);
      this.staff = structuredClone(response.staffRoles);
      this.collaborativeDraft = structuredClone(response.collaborativeModeration);
      this.collaborativeBaseline = JSON.stringify(response.collaborativeModeration);
    });
    await this.persistUnified('Moderação e acesso', actions);
  }

  private async saveLogsTab(): Promise<void> {
    const guild = this.selectedServerId;
    const pending = this.orderedLogs.filter(log => this.isLogDirty(log)).map(log => ({
      type: log.type, enabled: this.logDrafts[log.type].enabled, targetId: this.logDrafts[log.type].targetId
    }));
    if (pending.some(log => log.enabled && !log.targetId)) return;
    await this.persistUnified('Logs', pending.map(log => async () => {
      const response = await firstValueFrom(this.managedServersService.updateLog(guild, log.type, {
        enabled: log.enabled, targetId: log.targetId
      }));
      if (guild !== this.selectedServerId) return;
      const saved = response.logs.find(item => item.type === log.type);
      if (saved) {
        this.logs = response;
        this.logDrafts[log.type] = {
          enabled: saved.enabled, targetId: saved.target?.id ?? null,
          saving: false, testing: false, error: ''
        };
      }
    }));
  }

  private portariaEntrySnapshot(config: PortariaConfig): string {
    return JSON.stringify(PORTARIA_ENTRY_FIELDS.map(field => config[field]));
  }
  private portariaFormSnapshot(state: PortariaState): string {
    return JSON.stringify([state.config.formularioPortariaAtivo, state.questions]);
  }
  private portariaResultSnapshot(state: PortariaState): string {
    const flow = state.selectedFlow;
    return JSON.stringify(flow ? [
      flow.id, flow.targetChannelId, flow.approvedTargetChannelId ?? null,
      flow.rejectedTargetChannelId ?? null, flow.rejectionFeedbackEnabled
    ] : null);
  }
  get portariaEnabledDirty(): boolean {
    return !!this.portaria && !!this.portariaBaseline
      && this.portaria.config.enabled !== this.portariaBaseline.config.enabled;
  }
  get portariaEntryDirty(): boolean {
    return !!this.portaria && !!this.portariaBaseline
      && this.portariaEntrySnapshot(this.portaria.config) !== this.portariaEntrySnapshot(this.portariaBaseline.config);
  }
  get portariaFormDirty(): boolean {
    return !!this.portaria && !!this.portariaBaseline && !!this.selectedFlow
      && this.portariaFormSnapshot(this.portaria) !== this.portariaFormSnapshot(this.portariaBaseline);
  }
  get portariaResultDirty(): boolean {
    return !!this.portaria && !!this.portariaBaseline && !!this.selectedFlow
      && this.portariaResultSnapshot(this.portaria) !== this.portariaResultSnapshot(this.portariaBaseline);
  }

  private async savePortariaTab(): Promise<void> {
    if (!this.portaria || !this.portariaBaseline || !this.portaria.configured) return;
    const guild = this.selectedServerId;
    const draft = structuredClone(this.portaria);
    const roleIds = structuredClone(this.portariaRoleDraft);
    const actions: Array<() => Promise<void>> = [];
    if (this.portariaRolesDirty) actions.push(async () => {
      const previousVisitor = this.portariaRoleIds(this.portariaBaseline!.config).visitanteRoleId;
      const response = await firstValueFrom(this.managedServersService.updatePortariaRoles(guild, roleIds));
      if (guild !== this.selectedServerId || !this.portaria || !this.portariaBaseline) return;
      const fields = this.portariaRoleIds(response);
      Object.assign(this.portaria.config, fields);
      Object.assign(this.portariaBaseline.config, fields);
      this.portariaRoleDraft = fields;
      const removedVisitor = previousVisitor && previousVisitor !== fields.visitanteRoleId ? previousVisitor : undefined;
      this.visitorAutoJoinCleanupRoleId = removedVisitor;
      this.refreshAutoJoinRoles(removedVisitor);
    });
    if (this.portariaEntryDirty) actions.push(async () => {
      // The existing /portaria/entry endpoint also persists all four role IDs.
      // Combine the latest roles staged in this click so Entry never undoes the
      // preceding /portaria/roles write.
      const entryRequest: PortariaConfig = {
        ...draft.config,
        visitanteRoleId: roleIds.visitanteRoleId ?? undefined,
        acessoProvisorioRoleId: roleIds.acessoProvisorioRoleId ?? undefined,
        maior18RoleId: roleIds.maior18RoleId ?? undefined,
        menor18RoleId: roleIds.menor18RoleId ?? undefined
      };
      const response = await firstValueFrom(this.managedServersService.updatePortariaEntry(
        guild, entryRequest, draft.selectedFlow?.id
      ));
      if (guild !== this.selectedServerId || !this.portaria || !this.portariaBaseline) return;
      const saved = Object.fromEntries(PORTARIA_ENTRY_FIELDS.map(field => [field, response.config[field]]));
      Object.assign(this.portaria.config, saved);
      Object.assign(this.portariaBaseline.config, saved);
    });
    if (this.portariaApprovalWelcomeDirty) actions.push(async () => {
      const config = draft.config;
      if (this.approvalWelcomeInvalid) throw new Error('Boas-vindas ao ser aprovado: escolha um canal e escreva a mensagem (até 1500 caracteres).');
      const response = await firstValueFrom(this.managedServersService.updatePortariaApprovalWelcome(guild, {
        enabled: !!config.boasVindasAprovacaoAtiva,
        channelId: config.boasVindasAprovacaoCanalId || null,
        message: (config.boasVindasAprovacaoMensagem ?? '').trim() || null
      }, draft.selectedFlow?.id));
      if (guild !== this.selectedServerId || !this.portaria || !this.portariaBaseline) return;
      const saved = {
        boasVindasAprovacaoAtiva: response.config.boasVindasAprovacaoAtiva,
        boasVindasAprovacaoCanalId: response.config.boasVindasAprovacaoCanalId ?? null,
        boasVindasAprovacaoMensagem: response.config.boasVindasAprovacaoMensagem ?? null
      };
      Object.assign(this.portaria.config, saved);
      Object.assign(this.portariaBaseline.config, saved);
    });
    if (this.portariaFormDirty && draft.selectedFlow) actions.push(async () => {
      const response = await firstValueFrom(this.managedServersService.updatePortariaForm(
        guild, draft.selectedFlow!.id, draft.config.formularioPortariaAtivo, draft.questions
      ));
      if (guild !== this.selectedServerId || !this.portaria || !this.portariaBaseline) return;
      this.portaria.config.formularioPortariaAtivo = response.config.formularioPortariaAtivo;
      this.portariaBaseline.config.formularioPortariaAtivo = response.config.formularioPortariaAtivo;
      this.portaria.questions = structuredClone(response.questions);
      this.portariaBaseline.questions = structuredClone(response.questions);
    });
    if (this.portariaResultDirty && draft.selectedFlow) actions.push(async () => {
      const response = await firstValueFrom(this.managedServersService.updatePortariaResult(
        guild, draft.selectedFlow!.id, draft.selectedFlow!
      ));
      if (guild !== this.selectedServerId || !this.portaria || !this.portariaBaseline) return;
      if (response.selectedFlow) {
        this.portaria.selectedFlow = structuredClone(response.selectedFlow);
        this.portariaBaseline.selectedFlow = structuredClone(response.selectedFlow);
      }
    });
    if (this.clarificationPanel?.dirty) actions.push(async () => {
      await this.clarificationPanel?.savePending();
    });
    // Enable last, after validating and persisting roles, entry rules and form.
    if (this.portariaEnabledDirty) actions.push(async () => {
      const response = await firstValueFrom(this.managedServersService.updatePortariaEnabled(guild, draft.config.enabled));
      if (guild !== this.selectedServerId || !this.portaria || !this.portariaBaseline) return;
      this.portaria.config.enabled = response.config.enabled;
      this.portariaBaseline.config.enabled = response.config.enabled;
      this.bypassPortariaEnabled = response.config.enabled;
      this.portariaBypasses = this.portariaBypasses.map(bypass => ({
        ...bypass, effective: response.config.enabled && bypass.active && !bypass.expired
      }));
    });
    await this.persistUnified('Portaria', actions);
  }

  get activeLogsCount(): number { return (this.logs?.logs ?? []).filter(log => log.enabled).length; }
  get logsHaveProblems(): boolean { return (this.logs?.logs ?? []).some(log => !!log.target && (log.target.missing || log.target.writable === false)); }
  get protectionStatus(): 'complete' | 'partial' | 'limited' | 'unknown' {
    const capabilities = this.resources?.botCapabilities;
    if (capabilities?.hasAdministrator == null || capabilities.roleHierarchyOk == null) return 'unknown';
    return capabilities.hasAdministrator && capabilities.roleHierarchyOk ? 'complete' : capabilities.hasAdministrator ? 'partial' : 'limited';
  }
  requestOverviewSection(section: ServerSection): void { this.requestNavigation(this.selectedServerId, section); }

  /** "Primeiros passos" on the overview: computed from what is already loaded; same steps as the welcome DM. */
  get firstSteps(): { id: string; label: string; hint: string; done: boolean; section: ServerSection }[] {
    return [
      { id: 'permissions', label: 'Permissões do Coddy', hint: 'Administrador e cargo acima dos outros', done: this.protectionStatus === 'complete', section: 'overview' },
      { id: 'staff', label: 'Cargos da equipe', hint: 'Quem modera o servidor', done: (this.staff?.roleIds?.length ?? 0) > 0, section: 'moderation-access' },
      { id: 'logs', label: 'Logs do servidor', hint: 'Registro de entradas, saídas e mensagens', done: this.activeLogsCount > 0, section: 'logs' },
      { id: 'portaria', label: 'Portaria', hint: 'Opcional: aprovar novos membros', done: !!this.portaria?.configured, section: 'portaria' }
    ];
  }
  get firstStepsDone(): number { return this.firstSteps.filter(step => step.done).length; }
  get showFirstSteps(): boolean {
    if (!this.selectedServerId || !this.logs || this.firstStepsDone === this.firstSteps.length) return false;
    try { return localStorage.getItem('coddy-first-steps-hidden:' + this.selectedServerId) !== '1'; } catch { return true; }
  }
  hideFirstSteps(): void {
    try { localStorage.setItem('coddy-first-steps-hidden:' + this.selectedServerId, '1'); } catch { /* storage unavailable */ }
  }
  continueEditing(): void { this.pendingNavigation = undefined; }
  discardAndNavigate(): void {
    if (this.unifiedSaving || this.mutationInFlight || this.channelCopyApplying || this.bumpMutationInFlight || this.xpSaving || this.levelsSaving || this.aiSaving || this.vipSaving || this.economySaving || this.automationsSaving || this.rafflesSaving || this.formsSaving || this.webhooksSaving || this.backupSaving || this.themeSaving || this.partnerDiscordSaving) return;
    const target = this.pendingNavigation;
    this.pendingNavigation = undefined;
    if (!target) return;
    this.staffRoleDraft = [...this.persistedStaffRoleIds];
    this.clarificationPanel?.discard();
    if (this.moderationAccess) {
      this.collaborativeDraft = structuredClone(this.moderationAccess.collaborativeModeration);
      this.collaborativeBaseline = JSON.stringify(this.moderationAccess.collaborativeModeration);
    }
    this.resetBypassDraft();
    this.backupDirty = false;
    this.themeDirty = false;
    if (this.portariaBaseline) this.portariaRoleDraft = this.portariaRoleIds(this.portariaBaseline.config);
    this.portaria = this.portariaBaseline ? structuredClone(this.portariaBaseline) : undefined;
    if (this.serverChannels) this.applyServerChannels(this.serverChannels);
    if (this.bumpPersisted) this.bumpDraft = structuredClone(this.bumpPersisted);
    this.restoreDraftBaselines();
    if (this.publicationDraftDirty) this.resetPublicationDraft();
    for (const log of this.logs?.logs ?? []) this.logDrafts[log.type] = { enabled: log.enabled, targetId: log.target?.id ?? null, saving: false, testing: false, error: '' };
    if (target.kind === 'flow') this.loadConfiguration(target.flowId);
    else if (target.kind === 'tool') {
      this.openToolTab(target.tab);
    }
    else this.navigateTo(target.guildId, target.section);
  }
  private prepareConfirmation(title: string, summary: string, request: GuildOperationRequest): void { if (!this.mutationInFlight) this.pendingConfirmation = { title, summary, request: structuredClone(request) }; }
  private operationDetails(result: GuildOperationResult): string[] {
    const item = (label: string, values: { key?: string; id: string }[]) => values.map(value => `${label}: ${value.key || value.id}`);
    return [...item('Criado', result.created), ...item('Reutilizado', result.reused), ...item('Atualizado', result.updated), ...(result.warnings || [])];
  }
  private applyCreatedResource(request: GuildOperationRequest, result: GuildOperationResult): void {
    const resource = result.resources;
    if (!resource) return;
    if (request.operation === 'portaria-create-role' && resource.roleId) {
      if (request.rolePurpose === 'visitor') this.manualVisitorRoleId = resource.roleId;
      const roleField = request.rolePurpose === 'visitor' ? 'visitanteRoleId'
        : request.rolePurpose === 'provisional' ? 'acessoProvisorioRoleId'
        : request.rolePurpose === 'minor' ? 'menor18RoleId' : 'maior18RoleId';
      this.portariaRoleDraft[roleField] = resource.roleId;
      if (this.portaria) this.portaria.config[roleField] = resource.roleId;
      if (this.portariaBaseline) this.portariaBaseline.config[roleField] = resource.roleId;
    }
    if (request.operation === 'portaria-create-channel' && resource.channelId && !this.portaria?.configured) {
      if (request.channelPurpose === 'entry') this.manualWelcomeChannelId = resource.channelId;
      if (request.channelPurpose === 'target') this.manualTargetChannelId = resource.channelId;
      if (request.channelPurpose === 'approved') this.manualApprovedChannelId = resource.channelId;
      if (request.channelPurpose === 'rejected') this.manualRejectedChannelId = resource.channelId;
    }
  }
  refreshResources(): void {
    const guildId = this.selectedServerId;
    this.managedServersService.getResources(guildId).subscribe({
      next: resources => { if (guildId === this.selectedServerId) this.resources = resources; }
    });
  }
  private refreshAutoJoinRoles(cleanupCandidate?: string): void {
    const guildId = this.selectedServerId;
    this.managedServersService.getAutoJoinRoles(guildId).subscribe({
      next: state => {
        if (guildId !== this.selectedServerId) return;
        this.autoJoinRoles = state;
        if (cleanupCandidate) this.visitorAutoJoinCleanupRoleId = state.roles.some(role => role.id === cleanupCandidate) ? cleanupCandidate : undefined;
      },
      error: () => { if (guildId === this.selectedServerId && cleanupCandidate) this.visitorAutoJoinCleanupRoleId = cleanupCandidate; }
    });
  }
  roleName(roleId: string): string { return this.resources?.roles.find(role => role.id === roleId)?.name || `Cargo ${roleId}`; }
  get normalizedPrivateCategoryName(): string { return this.privateCategoryName.trim() || 'Área privada'; }
  get normalizedPrivateChannelNames(): string[] { const values = this.privateChannelNames.split(',').map(name => name.trim()).filter(Boolean); return values.length ? values : ['privado']; }
  private get existingResources(): { id: string; name: string; type: string }[] {
    const resources = [
      ...(this.resources?.categories ?? []).map(category => ({ ...category, type: 'category' })),
      ...(this.resources?.channels ?? []).map(channel => ({ id: channel.id, name: channel.name, type: channel.type }))
    ];
    return [...new Map(resources.map(resource => [resource.id, resource])).values()];
  }
  private structurePreview(type: string, roles: { name: string }[], categoryName: string, channels: string[], permissionChanges: PermissionChange[], warnings: string[], affectedExistingResources: { id: string; name: string; type: string }[] = []): StructurePreview {
    return { type, creates: { roles, categories: [{ name: categoryName }], channels: channels.map(name => ({ name, type: 'text', categoryName })) }, permissionChanges, affectedExistingResources, warnings, requiredBotPermissions: ['MANAGE_CHANNELS', 'MANAGE_ROLES'], botCapabilities: this.resources?.botCapabilities ?? { canManageChannels: false, canManageRoles: false, canApply: false, missingPermissions: [] } };
  }
  private selectedRolesWarning(ids: string[]): string[] { return this.orderedRoles.filter(role => ids.includes(role.id) && !role.editableByBot).map(role => `O cargo ${role.name} está acima do cargo do Coddy ou não pode ser editado.`); }
  private sameRoleIdSet(first: string[], second: string[]): boolean {
    const firstSet = new Set(first);
    const secondSet = new Set(second);
    return firstSet.size === secondSet.size && [...firstSet].every(roleId => secondSet.has(roleId));
  }
  private clearConfiguration(): void {
    this.portariaPane = 'geral';
    this.levelPane = 'ganho';
    this.bypassFormOpen = false;
    this.roleToolPolling?.unsubscribe();
    this.roleToolPolling = undefined;
    this.bulkRoleId = '';
    this.bulkRolePreview = null;
    this.migrationSourceRoleId = '';
    this.migrationTargetRoleId = '';
    this.migrationPreview = null;
    this.migrationConfirmed = false;
    this.bulkRoleConfirmed = false;
    this.recoveryChannelId = '';
    this.recoverySourceBot = 'Dyno';
    this.recoveryScan = null;
    this.recoveryRoleKey = '';
    this.recoveryTargetRoleId = '';
    this.recoveryConfirmed = false;
    this.roleToolBusy = false;
    this.roleToolOperation = null;
    this.roleToolHistory = [];
    this.roleToolError = '';
    this.clearRequestKey();
    this.resources = undefined; this.staff = undefined; this.moderationAccess = undefined; this.collaborativeDraft = undefined; this.collaborativeBaseline = undefined; this.portariaBypasses = []; this.bypassPortariaEnabled = true; this.bypassesLoading = false; this.bypassesError = ''; this.resetBypassDraft(); this.portaria = undefined; this.portariaBaseline = undefined; this.portariaWizardBaseline = undefined; this.privateAreaBaseline = undefined; this.autoJoinRoles = undefined; this.serverChannels = undefined; this.channelsBaseline = undefined; this.bumpPersisted = undefined; this.bumpDraft = undefined; this.bumpSaveState = { processing: 'idle', warning: 'idle', individual: 'idle', monthly: 'idle' }; this.bumpSaveError = {}; this.logs = undefined; this.logDrafts = {}; this.logsError = ''; this.autoJoinRoleId = ''; this.staffRoleDraft = []; this.portariaRoleDraft = { visitanteRoleId: null, acessoProvisorioRoleId: null, maior18RoleId: null, menor18RoleId: null }; this.resetPublicationDraft(); this.visitorAutoJoinCleanupRoleId = undefined;
    this.channelCopyRequestGeneration++;
    this.channelCopySourceId = '';
    this.channelCopyTargetId = '';
    this.channelCopyPreview = null;
    this.channelCopyResult = null;
    this.channelCopyBusy = false;
    this.channelCopyApplying = false;
    this.channelCopyConfirmed = false;
    this.channelCopyError = '';
    this.configurationLoading = false;
    this.configurationError = '';
    this.unifiedSaving = false; this.unifiedSaveError = ''; this.unifiedSaveMessage = '';
    this.antiSpamDirty = false; this.moderationPane = 'staff';
    this.xpDirty = false; this.xpSaving = false; this.levelsDirty = false; this.levelsSaving = false; this.aiDirty = false; this.aiSaving = false; this.vipDirty = false; this.vipSaving = false; this.economyDirty = false; this.economySaving = false; this.automationsDirty = false; this.automationsSaving = false; this.rafflesDirty = false; this.rafflesSaving = false; this.formsDirty = false; this.formsSaving = false; this.webhooksDirty = false; this.webhooksSaving = false; this.backupDirty = false; this.backupSaving = false; this.themeDirty = false; this.themeSaving = false; this.partnerDiscordDirty = false; this.partnerDiscordSaving = false;
    this.mutationInFlight = false; this.saveState = 'idle'; this.saveError = ''; this.lastSave = undefined;
  }
  private resolveRoute(): void {
    if (this.isLoading) return;
    const guildId = this.route.snapshot.paramMap.get('guildId');
    const requestedSection = this.route.snapshot.paramMap.get('section');
    if (!guildId) {
      this.invalidGuild = false;
      if (this.servers.length) this.navigateTo(this.servers[0].guildId, 'overview', true);
      return;
    }
    const server = this.servers.find(item => item.guildId === guildId);
    if (!server) { this.invalidGuild = true; this.selectedServerId = ''; this.clearConfiguration(); return; }
    this.invalidGuild = false;
    // Deep links created before Ferramentas existed must keep working.
    if (requestedSection === 'private-area') {
      this.navigateTo(guildId, 'tools', true);
      return;
    }
    // Links sent by the Coddy still point to the sections that became tabs of Cargos.
    if (requestedSection === 'cargos-automaticos' || requestedSection === 'cargos-temporarios') {
      this.requestedRolePane = requestedSection === 'cargos-temporarios' ? 'temporarios' : 'entrada';
      this.navigateTo(guildId, 'cargos', true);
      return;
    }
    const section = this.sections.some(item => item.id === requestedSection) ? requestedSection as ServerSection : 'overview';
    if (!requestedSection || section !== requestedSection) { this.navigateTo(guildId, section, true); return; }
    const changedGuild = this.selectedServerId !== guildId;
    const changedSection = this.activeSection !== section;
    this.selectedServerId = guildId; this.activeSection = section;
    if (section === 'tools' && (changedGuild || changedSection)) {
      this.activeToolTab = 'private-area';
    }
    if (section === 'cargos' && (changedGuild || changedSection)) {
      this.rolePane = this.requestedRolePane ?? 'entrada';
      this.activeToolTab = 'bulk-roles';
    }
    this.requestedRolePane = undefined;
    if (changedGuild) {
      this.clearConfiguration();
      if (section !== 'backups' && section !== 'themes') {
        this.loadConfiguration();
        this.loadLogs();
        if (section === 'portaria') this.loadPortariaBypasses();
      }
    } else if (changedSection && section !== 'backups' && section !== 'themes' && !this.resources) {
      this.loadConfiguration();
      this.loadLogs();
      if (section === 'portaria') this.loadPortariaBypasses();
    } else if (changedSection && section === 'cargos') {
      this.refreshAutoJoinRoles();
    }
    if (!changedGuild && changedSection && this.resources && section === 'logs') this.loadLogs();
    if (!changedGuild && changedSection && this.resources && section === 'portaria') this.loadPortariaBypasses();
  }
  backToServers(): void {
    this.invalidGuild = false;
    if (this.servers.length) { this.navigateTo(this.servers[0].guildId, 'overview'); return; }
    const communityId = this.communityContext.snapshot.activeCommunity?.communityId ?? null;
    this.router.navigate(this.serverRoutes.serverList(communityId));
  }
  private requestNavigation(guildId: string, section: ServerSection): void {
    if (this.unifiedSaving || this.partnerDiscordSaving || this.mutationInFlight || this.channelCopyApplying || this.bumpMutationInFlight || this.xpSaving || this.levelsSaving || this.aiSaving || this.vipSaving || this.economySaving || this.automationsSaving || this.rafflesSaving || this.formsSaving || this.webhooksSaving || this.backupSaving || this.themeSaving || (guildId === this.selectedServerId && section === this.activeSection)) return;
    if (this.hasUnsavedChanges()) { this.pendingNavigation = { kind: 'route', guildId, section }; return; }
    this.navigateTo(guildId, section);
  }
  private requestFlowChange(flowId: number): void {
    if (this.unifiedSaving || this.partnerDiscordSaving || this.mutationInFlight || this.bumpMutationInFlight || this.xpSaving || this.levelsSaving || this.aiSaving || this.vipSaving || this.economySaving || this.automationsSaving || this.rafflesSaving || this.formsSaving || this.webhooksSaving || this.backupSaving || this.themeSaving || flowId === this.selectedFlow?.id) return;
    if (this.hasUnsavedChanges()) { this.pendingNavigation = { kind: 'flow', flowId }; return; }
    this.loadConfiguration(flowId);
  }
  private applyPersistedPortariaState(value: PortariaState): void {
    this.portaria = structuredClone(value);
    this.portariaBaseline = structuredClone(value);
    this.bypassPortariaEnabled = value.config.enabled;
  }
  private portariaWizardSnapshot(): string { return JSON.stringify(this.portariaWizardDraft()); }
  private portariaWizardDraft(): PortariaWizardDraft { return { newFlowName: this.newFlowName, newFlowTargetChannelId: this.newFlowTargetChannelId, isolateVisitors: this.isolateVisitors, visitorRoleName: this.visitorRoleName, portariaCategoryName: this.portariaCategoryName, portariaStaffRoleIds: [...this.portariaStaffRoleIds], portariaCreationMode: this.portariaCreationMode, createApproved: this.createApproved, createRejected: this.createRejected, manualVisitorRoleId: this.manualVisitorRoleId, manualWelcomeChannelId: this.manualWelcomeChannelId, manualTargetChannelId: this.manualTargetChannelId, manualApprovedChannelId: this.manualApprovedChannelId, manualRejectedChannelId: this.manualRejectedChannelId }; }
  private privateAreaSnapshot(): string { return JSON.stringify({ privateCategoryName: this.privateCategoryName, privateChannelNames: this.privateChannelNames, privateAllowedRoleIds: this.privateAllowedRoleIds }); }
  private channelsSnapshot(): string { return JSON.stringify({ birthdayChannelId: this.birthdayChannelId }); }
  private applyServerChannels(value: ServerChannelsConfig): void { this.serverChannels = value; this.birthdayChannelId = value.birthdayChannelId; this.channelsBaseline = this.channelsSnapshot(); }
  private applyBump(value: BumpConfigResponse): void {
    this.bumpPersisted = structuredClone(value);
    this.bumpDraft = structuredClone(value);
  }
  private saveBumpCard<T>(card: BumpCard, submitted: T, request: () => Observable<BumpConfigResponse>): void {
    if (this.bumpMutationInFlight) return;
    const guildId = this.selectedServerId;
    const submittedSnapshot = JSON.stringify(submitted);
    this.bumpSaveState[card] = 'saving'; delete this.bumpSaveError[card];
    request().subscribe({
      next: response => {
        if (guildId !== this.selectedServerId || !this.bumpDraft) return;
        const currentSnapshot = this.bumpCardSnapshot(this.bumpDraft, card);
        const dirtyCards = new Map((['processing', 'warning', 'individual', 'monthly'] as BumpCard[]).map(item => [item, this.isBumpCardDirty(item)]));
        this.bumpPersisted = structuredClone(response);
        for (const otherCard of ['processing', 'warning', 'individual', 'monthly'] as BumpCard[]) {
          if (otherCard !== card && !dirtyCards.get(otherCard)) this.replaceBumpCard(this.bumpDraft, response, otherCard);
        }
        if (currentSnapshot === submittedSnapshot) this.replaceBumpCard(this.bumpDraft, response, card);
        this.bumpSaveState[card] = 'saved';
      },
      error: error => {
        if (guildId !== this.selectedServerId) return;
        this.bumpSaveState[card] = 'error';
        this.bumpSaveError[card] = error?.error?.message || 'Não foi possível salvar. Seu rascunho foi mantido.';
      }
    });
  }
  private replaceBumpCard(target: BumpConfigResponse, source: BumpConfigResponse, card: BumpCard): void {
    if (card === 'processing') target.processing = structuredClone(source.processing);
    if (card === 'warning') target.warning = structuredClone(source.warning);
    if (card === 'individual') target.individualReward = structuredClone(source.individualReward);
    if (card === 'monthly') target.monthlyRanking = structuredClone(source.monthlyRanking);
    target.operational = structuredClone(source.operational);
  }
  private bumpCardSnapshot(value: BumpConfigResponse, card: BumpCard): string {
    if (card === 'processing') return JSON.stringify(value.processing);
    if (card === 'warning') return JSON.stringify({
      enabled: value.warning.enabled,
      targetChannelId: value.warning.targetChannelId,
      messages: value.warning.messages
    });
    if (card === 'individual') return JSON.stringify(value.individualReward);
    return JSON.stringify({ ...value.monthlyRanking, rewards: [...value.monthlyRanking.rewards].sort((a, b) => a.position - b.position) });
  }
  private warningMessages(values: string[]): string[] { return values.map(message => message.trim()).filter(Boolean); }
  private captureDraftBaselines(): void { this.portariaWizardBaseline = structuredClone(this.portariaWizardDraft()); this.privateAreaBaseline = structuredClone({ privateCategoryName: this.privateCategoryName, privateChannelNames: this.privateChannelNames, privateAllowedRoleIds: this.privateAllowedRoleIds }); this.channelsBaseline = this.channelsSnapshot(); }
  private restoreDraftBaselines(): void {
    if (this.portariaWizardBaseline) Object.assign(this, structuredClone(this.portariaWizardBaseline));
    if (this.privateAreaBaseline) Object.assign(this, structuredClone(this.privateAreaBaseline));
  }
  private portariaSnapshot(portaria: PortariaState): string {
    return JSON.stringify({ config: portaria.config, selectedFlow: portaria.selectedFlow, questions: portaria.questions });
  }
  private navigateTo(guildId: string, section: ServerSection, replaceUrl = false): void {
    const communityId = this.communityContext.snapshot.activeCommunity?.communityId;
    if (communityId == null) return;
    this.router.navigate(this.serverRoutes.section(communityId, guildId, section), { replaceUrl });
  }
}
