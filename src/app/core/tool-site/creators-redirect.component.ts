import { isPlatformBrowser } from '@angular/common';
import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';

/** /painel/creators/… moved to the Creators site; the rest of the address is kept. */
@Component({
  selector: 'app-creators-redirect',
  standalone: true,
  template: `<p class="px-6 py-24 text-center text-gray-600" role="status">Abrindo o Creators…</p>`
})
export class CreatorsRedirectComponent implements OnInit {
  constructor(private readonly router: Router, @Inject(PLATFORM_ID) private readonly platformId: object) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.redirect(environment.creatorsSiteUrl + this.router.url.replace(/^\/painel\/creators/, '/estudio'));
  }

  protected redirect(url: string): void {
    window.location.replace(url);
  }
}
