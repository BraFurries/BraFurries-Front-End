import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { DashboardGuard } from './core/guards/dashboard.guard';
import { authRoutes } from './modules/auth/auth-routing.module';

const guardedAuthRoutes: Routes = authRoutes.map((route) => ({
  ...route,
  canActivate: [DashboardGuard],
  data: { ...route.data, guardMode: 'publicOnly' }
}));

const routes: Routes = [
  // The same invitation URL must work for signed-in artists and new visitors.
  // Never put this route behind the publicOnly auth guard.
  {
    path: 'artist-invite',
    loadComponent: () => import('./modules/auth/artist-invite/artist-invite.component')
      .then(m => m.ArtistInviteComponent)
  },
  // Owner-issued access invite: must work signed in or out (no publicOnly guard).
  // The token travels in the URL fragment, never in the path or query.
  {
    path: 'convite',
    loadComponent: () => import('./modules/auth/access-invite/access-invite.component')
      .then(m => m.AccessInviteComponent)
  },
  // An artist's private link to one order: signed in or out, the token stays in the fragment.
  {
    path: 'fila/:endereco',
    loadComponent: () => import('./modules/creator-queue/creator-queue.component').then(m => m.CreatorQueueComponent)
  },
  {
    path: 'encomenda',
    loadComponent: () => import('./modules/order-tracking/order-link.component').then(m => m.OrderLinkComponent)
  },
  // Session handoff to the tool sites: must work signed in or out.
  ...(['coddy', 'creators'] as const).map(site => ({
    path: `auth/${site}`,
    data: { site },
    loadComponent: () => import('./modules/auth/tool-site-handoff/tool-site-handoff.component')
      .then(m => m.ToolSiteHandoffComponent)
  })),
  // Isolated exam room: no dashboard shell, only the attempt itself.
  {
    path: 'prova/:communityId/:applicationId',
    canActivate: [DashboardGuard],
    canDeactivate: [(component: { canLeave?: () => boolean }) => component.canLeave?.() ?? true],
    data: { guardMode: 'authenticatedOnly' },
    loadComponent: () => import('./modules/exam-room/exam-room.component').then(m => m.ExamRoomComponent)
  },
  ...guardedAuthRoutes,
  { 
    path: 'painel',
    canActivate: [DashboardGuard],
    canLoad: [DashboardGuard],
    data: { guardMode: 'authenticatedOnly' }, 
    loadChildren: () => import('./modules/dashboard/dashboard.module').then(m => m.DashboardModule) },
  { path: '', loadChildren: () => import('./modules/home/home.module').then(m => m.HomeModule) },
  { 
    path: '**', 
    redirectTo: '',
  },
];

@NgModule({
  imports: [RouterModule.forRoot(routes, {
      anchorScrolling: 'enabled',
      scrollPositionRestoration: 'enabled'
    })],
  exports: [RouterModule]
})
export class AppRoutingModule { }
