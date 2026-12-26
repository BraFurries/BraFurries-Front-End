import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output, SimpleChanges } from '@angular/core';
import { Subscription, startWith, interval, switchMap, takeWhile } from 'rxjs';

import {
  GuildResources, GuildRole, ManagedServersService, RoleCloneIssue, RoleClonePreview, RoleToolOperation
} from '../../../core/services/managed-servers.service';

const POLL_INTERVAL_MS = 2000;

const ISSUE_REASONS: Record<string, string> = {
  NO_CHANNEL_ACCESS: 'o Coddy não vê ou não gerencia permissões ali',
  MISSING_PERMISSION: 'falta permissão ao Coddy',
  EXEMPT_LIMIT: 'a regra já tem o máximo de 20 cargos isentos',
  ANTISPAM_LIMIT: 'já há 50 cargos nas exceções, o máximo',
  NOT_SAVED: 'não foi possível salvar a exceção',
  DISCORD_REFUSED: 'o Discord recusou'
};

const ERROR_MESSAGES: Record<string, string> = {
  CLONE_PREVIEW_CHANGED: 'Algo mudou no servidor desde a prévia. Gere uma nova e tente de novo.',
  BOT_MISSING_PERMISSIONS: 'O Coddy não tem todas as permissões do cargo de origem.',
  ROLE_LIMIT: 'O servidor já tem o máximo de cargos permitido pelo Discord.',
  role_above_bot: 'Um dos cargos está acima do cargo do Coddy.',
  role_above_actor: 'Um dos cargos está acima do seu maior cargo.'
};

/** Names shown by Discord in Portuguese; anything else falls back to the raw name. */
const PERMISSION_LABELS: Record<string, string> = {
  administrator: 'Administrador', manage_guild: 'Gerenciar servidor', manage_channels: 'Gerenciar canais',
  manage_messages: 'Gerenciar mensagens', manage_webhooks: 'Gerenciar webhooks', manage_threads: 'Gerenciar tópicos',
  manage_nicknames: 'Gerenciar apelidos', manage_events: 'Gerenciar eventos', manage_expressions: 'Gerenciar expressões',
  view_audit_log: 'Ver registro de auditoria', view_guild_insights: 'Ver análises do servidor',
  kick_members: 'Expulsar membros', ban_members: 'Banir membros', moderate_members: 'Colocar membros de castigo',
  mention_everyone: 'Mencionar @everyone, @here e todos os cargos', mute_members: 'Silenciar membros',
  deafen_members: 'Ensurdecer membros', move_members: 'Mover membros', priority_speaker: 'Voz prioritária'
};

/** Copies settings, channel permissions and AutoMod exemptions from one role to another. */
@Component({
  selector: 'app-role-clone-panel',
  standalone: false,
  templateUrl: './role-clone-panel.component.html',
  styleUrl: './automation-shared.scss'
})
export class RoleClonePanelComponent implements OnChanges, OnDestroy {
  @Input() guildId = '';
  @Input() resources?: GuildResources;
  /** A role was created or changed, so role lists elsewhere are out of date. */
  @Output() readonly cloned = new EventEmitter<void>();

  sourceRoleId = '';
  destination: 'new' | 'existing' = 'new';
  newRoleName = '';
  targetRoleId = '';
  preview: RoleClonePreview | null = null;
  confirmed = false;
  busy = false;
  errorMessage = '';
  operation: RoleToolOperation | null = null;
  private requestKey = '';
  private request?: Subscription;
  private polling?: Subscription;

