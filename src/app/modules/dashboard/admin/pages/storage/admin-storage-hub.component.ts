import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

/**
 * Container da aba "Armazenamento": agrupa os provedores (R2 e Google Drive)
 * em sub-abas. A autorização continua nos componentes filhos e na API.
 */
@Component({
  selector: 'app-admin-storage-hub',
  standalone: true,
  imports: [RouterModule],
  template: `
    <section class="space-y-4">
      <nav aria-label="Provedores de armazenamento"
           class="inline-flex gap-1 rounded-xl border border-gray-100 bg-white p-1 shadow-sm">
        <a routerLink="r2" routerLinkActive="bg-purple-50 text-braPurple"
           ariaCurrentWhenActive="page"
           class="rounded-lg px-4 py-2 text-sm font-bold text-gray-500 transition-colors hover:text-gray-800">
          R2
        </a>
        <a routerLink="google-drive" routerLinkActive="bg-purple-50 text-braPurple"
           ariaCurrentWhenActive="page"
           class="rounded-lg px-4 py-2 text-sm font-bold text-gray-500 transition-colors hover:text-gray-800">
          Google Drive
        </a>
      </nav>
      <router-outlet></router-outlet>
    </section>
  `
})
export class AdminStorageHubComponent {}
