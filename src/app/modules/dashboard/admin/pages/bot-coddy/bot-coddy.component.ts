import { Component, OnDestroy, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, takeUntil } from 'rxjs';
import { AdminService } from '../../../../../core/services/admin.service';
import {
  AdminBotStatus,
  AdminCoddyActivityType,
  AdminCoddyAvailability,
  AdminCoddyMessageGuildTarget,
  AdminCoddyPresence,
  AdminCoddyPresenceView
} from '../../../../../shared/models/api/admin/admin';

@Component({
  selector: 'app-admin-bot-coddy',
  standalone: false,
  templateUrl: './bot-coddy.component.html',
  styleUrls: []
})
export class AdminBotComponent implements OnInit, OnDestroy {
  private readonly destroyed$ = new Subject<void>();

  botStatus: AdminBotStatus | null = null;
  reachedUsers: number | null = null;
  loading = true;
  reachLoading = true;
  errorMessage = '';

  presence: AdminCoddyPresenceView | null = null;
  activityType: AdminCoddyActivityType = 'PLAYING';
  activityText = '';
  availability: AdminCoddyAvailability = 'online';
  presenceLoading = true;
  presenceSaving = false;
  presenceConfirming = false;
  presenceMessage = '';
  presenceError = '';

  destinations: AdminCoddyMessageGuildTarget[] = [];
  destinationsLoading = true;
  destinationsError = '';
  selectedGuildId = '';
  selectedChannelId = '';
  messageText = '';
  messagePreview = false;
  sending = false;
  sendBlocked = false;
  sendError = '';
  sentMessageId = '';

  constructor(private adminService: AdminService) { }

  ngOnInit(): void {
    this.loadBotStatus();
    this.loadPresence();
    this.loadMessageTargets();
  }

  ngOnDestroy(): void {
    this.destroyed$.next();
    this.destroyed$.complete();
  }

  loadBotStatus(): void {
    this.loading = true;
    this.errorMessage = '';
    this.reachedUsers = null;
    this.reachLoading = true;

    this.adminService.getOverview().pipe(takeUntil(this.destroyed$)).subscribe({
      next: overview => {
        this.reachedUsers = overview.metrics.botReachedUsers;
        this.reachLoading = false;
      },
      error: () => {
        this.reachLoading = false;
      }
    });

    this.adminService.getBotStatus().pipe(takeUntil(this.destroyed$)).subscribe({
      next: status => {
        this.botStatus = status;
        this.loading = false;
      },
      error: () => {
        this.errorMessage = 'Não foi possível carregar o status do bot.';
        this.loading = false;
      }
    });
  }

  loadPresence(): void {
    this.presenceLoading = true;
    this.presenceError = '';
    this.adminService.getBotPresence().pipe(takeUntil(this.destroyed$)).subscribe({
      next: view => {
        this.presence = view;
        const state = view.desired || view.current;
        if (state) {
          this.activityType = state.activityType;
          this.activityText = state.activityText;
          this.availability = state.availability;
        }
        this.presenceLoading = false;
      },
      error: () => {
        this.presenceError = 'Não foi possível consultar a presença do Coddy.';
        this.presenceLoading = false;
      }
    });
  }

  reviewPresence(): void {
    this.presenceMessage = '';
    this.presenceError = '';
    this.presenceConfirming = !!this.activityText.trim() && this.activityText.length <= 128;
    if (!this.presenceConfirming) {
      this.presenceError = 'Informe uma atividade de até 128 caracteres.';
    }
  }

  applyPresence(): void {
    if (!this.presenceConfirming || this.presenceSaving) return;
    this.presenceSaving = true;
    this.presenceConfirming = false;
    const payload: AdminCoddyPresence = {
      activityType: this.activityType,
      activityText: this.activityText.trim(),
      availability: this.availability
    };
    this.adminService.updateBotPresence(payload).pipe(takeUntil(this.destroyed$)).subscribe({
      next: view => {
        this.presence = view;
        this.presenceMessage = 'Presença configurada com sucesso.';
        this.presenceError = '';
        this.presenceSaving = false;
      },
      error: () => {
        this.presenceError = 'Não foi possível confirmar a aplicação. A presença desejada pode ter sido salva; atualize a página e confira antes de repetir.';
        this.presenceSaving = false;
      }
    });
  }

