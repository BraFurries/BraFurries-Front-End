import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { safeReturnPath } from '../../../app/core/auth/session-handoff';
import { StrokeComponent } from '../studio/stroke.component';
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
  imports: [StrokeComponent],
  host: { '(window:pageshow)': 'returned($event)' },
  template: `
    <div class="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div class="hidden flex-col justify-center bg-[#3b1541] px-12 pb-16 text-white lg:flex xl:px-20">
        <p class="max-w-md font-amaranth text-5xl font-bold leading-[1.1]">{{ returning ? 'Sua mesa está do jeito que você deixou' : 'Cada encomenda no seu lugar' }}</p>
        <div aria-hidden="true" class="mt-10 flex max-w-md flex-col gap-3">
          @for (order of desk; track order.title) {
            <div class="rounded-2xl bg-white p-4 text-braDark" [class]="$index ? 'ml-10' : 'mr-10'">
              <p class="flex justify-between gap-4"><strong class="font-amaranth text-lg">{{ order.title }}</strong><span class="font-semibold text-[#6b2574]">{{ order.stage }}</span></p>
              <studio-stroke class="mt-2" [value]="order.done"></studio-stroke>
            </div>
          }
        </div>
      </div>
      <section class="mx-auto flex w-full max-w-md flex-col px-6 py-14 lg:justify-center lg:py-10">
        <h1 class="font-amaranth text-4xl font-bold">Entrar no estúdio</h1>
        <p class="mt-3 text-lg text-gray-700">{{ returning ? 'Entre para continuar de onde parou.' : 'Use a mesma conta da BraFurries.' }}</p>
        @if (errorMessage) {
          <p class="mt-6 rounded-2xl bg-[#fde4e4] px-4 py-3 font-semibold text-[#8f1d1d]" role="alert">{{ errorMessage }}</p>
        }
        <button type="button" (click)="brafurries()" [disabled]="!!busy"
          class="mt-8 min-h-14 rounded-2xl bg-braPurple px-6 text-lg font-bold text-white transition hover:bg-[#6b2574] disabled:opacity-60">
          {{ busy === 'brafurries' ? 'Abrindo a BraFurries…' : 'Usar minha conta BraFurries' }}
        </button>
        <p class="mt-2 text-gray-600">Se você já entrou por lá, não precisa entrar de novo.</p>
        <button type="button" (click)="discord()" [disabled]="!!busy"
          class="mt-6 flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-discord px-6 text-lg font-bold text-white transition hover:brightness-110 disabled:opacity-60">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19.6 5.2A17 17 0 0 0 15.4 4l-.5 1a15.5 15.5 0 0 0-5.800 0l-.5-1a17 17 0 0 0-4.200 1.200C1.700 9.100 1 12.900 1.300 16.700a17 17 0 0 0 5.200 2.600l1.100-1.800-1.700-.8.4-.3a12 12 0 0 0 11.400 0l.4.3-1.700.8 1.100 1.800a17 17 0 0 0 5.200-2.600c.4-4.400-.7-8.200-3.100-11.500M8.700 14.400c-1 0-1.900-.9-1.900-2.100s.8-2.100 1.900-2.100 1.900 1 1.900 2.100-.8 2.100-1.900 2.100m6.600 0c-1 0-1.900-.9-1.900-2.100s.8-2.100 1.900-2.100 1.900 1 1.900 2.100-.8 2.100-1.900 2.100"></path></svg>
          {{ busy === 'discord' ? 'Abrindo o Discord…' : 'Entrar com Discord' }}
        </button>
        <p class="mt-8 rounded-2xl bg-white px-4 py-3 text-gray-700">O estúdio está em piloto, por convite. Se sua conta ainda não foi convidada, ele avisa depois que você entrar.</p>
        <p class="mt-5 text-sm text-gray-600">Ao entrar, você concorda com os
          <a href="https://brafurries.com.br/tos" class="font-bold text-braPurple">Termos de Uso</a> e a
          <a href="https://brafurries.com.br/privacidade" class="font-bold text-braPurple">Política de Privacidade</a>.</p>
      </section>
    </div>
  `
})
export class CreatorsLoginComponent implements OnInit {
  errorMessage = '';
  busy: 'brafurries' | 'discord' | null = null;
  /** Came from a page inside the studio. */
  returning = false;
  // Illustration only: invented orders.
  readonly desk = [{ title: 'Ref sheet do Pingo', stage: 'Cores', done: 0.5 }, { title: 'Badge para convenção', stage: 'Lineart', done: 0.33 }];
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
