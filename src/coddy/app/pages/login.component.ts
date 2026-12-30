import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { safeReturnPath } from '../../../app/core/auth/session-handoff';
import { UserService } from '../../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../../app/core/tool-site/tool-site-session.service';

const MESSAGES: Record<string, string> = {
  falha: 'Não foi possível trazer sua sessão da BraFurries. Tente entrar de novo.',
  'pedido-invalido': 'O pedido de acesso expirou. Tente entrar de novo.'
};

@Component({
  selector: 'coddy-login',
  standalone: true,
  template: `
    <section class="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
      <span class="flex h-16 w-16 items-center justify-center rounded-2xl bg-braCyan/15 text-3xl" aria-hidden="true">🤖</span>
      <h1 class="mt-6 font-amaranth text-4xl font-bold">Entrar no Coddy</h1>
      <p class="mt-3 text-gray-600">Configure o Coddy nos servidores que você administra.</p>
      @if (errorMessage) {
        <p class="mt-6 w-full rounded-2xl border border-braMagenta/30 bg-braMagenta/10 px-4 py-3 text-sm text-braDark" role="alert">{{ errorMessage }}</p>
      }
      <button type="button" (click)="discord()" [disabled]="busy"
        class="mt-8 inline-flex w-full items-center justify-center gap-3 rounded-2xl bg-discord px-6 py-4 font-bold text-white transition hover:brightness-110 disabled:opacity-60">
        Entrar com Discord
      </button>
      <button type="button" (click)="brafurries()" [disabled]="busy"
        class="mt-3 inline-flex w-full items-center justify-center rounded-2xl border-2 border-braPurple/20 px-6 py-4 font-bold text-braPurple transition hover:border-braPurple disabled:opacity-60">
        Usar minha conta BraFurries
      </button>
      <p class="mt-6 text-xs text-gray-500">O Coddy usa a mesma conta da BraFurries. Se você já entrou por lá, a segunda opção não pede login de novo.</p>
      <p class="mt-3 text-xs text-gray-500">Ao entrar, você concorda com os <a href="/termos" class="font-bold text-braPurple">Termos de Uso</a> e a <a href="/privacidade" class="font-bold text-braPurple">Política de Privacidade</a>.</p>
    </section>
  `
})
export class CoddyLoginComponent implements OnInit {
  errorMessage = '';
  busy = false;
  private returnUrl = '/servidores';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly users: UserService,
    private readonly handoff: ToolSiteSessionService
  ) {}

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.returnUrl = safeReturnPath(query.get('returnUrl'), '/servidores');
    if (query.get('returnUrl')?.startsWith('/entrar')) this.returnUrl = '/servidores';
    this.errorMessage = MESSAGES[query.get('erro') ?? ''] ?? '';
    if (this.users.getAccessToken()) this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
  }

  discord(): void {
    this.busy = true;
    this.handoff.resume();
    this.users.startSocialLogin('discord', this.returnUrl);
  }

  brafurries(): void {
    this.busy = true;
    void this.handoff.start(this.returnUrl, true);
  }
}
