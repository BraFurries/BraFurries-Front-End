import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminComponent } from './admin.component';
import { AdminPermissionsComponent } from './admin-permissions.component';
import { AdminCreatorPilotComponent } from './admin-creator-pilot.component';
import { AdminAccessInvitesComponent } from './admin-access-invites.component';
import { AdminStorageComponent } from './pages/storage/admin-storage.component';
import { AdminTabHubComponent, AdminTabHubData } from './pages/tab-hub/admin-tab-hub.component';
import { AdminAnnouncementsComponent } from './pages/avisos/avisos.component';
import { AdminBotComponent } from './pages/bot-coddy/bot-coddy.component';
import { AdminBotDetailsComponent } from './pages/bot-coddy-details/bot-coddy-details.component';
import { AdminMetricsComponent } from './pages/metricas/metricas.component';
import { AdminRecordsComponent } from './pages/recordes/admin-records.component';
import { AdminPartnersComponent } from './pages/parceiros/parceiros.component';
import { EditarParceiroComponent } from './pages/parceiros/editar/editar-parceiro.component';
import { NovoParceiroComponent } from './pages/parceiros/novo/novo-parceiro.component';
import { AdminUsersComponent } from './pages/usuarios/usuarios.component';
import { AdminUserProfileComponent } from './pages/usuarios/perfil/perfil-usuario.component';
import { AdminOverviewComponent } from './pages/visao-geral/visao-geral.component';
import { AdminCoddyPresenceComponent } from './pages/presenca-coddy/coddy-presence.component';
import { AdminCoddyIncidentsComponent } from './pages/incidentes-coddy/coddy-incidents.component';

const storageHub: AdminTabHubData = {
  title: 'Armazenamento',
  subtitle: 'Arquivos da plataforma no Cloudflare R2 e no Google Drive institucional.',
  navLabel: 'Provedores de armazenamento',
  tabs: [
    { path: 'r2', label: 'Cloudflare R2', icon: '☁️' },
    { path: 'google-drive', label: 'Google Drive', icon: '📁' }
  ]
};

const coddyHub: AdminTabHubData = {
  title: 'Coddy Bot',
  subtitle: 'O Coddy conecta quem está fora da BraFurries à comunidade: status do bot, presença nos servidores e incidentes.',
  navLabel: 'Seções do Coddy',
  tabs: [
    { path: 'status', label: 'Status', icon: '🤖' },
    { path: 'presenca', label: 'Presença', icon: '🌐' },
    { path: 'incidentes', label: 'Incidentes', icon: '🚨' }
  ]
};

const routes: Routes = [
  {
    path: '',
    component: AdminComponent,
    children: [
      { path: '', redirectTo: 'visao-geral', pathMatch: 'full' },
      { path: 'visao-geral', component: AdminOverviewComponent },
      { path: 'permissoes', component: AdminPermissionsComponent },
      { path: 'creators-piloto', component: AdminCreatorPilotComponent },
      { path: 'convites', component: AdminAccessInvitesComponent },
      {
        path: 'armazenamento',
        component: AdminTabHubComponent,
        data: { hub: storageHub },
        children: [
          { path: '', redirectTo: 'r2', pathMatch: 'full' },
          { path: 'r2', component: AdminStorageComponent },
          { path: 'google-drive', loadComponent: () => import('./pages/drive/google-drive-pilot.component').then(m => m.GoogleDrivePilotComponent) }
        ]
      },
      // Compatibilidade com links antigos da aba separada.
      { path: 'google-drive', redirectTo: 'armazenamento/google-drive', pathMatch: 'full' },
      { path: 'usuarios', component: AdminUsersComponent },
      { path: 'usuarios/:id', component: AdminUserProfileComponent },
      { path: 'parceiros/novo', component: NovoParceiroComponent },
      { path: 'parceiros/:id/editar', component: EditarParceiroComponent, canDeactivate: [(component: EditarParceiroComponent) => component.canDeactivate()] },
      { path: 'parceiros', component: AdminPartnersComponent, pathMatch: 'full' },
      // Detalhes é uma página de aprofundamento fora das sub-abas; precisa vir antes do hub.
      { path: 'bot-coddy/detalhes', component: AdminBotDetailsComponent },
      {
        path: 'bot-coddy',
        component: AdminTabHubComponent,
        data: { hub: coddyHub },
        children: [
          { path: '', redirectTo: 'status', pathMatch: 'full' },
          { path: 'status', component: AdminBotComponent },
          { path: 'presenca', component: AdminCoddyPresenceComponent },
          { path: 'incidentes', component: AdminCoddyIncidentsComponent }
        ]
      },
      // Compatibilidade com links antigos da aba separada.
      { path: 'presenca-coddy', redirectTo: 'bot-coddy/presenca', pathMatch: 'full' },
      { path: 'metricas', component: AdminMetricsComponent },
      { path: 'recordes', component: AdminRecordsComponent },
      { path: 'avisos', component: AdminAnnouncementsComponent }
    ]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AdminRoutingModule { }
