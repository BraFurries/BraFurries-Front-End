import { CommonModule } from '@angular/common';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatMenuModule } from '@angular/material/menu';

import { BaseLayoutDashboardComponent } from '../../core/components/dashboard/base-layout-dashboard/base-layout-dashboard.component';
import { DashboardRoutingModule } from './dashboard-routing.module';
import { InicioComponent } from './inicio/inicio.component';
import { PerfilComponent } from './perfil/perfil.component';
import { ServidoresComponent } from './servidores/servidores.component';
import { PortariaClarificationSettingsComponent } from './servidores/portaria-clarification-settings.component';
import { TemporaryRolesPanelComponent } from './servidores/temporary-roles-panel.component';
import { XpLevelingPanelComponent } from './servidores/xp-leveling-panel.component';
import { AiConfigurationPanelComponent } from './servidores/ai-configuration-panel.component';
import { VipConfigurationPanelComponent } from './servidores/vip-configuration-panel.component';
import { BackupManagementPanelComponent } from './servidores/backup-management-panel.component';
import { ThemeManagementPanelComponent } from './servidores/theme-management-panel.component';
import { PartnerDiscordPanelComponent } from './servidores/partner-discord-panel.component';
import { PartnerPostingComponent } from './servidores/partner-posting.component';
import { RoleSelectionComponent } from './servidores/role-selection.component';
import { OperationModalComponent } from './servidores/operation-modal.component';
import { EquipesComponent } from './equipes/equipes.component';
import { TeamOrgChartComponent } from './equipes/team-org-chart/team-org-chart.component';
import { MemberAccessComponent } from './membros/member-access/member-access.component';
import { TeamRoleDetailComponent } from './equipes/team-role-detail/team-role-detail.component';
import { MembrosComponent } from './membros/membros.component';
import { CommerceAccessComponent } from './commerce/commerce-access.component';
import { CommerceArtworkPreviewComponent } from './commerce/commerce-artwork-preview.component';
import { CommerceCatalogComponent } from './commerce/commerce-catalog.component';
import { CommerceFinanceComponent } from './commerce/commerce-finance.component';
import { DashboardNavigationComponent } from './shared/dashboard-navigation.component';
import { CommerceNavigationComponent } from './commerce/commerce-navigation.component';
import { CommerceArtistPortalComponent } from './commerce/commerce-artist-portal.component';
import { CreatorStudioComponent } from './creators/creator-studio.component';
import { CreatorProductionComponent } from './creators/creator-production.component';
import { CreatorCommissionDetailsComponent } from './creators/creator-commission-details.component';
import { CreatorStageBoardComponent } from './creators/creator-stage-board.component';
import { CreatorCalendarComponent } from './creators/creator-calendar.component';
import { CommunitiesComponent } from './communities/communities.component';
import { CommunityActivityComponent } from './community-activity/community-activity.component';
import { CommunityContextLayoutComponent } from './community-context/community-context-layout.component';
import { RecrutamentoComponent } from './recrutamento/recrutamento.component';
import { InscricoesComponent } from './inscricoes/inscricoes.component';
import { TriagemComponent } from './triagem/triagem.component';
import { RecruitmentReviewersComponent } from './recrutamento/recruitment-reviewers.component';
import { RecruitmentDecidersComponent } from './recrutamento/recruitment-deciders.component';
import { RecruitmentPendingDecisionsComponent } from './recrutamento/recruitment-pending-decisions.component';
import { RecruitmentPendingReviewsComponent } from './triagem/recruitment-pending-reviews.component';
import { RecruitmentStagePolicyComponent } from './recrutamento/recruitment-stage-policy.component';
import { RecruitmentDecisionDeskComponent } from './recrutamento/recruitment-decision-desk.component';
import { RecruitmentOwnBallotComponent } from './triagem/recruitment-own-ballot.component';
import { RecruitmentVoteTallyComponent } from './recrutamento/recruitment-vote-tally.component';
import { RecruitmentCandidateExamComponent } from './inscricoes/recruitment-candidate-exam.component';
import { RecruitmentExamPolicyComponent } from './recrutamento/recruitment-exam-policy.component';
import { RecruitmentExamReviewComponent } from './recrutamento/recruitment-exam-review.component';

@NgModule({
  declarations: [
    BaseLayoutDashboardComponent,
    InicioComponent,
    PerfilComponent,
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
    OperationModalComponent,
    EquipesComponent,
    TeamOrgChartComponent,
    TeamRoleDetailComponent,
    MemberAccessComponent,
    MembrosComponent,
    CommerceAccessComponent,
    CommerceCatalogComponent,
    CommerceFinanceComponent,
    CommerceNavigationComponent,
    DashboardNavigationComponent,
    CommerceArtistPortalComponent,
    CreatorStudioComponent,
    CreatorProductionComponent,
    CreatorCommissionDetailsComponent,
    CreatorStageBoardComponent,
    CommunityActivityComponent,
    CommunityContextLayoutComponent,
    RecrutamentoComponent,
    InscricoesComponent,
    TriagemComponent,
    RecruitmentReviewersComponent,
    RecruitmentDecidersComponent,
    RecruitmentPendingDecisionsComponent,
    RecruitmentPendingReviewsComponent,
    RecruitmentStagePolicyComponent,
    RecruitmentDecisionDeskComponent,
    RecruitmentOwnBallotComponent,
    RecruitmentVoteTallyComponent,
    RecruitmentCandidateExamComponent,
    RecruitmentExamPolicyComponent,
    RecruitmentExamReviewComponent,
    CommunitiesComponent
  ],
  imports: [
    CommerceArtworkPreviewComponent,
    CommonModule,
    FormsModule,
    MatMenuModule,
    DragDropModule,
    CreatorCalendarComponent,
    DashboardRoutingModule
  ]
})
export class DashboardModule { }
