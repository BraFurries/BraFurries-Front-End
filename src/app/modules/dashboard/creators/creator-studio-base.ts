import { InjectionToken, inject } from '@angular/core';

/** Where the studio lives in the host app; every studio link starts from it. */
export const CREATOR_STUDIO_BASE = new InjectionToken<string>('CREATOR_STUDIO_BASE', {
  providedIn: 'root',
  factory: () => '/painel/creators'
});

/** Where "back to the orders" leads; hosts with an orders page of their own point it there. */
export const CREATOR_STUDIO_ORDERS = new InjectionToken<string>('CREATOR_STUDIO_ORDERS', {
  providedIn: 'root',
  factory: () => inject(CREATOR_STUDIO_BASE)
});
