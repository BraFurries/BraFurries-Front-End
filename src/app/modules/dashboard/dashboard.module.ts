import { CommonModule } from '@angular/common';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatMenuModule } from '@angular/material/menu';

import { BaseLayoutDashboardComponent } from '../../core/components/dashboard/base-layout-dashboard/base-layout-dashboard.component';
import { DashboardRoutingModule } from './dashboard-routing.module';
import { CoddyServerModule } from './servidores/coddy-server.module';
import { InicioComponent } from './inicio/inicio.component';
import { PerfilComponent } from './perfil/perfil.component';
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
import { MemberSyncComponent } from './membros/member-sync/member-sync.component';
import { CommunityActivityComponent } from './community-activity/community-activity.component';
import { CommunityContextLayoutComponent } from './community-context/community-context-layout.component';
import { RecrutamentoComponent } from './recrutamento/recrutamento.component';
import { InscricoesComponent } from './inscricoes/inscricoes.component';
import { RecruitmentCandidateProgressComponent } from './inscricoes/recruitment-candidate-progress.component';
import { TriagemComponent } from './triagem/triagem.component';
import { RecruitmentReviewersComponent } from './recrutamento/recruitment-reviewers.component';
import { RecruitmentDecidersComponent } from './recrutamento/recruitment-deciders.component';
import { RecruitmentPendingDecisionsComponent } from './recrutamento/recruitment-pending-decisions.component';
import { RecruitmentPendingReviewsComponent } from './triagem/recruitment-pending-reviews.component';
import { RecruitmentStagePolicyComponent } from './recrutamento/recruitment-stage-policy.component';
import { RecruitmentStageStepsComponent } from './recrutamento/recruitment-stage-steps.component';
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
    RecruitmentCandidateProgressComponent,
    TriagemComponent,
    RecruitmentReviewersComponent,
    RecruitmentDecidersComponent,
    RecruitmentPendingDecisionsComponent,
    RecruitmentPendingReviewsComponent,
    RecruitmentStagePolicyComponent,
    RecruitmentStageStepsComponent,
    RecruitmentDecisionDeskComponent,
    RecruitmentOwnBallotComponent,
    RecruitmentVoteTallyComponent,
    RecruitmentCandidateExamComponent,
    RecruitmentExamPolicyComponent,
    RecruitmentExamReviewComponent
  ],
  imports: [
    CommerceArtworkPreviewComponent,
    CommonModule,
    FormsModule,
    MatMenuModule,
    DragDropModule,
    CreatorCalendarComponent,
    MemberSyncComponent,
    CoddyServerModule,
    DashboardRoutingModule
  ]
})
export class DashboardModule { }
