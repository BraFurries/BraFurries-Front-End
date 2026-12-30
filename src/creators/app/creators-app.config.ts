import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePt from '@angular/common/locales/pt';
import { ApplicationConfig, LOCALE_ID } from '@angular/core';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { authTokenInterceptor } from '../../app/core/interceptors/auth-token.interceptor';
import { TOOL_SITE } from '../../app/core/tool-site/tool-site';
import { CREATOR_STUDIO_BASE, CREATOR_STUDIO_ORDERS } from '../../app/modules/dashboard/creators/creator-studio-base';
import { creatorsRoutes } from './creators-routes';

registerLocaleData(localePt);

export const creatorsAppConfig: ApplicationConfig = {
  providers: [
    provideRouter(
      creatorsRoutes,
      withInMemoryScrolling({ anchorScrolling: 'enabled', scrollPositionRestoration: 'enabled' })
    ),
    provideHttpClient(withInterceptors([authTokenInterceptor])),
    provideAnimations(),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
    { provide: TOOL_SITE, useValue: { id: 'creators', home: '/estudio' } },
    { provide: CREATOR_STUDIO_BASE, useValue: '/estudio' },
    { provide: CREATOR_STUDIO_ORDERS, useValue: '/estudio/pedidos' }
  ]
};
