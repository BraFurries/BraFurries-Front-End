import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';

import { AiConfigurationPanelComponent } from './ai-configuration-panel.component';
import { BackupManagementPanelComponent } from './backup-management-panel.component';
import { EconomyBalancesComponent } from './economy/economy-balances.component';
import { EconomyPanelComponent } from './economy/economy-panel.component';
import { EconomyStoreComponent } from './economy/economy-store.component';
import { AutomationsPanelComponent } from './automations/automations-panel.component';
import { GuildIncidentsPanelComponent } from './incidents/guild-incidents-panel.component';
import { GuildFormEditorComponent } from './guild-form-editor.component';
import { GuildFormResponsesComponent } from './guild-form-responses.component';
import { GuildFormsPanelComponent } from './guild-forms-panel.component';
import { MessageAutomationListComponent } from './message-automation-list.component';
import { MessageScheduleFormComponent } from './message-schedule-form.component';
import { MessageTemplatesComponent } from './message-templates.component';
import { OperationModalComponent } from './operation-modal.component';
import { PartnerDiscordPanelComponent } from './partner-discord-panel.component';
import { PartnerPostingComponent } from './partner-posting.component';
import { PortariaClarificationSettingsComponent } from './portaria-clarification-settings.component';
import { LevelRewardsPanelComponent } from './level-rewards-panel.component';
import { RolePanelsPanelComponent } from './role-panels-panel.component';
import { AntiSpamPanelComponent } from './anti-spam-panel.component';
import { RafflesPanelComponent } from './raffles-panel.component';
import { RoleClonePanelComponent } from './role-clone-panel.component';
import { RoleSelectionComponent } from './role-selection.component';
import { UnsavedChangesDialogComponent } from './unsaved-changes-dialog.component';
import { ServidoresComponent } from './servidores.component';
import { TemporaryRolesPanelComponent } from './temporary-roles-panel.component';
import { ThemeManagementPanelComponent } from './theme-management-panel.component';
import { ThemeScheduleCardComponent } from './theme-schedule-card.component';
import { VipConfigurationPanelComponent } from './vip-configuration-panel.component';
import { WebhookMessagePreviewComponent } from './webhook-message-preview.component';
import { WebhooksPanelComponent } from './webhooks-panel.component';
import { XpLevelingPanelComponent } from './xp-leveling-panel.component';

/**
 * Coddy server configuration screens. Shared by the BraFurries dashboard
 * (/painel/comunidades/:id/coddy) and the dedicated Coddy site
 * (coddy.brafurries.com.br). Each host app provides CODDY_SERVER_ROUTES.
 */
const COMPONENTS = [
  ServidoresComponent,
  PortariaClarificationSettingsComponent,
  TemporaryRolesPanelComponent,
  XpLevelingPanelComponent,
  AiConfigurationPanelComponent,
  VipConfigurationPanelComponent,
  BackupManagementPanelComponent,
  ThemeManagementPanelComponent,
  PartnerDiscordPanelComponent,
  PartnerPostingComponent,
  RoleSelectionComponent,
  WebhooksPanelComponent,
  WebhookMessagePreviewComponent,
  MessageTemplatesComponent,
  MessageScheduleFormComponent,
  MessageAutomationListComponent,
  ThemeScheduleCardComponent,
  OperationModalComponent,
  UnsavedChangesDialogComponent,
  LevelRewardsPanelComponent,
  RolePanelsPanelComponent,
  RoleClonePanelComponent,
  AntiSpamPanelComponent,
  RafflesPanelComponent,
  GuildFormsPanelComponent,
  GuildFormEditorComponent,
  GuildFormResponsesComponent,
  EconomyPanelComponent,
  EconomyStoreComponent,
  EconomyBalancesComponent,
  GuildIncidentsPanelComponent,
  AutomationsPanelComponent
];

@NgModule({
  declarations: COMPONENTS,
  imports: [CommonModule, FormsModule, RouterModule],
  exports: COMPONENTS
})
export class CoddyServerModule { }
