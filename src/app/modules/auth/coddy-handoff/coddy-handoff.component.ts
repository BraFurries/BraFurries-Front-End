import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  SESSION_HANDOFF_RETURN_PATH,
  isValidChallenge,
  safeReturnPath
} from '../../../core/auth/session-handoff';
import { UserService } from '../../../core/services/user.service';

/**
 * brafurries.com.br/auth/coddy — hands the current BraFurries session to the
 * Coddy site. Never shows a login unless the Coddy site asked for one
 * (`entrar=1`); otherwise an anonymous visitor goes straight back to Coddy.
 */
@Component({
  selector: 'app-coddy-handoff',
  standalone: true,
  template: `
    <main class="flex min-h-screen items-center justify-center bg-braDark px-6 font-archivo text-white">
      <p class="text-lg" role="status" aria-live="polite">{{ message }}</p>
    </main>
  `
})
export class CoddyHandoffComponent implements OnInit {
  message = 'Abrindo o Coddy…';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly userService: UserService,
    @Inject(PLATFORM_ID) private readonly platformId: object
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    void this.handOff();
  }

  private async handOff(): Promise<void> {
    const query = this.route.snapshot.queryParamMap;
    const challenge = query.get('challenge');
    const returnPath = safeReturnPath(query.get('return'), '/servidores');

    if (!isValidChallenge(challenge)) {
      this.back({ erro: 'pedido-invalido', return: returnPath });
      return;
    }

    const signedIn = await firstValueFrom(this.userService.ensureValidSession()).catch(() => false);
    if (!signedIn) {
      if (query.get('entrar') === '1') {
        this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url }, replaceUrl: true });
      } else {
        this.back({ erro: 'sem-sessao', return: returnPath });
      }
      return;
    }

    try {
      const { code } = await firstValueFrom(
        this.userService.requestSessionHandoff(environment.coddySiteUrl, challenge)
      );
      this.back({ code, return: returnPath });
    } catch {
      this.message = 'Não foi possível abrir o Coddy. Voltando…';
      this.back({ erro: 'falha', return: returnPath });
    }
  }

  private back(params: Record<string, string>): void {
    const fragment = new URLSearchParams(params).toString();
    this.redirect(`${environment.coddySiteUrl}${SESSION_HANDOFF_RETURN_PATH}#${fragment}`);
  }

  protected redirect(url: string): void {
    window.location.replace(url);
  }
}
