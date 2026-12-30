import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePt from '@angular/common/locales/pt';
import { ApplicationConfig, LOCALE_ID } from '@angular/core';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { authTokenInterceptor } from '../../app/core/interceptors/auth-token.interceptor';
import { CODDY_SERVER_LAYOUT, CODDY_SERVER_ROUTES } from '../../app/modules/dashboard/servidores/coddy-server-routes';
import { TOOL_SITE } from '../../app/core/tool-site/tool-site';
import { CODDY_SITE_SERVER_ROUTES, coddyRoutes } from './coddy-routes';

registerLocaleData(localePt);

export const coddyAppConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      coddyRoutes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' }),
      // The shared screens read :guildId/:section from their own route and the
      // Community from the parent /servidores/:communityId.
      withRouterConfig({ paramsInheritanceStrategy: 'always' })
    ),
    provideHttpClient(withInterceptors([authTokenInterceptor])),
    provideAnimations(),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    { provide: TOOL_SITE, useValue: { id: 'coddy', home: '/servidores' } },
    { provide: CODDY_SERVER_ROUTES, useValue: CODDY_SITE_SERVER_ROUTES },
    { provide: CODDY_SERVER_LAYOUT, useValue: 'sidebar' }
  ]
};
