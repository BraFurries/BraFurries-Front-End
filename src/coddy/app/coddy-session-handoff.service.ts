import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import {
  SESSION_HANDOFF_BRAFURRIES_PATH,
  challengeFor,
  createVerifier
} from '../../app/core/auth/session-handoff';

const VERIFIER_KEY = 'coddy.handoff.verifier';
const TRIED_KEY = 'coddy.handoff.tried';
const PAUSED_KEY = 'coddy.handoff.paused';

/**
 * Coddy side of the shared session. A silent attempt happens at most once per
 * tab and never after the person signed out of Coddy (until they sign in again).
 */
@Injectable({ providedIn: 'root' })
export class CoddySessionHandoffService {

  canTrySilently(): boolean {
    return !this.read(sessionStorage, TRIED_KEY) && !this.read(localStorage, PAUSED_KEY);
  }

  /** Goes to brafurries.com.br to pick up its session. `interactive` lets it show its login. */
  async start(returnPath: string, interactive: boolean): Promise<void> {
    this.write(sessionStorage, TRIED_KEY, '1');
    if (interactive) this.remove(localStorage, PAUSED_KEY);
    const verifier = createVerifier();
    this.write(sessionStorage, VERIFIER_KEY, verifier);
    const params = new URLSearchParams({ challenge: await challengeFor(verifier), return: returnPath });
    if (interactive) params.set('entrar', '1');
    this.redirect(`${environment.brafurriesSiteUrl}${SESSION_HANDOFF_BRAFURRIES_PATH}?${params}`);
  }

  protected redirect(url: string): void {
    window.location.assign(url);
  }

  takeVerifier(): string | null {
    const verifier = this.read(sessionStorage, VERIFIER_KEY);
    this.remove(sessionStorage, VERIFIER_KEY);
    return verifier;
  }

  /** After signing out of Coddy, do not silently sign back in from BraFurries. */
  pause(): void { this.write(localStorage, PAUSED_KEY, '1'); }

  resume(): void { this.remove(localStorage, PAUSED_KEY); }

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
