import { Routes } from '@angular/router';
import { CoddyServerRoutes } from '../../app/modules/dashboard/servidores/coddy-server-routes';
import { toolSiteSessionGuard } from '../../app/core/tool-site/tool-site-session.guard';
import { coddyCommunityGuard } from './coddy-guards';

export const CODDY_SITE_SERVER_ROUTES: CoddyServerRoutes = {
  section: (communityId, guildId, section) => ['/servidores', communityId, guildId, section],
  serverList: () => ['/servidores']
};

export const coddyRoutes: Routes = [
  { path: '', pathMatch: 'full', data: { layout: 'full' },
    loadComponent: () => import('./pages/landing.component').then(m => m.CoddyLandingComponent) },
  { path: 'docs', data: { layout: 'bare' },
    loadChildren: () => import('../../app/modules/home/pages/documentacao/documentacao-page.module')
      .then(m => m.DocumentacaoPageModule) },
  { path: 'privacidade', data: { layout: 'app', doc: 'privacy' },
    loadComponent: () => import('./pages/legal.component').then(m => m.CoddyLegalComponent) },
  { path: 'termos', data: { layout: 'app', doc: 'terms' },
    loadComponent: () => import('./pages/legal.component').then(m => m.CoddyLegalComponent) },
  // Common English paths, as used in the Discord application settings.
  { path: 'privacy', redirectTo: 'privacidade' },
  { path: 'terms', redirectTo: 'termos' },
  { path: 'entrar', data: { layout: 'app' },
    loadComponent: () => import('./pages/login.component').then(m => m.CoddyLoginComponent) },
  { path: 'auth/retorno', data: { layout: 'app' },
    loadComponent: () => import('../../app/core/tool-site/handoff-return.component').then(m => m.ToolSiteHandoffReturnComponent) },
  // Discord login started on this site comes back here (same callback as BraFurries).
  { path: 'social-login', data: { layout: 'app' },
    loadComponent: () => import('../../app/modules/auth/auth/auth.component').then(m => m.AuthComponent) },
  { path: 'social-register', data: { layout: 'app' },
    loadComponent: () => import('../../app/modules/auth/social-register/social-register.component')
      .then(m => m.SocialRegisterComponent) },
  { path: 'meus-cargos', canActivate: [toolSiteSessionGuard], data: { layout: 'app' },
    loadComponent: () => import('../../app/modules/dashboard/meus-cargos/my-store-roles.component').then(m => m.MyStoreRolesComponent) },
  { path: 'servidores', canActivate: [toolSiteSessionGuard], data: { layout: 'app' },
    loadComponent: () => import('./pages/servers.component').then(m => m.CoddyServersComponent) },
  { path: 'servidores/:communityId', canActivate: [toolSiteSessionGuard, coddyCommunityGuard], data: { layout: 'app' },
    loadChildren: () => import('./coddy-server-pages.module').then(m => m.CoddyServerPagesModule) },
  // Aliases shared with the BraFurries site.
  { path: 'login', redirectTo: 'entrar' },
  { path: 'coddy', pathMatch: 'full', redirectTo: '' },
  { path: 'coddy/docs', redirectTo: 'docs' },
  { path: 'documentacao', redirectTo: 'docs' },
  { path: 'painel', pathMatch: 'full', redirectTo: 'servidores' },
  { path: 'painel/**', data: { layout: 'app' },
    loadComponent: () => import('../../app/core/tool-site/brafurries-redirect.component').then(m => m.BraFurriesRedirectComponent) },
  { path: '**', redirectTo: '' }
];
