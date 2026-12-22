import { InjectionToken } from '@angular/core';

/**
 * Where the Coddy server screens live in the host app. The BraFurries dashboard
 * nests them under a community; the Coddy site has its own paths.
 */
export interface CoddyServerRoutes {
  /** Route to a guild section of the active community. */
  section(communityId: number, guildId: string, section: string): unknown[];
  /** Route back to the server list (communityId is null when none is active). */
  serverList(communityId: number | null): unknown[];
}

export const BRAFURRIES_CODDY_SERVER_ROUTES: CoddyServerRoutes = {
  section: (communityId, guildId, section) => ['/painel/comunidades', communityId, 'coddy', guildId, section],
  serverList: communityId => communityId == null ? ['/painel'] : ['/painel/comunidades', communityId, 'coddy']
};

export const CODDY_SERVER_ROUTES = new InjectionToken<CoddyServerRoutes>('CODDY_SERVER_ROUTES', {
  providedIn: 'root',
  factory: () => BRAFURRIES_CODDY_SERVER_ROUTES
});
