import { Routes } from '@angular/router';
import { toolSiteSessionGuard } from '../../app/core/tool-site/tool-site-session.guard';

export const creatorsRoutes: Routes = [
  { path: '', pathMatch: 'full',
    loadComponent: () => import('./pages/landing.component').then(m => m.CreatorsLandingComponent) },
  { path: 'entrar',
    loadComponent: () => import('./pages/login.component').then(m => m.CreatorsLoginComponent) },
  { path: 'auth/retorno',
    loadComponent: () => import('../../app/core/tool-site/handoff-return.component').then(m => m.ToolSiteHandoffReturnComponent) },
  // Discord login started on this site comes back here (same callback as BraFurries).
  { path: 'social-login',
    loadComponent: () => import('../../app/modules/auth/auth/auth.component').then(m => m.AuthComponent) },
  { path: 'social-register',
    loadComponent: () => import('../../app/modules/auth/social-register/social-register.component')
      .then(m => m.SocialRegisterComponent) },
  { path: 'estudio', canActivate: [toolSiteSessionGuard],
    loadChildren: () => import('../../app/modules/dashboard/creators/creator-studio.module').then(m => m.CreatorStudioModule) },
  { path: 'login', redirectTo: 'entrar' },
  // The studio's old path; the rest of the address is kept.
  { path: 'painel/creators', redirectTo: 'estudio' },
  // Any other dashboard page lives on brafurries.com.br.
  { path: 'painel', children: [{ path: '**',
    loadComponent: () => import('../../app/core/tool-site/brafurries-redirect.component').then(m => m.BraFurriesRedirectComponent) }] },
  { path: '**', redirectTo: '' }
];
