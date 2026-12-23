import { NgModule, inject } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { BaseLayoutDashboardComponent } from '../../core/components/dashboard/base-layout-dashboard/base-layout-dashboard.component';
import { UserService } from '../../core/services/user.service';
import { InicioComponent } from './inicio/inicio.component';
import { PerfilComponent } from './perfil/perfil.component';
import { ServidoresComponent } from './servidores/servidores.component';
import { PartnerPostingComponent } from './servidores/partner-posting.component';
import { EquipesComponent } from './equipes/equipes.component';
import { MembrosComponent } from './membros/membros.component';
import { CommunitiesComponent } from './communities/communities.component';
import { CommunityActivityComponent } from './community-activity/community-activity.component';
import { CommunityContextLayoutComponent } from './community-context/community-context-layout.component';
import { CommerceAccessComponent } from './commerce/commerce-access.component';
import { CommerceCatalogComponent } from './commerce/commerce-catalog.component';
import { CommerceFinanceComponent } from './commerce/commerce-finance.component';
import { CommerceArtistPortalComponent } from './commerce/commerce-artist-portal.component';
import { CreatorStudioComponent } from './creators/creator-studio.component';
import { CreatorProductionComponent } from './creators/creator-production.component';
import { CreatorCommissionDetailsComponent } from './creators/creator-commission-details.component';
import { RecrutamentoComponent } from './recrutamento/recrutamento.component';
import { InscricoesComponent } from './inscricoes/inscricoes.component';
import { TriagemComponent } from './triagem/triagem.component';

const routes: Routes = [
  {
    path: '',
    component: BaseLayoutDashboardComponent,
    children: [
      { path: '', component: InicioComponent },
      { path: 'perfil', component: PerfilComponent },
      { path: 'arquivos', loadComponent: () => import('./arquivos/google-drive-browser.component').then(m => m.GoogleDriveBrowserComponent) },
      { path: 'minhas-artes', component: CommerceArtistPortalComponent },
      { path: 'creators', component: CreatorStudioComponent },
      // Existing deep link becomes a quiet overview, with focused child pages.
      { path: 'creators/producao', component: CreatorProductionComponent, data: { section: 'home' } },
      { path: 'creators/producao/artes', component: CreatorProductionComponent, data: { section: 'arts' } },
      { path: 'creators/producao/dados', component: CreatorStudioComponent, data: { privacyOnly: true } },
      { path: 'creators/producao/processos', component: CreatorProductionComponent, data: { section: 'processes' } },
      { path: 'creators/producao/quadro', redirectTo: 'creators', pathMatch: 'full' },
      { path: 'creators/pedido/:id', component: CreatorCommissionDetailsComponent },
      { path: 'minhas-parcerias', component: PartnerPostingComponent },
      { path: 'meus-cargos', loadComponent: () => import('./meus-cargos/my-store-roles.component').then(m => m.MyStoreRolesComponent) },
      { path: 'gestao-comercial/financeiro', component: CommerceFinanceComponent },
      { path: 'gestao-comercial/catalogo', component: CommerceCatalogComponent },
      { path: 'gestao-comercial', component: CommerceAccessComponent },
      { path: 'comunidades', component: CommunitiesComponent },
      {
        path: 'comunidades/:communityId',
        component: CommunityContextLayoutComponent,
        children: [
          { path: 'membros', component: MembrosComponent, canDeactivate: [(component: MembrosComponent) =>
            !inject(UserService).getUser() || component.canDeactivate()], data: { communityFeature: 'membros' } },
          { path: 'times', component: EquipesComponent, canDeactivate: [(component: EquipesComponent) =>
            !inject(UserService).getUser() || component.canDeactivate()], data: { communityFeature: 'times' } },
          { path: 'recrutamento', component: RecrutamentoComponent, data: { communityFeature: 'recrutamento' } },
          { path: 'inscricoes', component: InscricoesComponent, data: { communityFeature: 'inscricoes' } },
          { path: 'triagem', component: TriagemComponent, data: { communityFeature: 'triagem' } },
          { path: 'acessos', redirectTo: 'times', pathMatch: 'full' },
          { path: 'atividade', component: CommunityActivityComponent, data: { communityFeature: 'atividade' } },
          { path: 'coddy', component: ServidoresComponent, data: { communityFeature: 'coddy' } },
          { path: 'coddy/:guildId', component: ServidoresComponent, data: { communityFeature: 'coddy' } },
          { path: 'coddy/:guildId/:section', component: ServidoresComponent, data: { communityFeature: 'coddy' } }
        ]
      },
      {
        path: 'eventos',
        loadChildren: () => import('./eventos/eventos.module').then(m => m.EventosModule)
      },
      {
        path: 'admin',
        loadChildren: () => import('./admin/admin.module').then(m => m.AdminModule)
      },
      {
        path: '**',
        redirectTo: '',
      },
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class DashboardRoutingModule { }
