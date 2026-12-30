import { Inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  challengeFor,
  createVerifier,
  sessionHandoffPath
} from '../auth/session-handoff';
import { TOOL_SITE, ToolSite } from './tool-site';

/**
 * Tool site side of the shared session. A silent attempt happens at most once per
 * tab and never after the person signed out here (until they sign in again).
 */
@Injectable({ providedIn: 'root' })
export class ToolSiteSessionService {
  private readonly verifierKey = `${this.site.id}.handoff.verifier`;
  private readonly triedKey = `${this.site.id}.handoff.tried`;
  private readonly pausedKey = `${this.site.id}.handoff.paused`;

  constructor(@Inject(TOOL_SITE) private readonly site: ToolSite) {}

  canTrySilently(): boolean {
    return !this.read(sessionStorage, this.triedKey) && !this.read(localStorage, this.pausedKey);
  }

  /** Goes to brafurries.com.br to pick up its session. `interactive` lets it show its login. */
  async start(returnPath: string, interactive: boolean): Promise<void> {
    this.write(sessionStorage, this.triedKey, '1');
    if (interactive) this.remove(localStorage, this.pausedKey);
    const verifier = createVerifier();
    this.write(sessionStorage, this.verifierKey, verifier);
    const params = new URLSearchParams({ challenge: await challengeFor(verifier), return: returnPath });
    if (interactive) params.set('entrar', '1');
    this.redirect(`${environment.brafurriesSiteUrl}${sessionHandoffPath(this.site.id)}?${params}`);
  }

  protected redirect(url: string): void {
    window.location.assign(url);
  }

  takeVerifier(): string | null {
    const verifier = this.read(sessionStorage, this.verifierKey);
    this.remove(sessionStorage, this.verifierKey);
    return verifier;
  }

  /** After signing out here, do not silently sign back in from BraFurries. */
  pause(): void { this.write(localStorage, this.pausedKey, '1'); }

  resume(): void { this.remove(localStorage, this.pausedKey); }

  private read(storage: Storage, key: string): string | null {
    try { return storage.getItem(key); } catch { return null; }
  }

  private write(storage: Storage, key: string, value: string): void {
    try { storage.setItem(key, value); } catch { /* storage unavailable: handoff simply won't persist */ }
  }

  private remove(storage: Storage, key: string): void {
    try { storage.removeItem(key); } catch { /* ignore */ }
  }
}
