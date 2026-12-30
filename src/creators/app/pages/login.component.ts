import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { safeReturnPath } from '../../../app/core/auth/session-handoff';
import { UserService } from '../../../app/core/services/user.service';
import { ToolSiteSessionService } from '../../../app/core/tool-site/tool-site-session.service';

const HOME = '/estudio';
const MESSAGES: Record<string, string> = {
  falha: 'Não foi possível trazer sua sessão da BraFurries. Tente entrar de novo.',
  'pedido-invalido': 'O pedido de acesso expirou. Tente entrar de novo.'
};

@Component({
  selector: 'creators-login',
  standalone: true,
  template: `
    <section class="mx-auto flex max-w-md flex-col px-6 py-20">
      <h1 class="font-amaranth text-4xl font-bold">Entrar no estúdio</h1>
      <p class="mt-3 text-gray-600">Use a mesma conta da BraFurries. Se você já entrou por lá, não precisa entrar de novo.</p>
      @if (errorMessage) {
        <p class="mt-6 rounded-2xl border border-braMagenta/30 bg-braMagenta/10 px-4 py-3 text-sm" role="alert">{{ errorMessage }}</p>
      }
      <button type="button" (click)="brafurries()" [disabled]="busy"
        class="mt-8 min-h-14 rounded-2xl bg-braPurple px-6 font-bold text-white transition hover:bg-braDark disabled:opacity-60">
        Usar minha conta BraFurries
      </button>
      <button type="button" (click)="discord()" [disabled]="busy"
        class="mt-3 min-h-14 rounded-2xl bg-discord px-6 font-bold text-white transition hover:brightness-110 disabled:opacity-60">
        Entrar com Discord
      </button>
      <p class="mt-6 text-sm text-gray-600">Ao entrar, você concorda com os
        <a href="https://brafurries.com.br/tos" class="font-bold text-braPurple">Termos de Uso</a> e a
        <a href="https://brafurries.com.br/privacidade" class="font-bold text-braPurple">Política de Privacidade</a>.</p>
    </section>
  `
})
export class CreatorsLoginComponent implements OnInit {
  errorMessage = '';
  busy = false;
  private returnUrl = HOME;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly users: UserService,
    private readonly handoff: ToolSiteSessionService
  ) {}

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    this.returnUrl = safeReturnPath(query.get('returnUrl'), HOME);
    if (this.returnUrl.startsWith('/entrar')) this.returnUrl = HOME;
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
