import { InjectionToken } from '@angular/core';

export type ToolSiteId = 'coddy' | 'creators';

/**
 * A BraFurries tool with a site of its own (Coddy, Creators). They share the
 * BraFurries account: see core/auth/session-handoff.ts.
 */
export interface ToolSite {
  /** Also the storage prefix and the /auth/:id path on brafurries.com.br. */
  id: ToolSiteId;
  /** First page of a signed-in person. */
  home: string;
}

export const TOOL_SITE = new InjectionToken<ToolSite>('TOOL_SITE');
