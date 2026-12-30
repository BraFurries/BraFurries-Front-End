import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot } from '@angular/router';
import { map } from 'rxjs';
import { UserService } from '../services/user.service';
import { ToolSiteSessionService } from './tool-site-session.service';

/** Signed in here, or silently picks up the BraFurries session, or goes to /entrar. */
export const toolSiteSessionGuard: CanActivateFn = (_route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => {
  const users = inject(UserService);
  const router = inject(Router);
  const handoff = inject(ToolSiteSessionService);
  return users.ensureValidSession().pipe(map(valid => {
    if (valid || users.hasRecoverableSession()) return true;
    if (handoff.canTrySilently()) {
      void handoff.start(state.url, false);
      return false;
    }
    return router.createUrlTree(['/entrar'], { queryParams: { returnUrl: state.url } });
  }));
};
