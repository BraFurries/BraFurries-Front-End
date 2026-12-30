import { Component, Inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { fragmentParams, safeReturnPath } from '../auth/session-handoff';
import { UserService } from '../services/user.service';
import { TOOL_SITE, ToolSite } from './tool-site';
import { ToolSiteSessionService } from './tool-site-session.service';

/** <tool site>/auth/retorno#code=…&return=… */
@Component({
  selector: 'app-tool-site-handoff-return',
  standalone: true,
  template: `<p class="px-6 py-24 text-center text-lg text-gray-600" role="status" aria-live="polite">Entrando…</p>`
})
export class ToolSiteHandoffReturnComponent implements OnInit {

  constructor(
    private readonly router: Router,
    private readonly users: UserService,
    private readonly handoff: ToolSiteSessionService,
    @Inject(TOOL_SITE) private readonly site: ToolSite
  ) {}

  ngOnInit(): void {
    const params = fragmentParams(window.location.hash);
    // The one-time code must not stay in history.
    window.history.replaceState(null, '', window.location.pathname);
    const returnPath = safeReturnPath(params.get('return'), this.site.home);
    const code = params.get('code');
    const verifier = this.handoff.takeVerifier();

    if (!code || !verifier) {
      const erro = params.get('erro');
      this.toLogin(returnPath, erro && erro !== 'sem-sessao' ? erro : null);
      return;
    }

    this.users.completeSessionHandoff(code, verifier).subscribe({
      next: () => {
        this.handoff.resume();
        this.router.navigateByUrl(returnPath, { replaceUrl: true });
      },
      error: () => this.toLogin(returnPath, 'falha')
    });
  }

  private toLogin(returnUrl: string, erro: string | null): void {
    this.router.navigate(['/entrar'], {
      queryParams: erro ? { returnUrl, erro } : { returnUrl },
      replaceUrl: true
    });
  }
}
