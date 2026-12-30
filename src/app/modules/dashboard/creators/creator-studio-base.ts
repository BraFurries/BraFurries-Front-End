import { InjectionToken } from '@angular/core';

/** Where the studio lives in the host app; every studio link starts from it. */
export const CREATOR_STUDIO_BASE = new InjectionToken<string>('CREATOR_STUDIO_BASE', {
  providedIn: 'root',
  factory: () => '/painel/creators'
});
