import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot } from '@angular/router';
import { map, of } from 'rxjs';
import { CommunityContextService } from '../../app/core/services/community-context.service';
import { UserService } from '../../app/core/services/user.service';
import { CoddySessionHandoffService } from './coddy-session-handoff.service';

/** Signed in here, or silently picks up the BraFurries session, or goes to /entrar. */
export const coddySessionGuard: CanActivateFn = (_route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => {
  const users = inject(UserService);
  const router = inject(Router);
  const handoff = inject(CoddySessionHandoffService);
  return users.ensureValidSession().pipe(map(valid => {
    if (valid || users.hasRecoverableSession()) return true;
    if (handoff.canTrySilently()) {
      void handoff.start(state.url, false);
      return false;
    }
    return router.createUrlTree(['/entrar'], { queryParams: { returnUrl: state.url } });
  }));
};

/** Makes the Community behind /servidores/:communityId the active one before the screens load. */
export const coddyCommunityGuard: CanActivateFn = (route: ActivatedRouteSnapshot) => {
  const context = inject(CommunityContextService);
  const router = inject(Router);
  const communityId = Number(route.paramMap.get('communityId'));
  if (!Number.isInteger(communityId) || communityId <= 0) return of(router.createUrlTree(['/servidores']));
  return context.resolveCommunity(communityId).pipe(map(result =>
    result.kind === 'ready' && context.canAccessFeature('coddy', result.state)
      ? true
      : router.createUrlTree(['/servidores'])
  ));
};
