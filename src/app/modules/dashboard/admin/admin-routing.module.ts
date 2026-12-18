import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminComponent } from './admin.component';
import { AdminPermissionsComponent } from './admin-permissions.component';
import { AdminCreatorPilotComponent } from './admin-creator-pilot.component';
import { AdminAccessInvitesComponent } from './admin-access-invites.component';
import { AdminStorageComponent } from './pages/storage/admin-storage.component';
import { AdminStorageHubComponent } from './pages/storage/admin-storage-hub.component';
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
        component: AdminStorageHubComponent,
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
      { path: 'bot-coddy', component: AdminBotComponent },
      { path: 'presenca-coddy', component: AdminCoddyPresenceComponent },
      { path: 'bot-coddy/detalhes', component: AdminBotDetailsComponent },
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