  loadMessageTargets(): void {
    this.destinationsLoading = true;
    this.destinationsError = '';
    this.adminService.getBotMessageTargets().pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        this.destinations = result.guilds;
        this.destinationsLoading = false;
      },
      error: (error: HttpErrorResponse) => {
        this.destinations = [];
        this.destinationsError = this.messageTargetsError(error);
        this.destinationsLoading = false;
      }
    });
  }

  private messageTargetsError(error: HttpErrorResponse): string {
    if (error.status === 0) return 'Sem conexão com a API. Verifique sua internet e tente novamente.';
    if (error.status === 401 || error.status === 403) return 'Acesso restrito a administradores globais.';
    if (error.status === 502 || error.status === 503 || error.status === 504) {
      return 'O Coddy não respondeu à consulta de canais. Se persistir, confira Logs e diagnóstico.';
    }
    return `Erro inesperado ao consultar os canais (HTTP ${error.status}).`;
  }

  readonly activityOptions: { value: AdminCoddyActivityType; label: string }[] = [
    { value: 'PLAYING', label: 'Jogando' },
    { value: 'LISTENING', label: 'Ouvindo' },
    { value: 'WATCHING', label: 'Assistindo' },
    { value: 'CUSTOM', label: 'Mensagem personalizada' }
  ];

  readonly availabilityOptions: { value: AdminCoddyAvailability; label: string }[] = [
    { value: 'online', label: 'Online' },
    { value: 'idle', label: 'Ausente' },
    { value: 'dnd', label: 'Não perturbe' },
    { value: 'invisible', label: 'Invisível' }
  ];

  activityLabel(value: string | null | undefined): string {
    if (!value) return 'Padrão';
    return this.activityOptions.find(option => option.value === value)?.label ?? value;
  }

  availabilityLabel(value: string | null | undefined): string {
    if (!value) return 'Desconhecida';
    return this.availabilityOptions.find(option => option.value === value)?.label ?? value;
  }

  availabilityDot(value: string | null | undefined): string {
    switch (value) {
      case 'online': return 'bg-green-500';
      case 'idle': return 'bg-yellow-400';
      case 'dnd': return 'bg-red-500';
      default: return 'bg-gray-400';
    }
  }

  get presenceDiverges(): boolean {
    const desired = this.presence?.desired;
    const current = this.presence?.current;
    return !!desired && !!current && (
      desired.activityType !== current.activityType
      || desired.activityText !== current.activityText
      || desired.availability !== current.availability
    );
  }

  get selectedGuild(): AdminCoddyMessageGuildTarget | undefined {
    return this.destinations.find(guild => guild.guildId === this.selectedGuildId);
  }

  get selectedChannelName(): string {
    const channel = this.selectedGuild?.channels.find(c => c.channelId === this.selectedChannelId);
    return channel ? `#${channel.name}` : 'Nenhum canal';
  }

  selectGuild(value: string): void {
    this.selectedGuildId = value;
    this.selectedChannelId = '';
    this.onMessageChanged();
  }

  selectChannel(value: string): void {
    this.selectedChannelId = value;
    this.onMessageChanged();
  }

  onMessageChanged(): void {
    this.messagePreview = false;
    this.sendBlocked = false;
    this.sendError = '';
    this.sentMessageId = '';
  }

  reviewMessage(): void {
    this.sendError = '';
    if (!this.selectedGuild || !this.selectedGuild.channels.some(c => c.channelId === this.selectedChannelId)
        || !this.messageText.trim() || this.messageText.length > 1800 || this.sendBlocked) {
      this.sendError = 'Selecione servidor, canal e escreva uma mensagem de até 1.800 caracteres.';
      return;
    }
    this.messagePreview = true;
  }

  sendMessage(): void {
    if (!this.messagePreview || this.sending || this.sendBlocked || !this.selectedGuild
        || !this.selectedGuild.channels.some(c => c.channelId === this.selectedChannelId)) return;

    // Every confirmed action gets one UUID. Never retry automatically after
    // an ambiguous Discord response: the API ledger will block replays.
    const key = crypto.randomUUID();
    const payload = {
      communityId: this.selectedGuild.communityId,
      guildId: this.selectedGuildId,
      channelId: this.selectedChannelId,
      message: this.messageText,
      requestKey: key
    };
    this.sending = true;
    this.messagePreview = false;
    this.sendBlocked = true;
    this.adminService.sendBotMessage(payload).pipe(takeUntil(this.destroyed$)).subscribe({
      next: result => {
        this.sentMessageId = result.messageId;
        this.sendError = '';
        this.sending = false;
      },
      error: (error: HttpErrorResponse) => {
        if (error.status === 403) {
          this.sendError = 'Acesso negado ou Coddy sem permissão para publicar nesse canal. Confira as permissões.';
        } else if (error.status === 400 || error.status === 404) {
          this.sendError = 'Servidor, canal ou conteúdo rejeitado. Confira o destino antes de tentar novamente.';
        } else if (error.status === 409) {
          this.sendError = 'Este envio já foi solicitado. Confira a mensagem no Discord antes de iniciar outro.';
        } else {
          this.sendError = 'Envio sem confirmação. Confira o canal no Discord antes de criar uma nova solicitação, para evitar mensagens duplicadas.';
        }
        this.sending = false;
      }
    });
  }

  formatUptime(seconds?: number): string {
    if (seconds === undefined) return '-';
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${days}d ${hours}h ${minutes}m`;
  }
}
