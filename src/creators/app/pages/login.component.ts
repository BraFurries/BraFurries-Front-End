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
  host: { '(window:pageshow)': 'returned($event)' },
  template: `
    <div class="grid min-h-[calc(100vh-4rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <section class="flex items-center px-6 py-12 lg:justify-end lg:pr-20">
        <div class="mx-auto w-full max-w-sm lg:mx-0">
          <h1 class="font-archivo text-3xl font-semibold leading-tight tracking-[-0.02em]">Entrar no estúdio</h1>
          <p class="mt-2 text-[#5f5768]">{{ returning ? 'Depois de entrar, você volta para a página que abriu.' : 'Use a conta que você já tem na BraFurries.' }}</p>
          @if (errorMessage) {
            <p class="mt-6 rounded-lg border border-[#e9b4b4] bg-[#fdf3f3] px-4 py-3 text-[#8f1d1d]" role="alert">{{ errorMessage }}</p>
          }
          <button type="button" (click)="brafurries()" [disabled]="!!busy"
            class="mt-8 h-12 w-full rounded-lg bg-braPurple px-5 font-semibold text-white transition-colors hover:bg-[#6b2574] disabled:opacity-60">
            {{ busy === 'brafurries' ? 'Abrindo a BraFurries…' : 'Continuar com a BraFurries' }}
          </button>
          <button type="button" (click)="discord()" [disabled]="!!busy"
            class="mt-3 flex h-12 w-full items-center justify-center gap-2.5 rounded-lg border border-[#cfc5d6] bg-white px-5 font-semibold transition-colors hover:border-[#5865f2] hover:bg-[#f5f6ff] disabled:opacity-60">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="#5865f2" aria-hidden="true"><path d="M19.6 5.2A17 17 0 0 0 15.4 4l-.5 1a15.5 15.5 0 0 0-5.800 0l-.5-1a17 17 0 0 0-4.200 1.200C1.700 9.100 1 12.900 1.300 16.700a17 17 0 0 0 5.200 2.600l1.100-1.800-1.700-.8.4-.3a12 12 0 0 0 11.400 0l.4.3-1.700.8 1.100 1.800a17 17 0 0 0 5.200-2.600c.4-4.400-.7-8.200-3.100-11.500M8.700 14.400c-1 0-1.900-.9-1.900-2.100s.8-2.100 1.900-2.100 1.900 1 1.900 2.100-.8 2.100-1.900 2.100m6.600 0c-1 0-1.900-.9-1.900-2.100s.8-2.100 1.900-2.100 1.900 1 1.900 2.100-.8 2.100-1.900 2.100"></path></svg>
            {{ busy === 'discord' ? 'Abrindo o Discord…' : 'Continuar com o Discord' }}
          </button>
          <p class="mt-8 border-t border-[#e3dde7] pt-6 text-sm leading-relaxed text-[#5f5768]">O estúdio está em piloto, por convite. Sem convite, você consegue entrar, mas o estúdio fica fechado.</p>
          <p class="mt-3 text-sm leading-relaxed text-[#5f5768]">Ao continuar, você concorda com os
            <a href="https://brafurries.com.br/tos" class="text-braPurple underline">Termos de Uso</a> e a
            <a href="https://brafurries.com.br/privacidade" class="text-braPurple underline">Política de Privacidade</a>.</p>
        </div>
      </section>
      <div class="hidden items-center border-l border-[#e3dde7] bg-[#f6f4f9] px-16 lg:flex xl:px-24">
        <div class="w-full max-w-xl">
          <p class="text-balance text-2xl font-semibold leading-snug tracking-[-0.015em]">Seus pedidos, etapas, prazos e clientes em um só lugar.</p>
          <img src="assets/creators/pedido.webp" width="1232" height="338" alt="" class="mt-8 block h-auto w-full rounded-xl">
          <img src="assets/creators/entregas.webp" width="786" height="432" alt="" class="ml-auto mt-7 block h-auto w-3/4">
        </div>
      </div>
    </div>
  `
})
export class CreatorsLoginComponent implements OnInit {
  errorMessage = '';
  busy: 'brafurries' | 'discord' | null = null;
  /** Came from a page inside the studio. */
  returning = false;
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
    this.returning = this.returnUrl !== HOME;
    this.errorMessage = MESSAGES[query.get('erro') ?? ''] ?? '';
    if (this.users.getAccessToken()) this.router.navigateByUrl(this.returnUrl, { replaceUrl: true });
  }

  /** Coming back with the browser's Back button must not find the buttons locked. */
  returned(event: PageTransitionEvent): void { if (event.persisted) this.busy = null; }

  discord(): void {
    this.busy = 'discord';
    this.handoff.resume();
    this.users.startSocialLogin('discord', this.returnUrl);
  }

  brafurries(): void {
    this.busy = 'brafurries';
    void this.handoff.start(this.returnUrl, true);
  }
}