  constructor(private readonly service: ManagedServersService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['guildId'] || !this.guildId) return;
    this.stop();
    this.sourceRoleId = this.targetRoleId = this.newRoleName = '';
    this.operation = null;
    this.busy = false;
    this.invalidate();
    // Picks a running clone back up after a reload; the tool itself reports real failures.
    this.request = this.service.listRoleToolOperations(this.guildId).subscribe({
      next: operations => {
        const running = operations.find(item => item.type === 'ROLE_CLONE' && this.isActive(item));
        if (running) this.watch(running);
      },
      error: () => undefined
    });
  }

  ngOnDestroy(): void {
    this.stop();
  }

  get sourceRoles(): GuildRole[] {
    return [...(this.resources?.roles ?? [])].sort((a, b) => b.position - a.position);
  }

  get targetRoles(): GuildRole[] {
    return this.sourceRoles.filter(role => role.editableByBot && !role.managed && role.id !== this.sourceRoleId);
  }

  get running(): boolean {
    return !!this.operation && this.isActive(this.operation);
  }

  get canPreview(): boolean {
    const destination = this.destination === 'new' ? this.newRoleName.trim() : this.targetRoleId;
    return !!this.sourceRoleId && !!destination && !this.busy && !this.running;
  }

  get canStart(): boolean {
    return !!this.preview && !this.preview.blockers.length && !this.busy && !this.running
      && (this.destination === 'new' || this.confirmed);
  }

  get missingPermissionNames(): string {
    return (this.preview?.missingPermissions ?? [])
      .map(name => PERMISSION_LABELS[name] ?? name.replaceAll('_', ' ')).join(', ');
  }

  get removals(): number {
    return [...(this.preview?.channels ?? []), ...(this.preview?.automodRules ?? [])]
      .filter(change => change.action === 'REMOVE').length + (this.preview?.antispam === 'REMOVE' ? 1 : 0);
  }

  selectSource(): void {
    const role = this.sourceRoles.find(item => item.id === this.sourceRoleId);
    if (role) this.newRoleName = `${role.name} (cópia)`.slice(0, 100);
    if (this.targetRoleId === this.sourceRoleId) this.targetRoleId = '';
    this.invalidate();
  }

  invalidate(): void {
    this.preview = null;
    this.confirmed = false;
    this.errorMessage = '';
  }

  loadPreview(): void {
    if (!this.canPreview) return;
    this.invalidate();
    this.operation = null;
    this.busy = true;
    this.request?.unsubscribe();
    this.request = this.service.previewRoleClone(this.guildId, this.sourceRoleId, this.chosenTarget).subscribe({
      next: preview => {
        this.busy = false;
        this.preview = preview;
        this.requestKey = crypto.randomUUID();
      },
      error: error => this.fail(error)
    });
  }

  start(): void {
    if (!this.preview || !this.canStart) return;
    this.busy = true;
    this.errorMessage = '';
    this.request?.unsubscribe();
    this.request = this.service.startRoleClone(this.guildId, {
      sourceRoleId: this.sourceRoleId,
      targetRoleId: this.chosenTarget,
      newRoleName: this.destination === 'new' ? this.newRoleName.trim() : null,
      fingerprint: this.preview.fingerprint
    }, this.requestKey).subscribe({
      next: operation => {
        this.busy = false;
        this.invalidate();
        this.watch(operation);
      },
      error: error => {
        // The preview may be stale: the same key must not be reused with another one.
        if (error?.status === 409) this.preview = null;
        this.fail(error);
      }
    });
  }

  issueText(issue: RoleCloneIssue): string {
    const subject = {
      CHANNEL: `Canal ${issue.name}`,
      AUTOMOD: issue.name ? `Regra do AutoMod “${issue.name}”` : 'Regras do AutoMod',
      ANTISPAM: 'Anti-spam do Coddy',
      ROLE: 'Permissões e aparência do cargo',
      ICON: 'Ícone do cargo',
      POSITION: 'Posição do cargo na lista'
    }[issue.kind];
    return `${subject}: ${ISSUE_REASONS[issue.reason] ?? 'não foi possível copiar'}`;
  }

  get resultTitle(): string {
    switch (this.operation?.status) {
      case 'SUCCEEDED': return 'Cargo clonado';
      case 'PARTIAL': return 'Cargo clonado em parte';
      case 'CANCELLED': return 'Clonagem cancelada';
      default: return 'Não foi possível clonar o cargo';
    }
  }

  get resultError(): string {
    const code = this.operation?.errorCode;
    if (!code) return '';
    return ERROR_MESSAGES[code] ?? `A clonagem foi interrompida (${code}). Confira o cargo antes de tentar de novo.`;
  }

  private get chosenTarget(): string | null {
    return this.destination === 'existing' ? this.targetRoleId : null;
  }

  private watch(operation: RoleToolOperation): void {
    this.polling?.unsubscribe();
    this.operation = operation;
    if (!this.isActive(operation)) {
      this.cloned.emit();
      return;
    }
    this.polling = interval(POLL_INTERVAL_MS).pipe(
      startWith(0),
      switchMap(() => this.service.getRoleToolOperation(this.guildId, operation.id)),
      takeWhile(next => this.isActive(next), true)
    ).subscribe({
      next: next => {
        this.operation = next;
        if (!this.isActive(next)) this.cloned.emit();
      },
      error: () => {
        this.operation = null;
        this.errorMessage = 'Não foi possível acompanhar a clonagem. Ela pode continuar em segundo plano: confira em Em massa → Últimas operações.';
      }
    });
  }

  private isActive(operation: RoleToolOperation): boolean {
    return operation.status === 'PENDING' || operation.status === 'RUNNING';
  }

  private fail(error: { error?: { detail?: string; message?: string } }): void {
    this.busy = false;
    this.errorMessage = error?.error?.detail || error?.error?.message
      || 'Não foi possível continuar. Confira suas permissões e tente novamente.';
  }

  private stop(): void {
    this.request?.unsubscribe();
    this.polling?.unsubscribe();
  }
}
