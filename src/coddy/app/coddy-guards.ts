import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router } from '@angular/router';
import { map, of } from 'rxjs';
import { CommunityContextService } from '../../app/core/services/community-context.service';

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
