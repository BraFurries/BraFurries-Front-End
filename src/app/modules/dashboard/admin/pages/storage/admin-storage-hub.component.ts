import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';

interface StorageProvider { path: string; label: string; icon: string; hint: string; }

/**
 * Container da aba "Armazenamento": agrupa os provedores (R2 e Google Drive)
 * em sub-abas. A autorização continua nos componentes filhos e na API.
 */
@Component({
  selector: 'app-admin-storage-hub',
  standalone: true,
  imports: [RouterModule],
  template: `
    <section>
      <header class="mb-5 flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between md:p-5">
        <div>
          <h2 class="font-amaranth text-2xl font-bold text-gray-800">Armazenamento</h2>
          <p class="mt-0.5 text-sm text-gray-500">Arquivos da plataforma no Cloudflare R2 e no Google Drive institucional.</p>
        </div>
        <nav aria-label="Provedores de armazenamento"
             class="grid w-full grid-cols-2 gap-1 rounded-xl bg-gray-100 p-1 md:w-auto">
          @for (provider of providers; track provider.path) {
            <a [routerLink]="provider.path"
               routerLinkActive="!bg-white !text-braPurple shadow-sm"
               ariaCurrentWhenActive="page"
               [title]="provider.hint"
               class="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 py-2 text-sm font-bold text-gray-500 transition-all hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-braPurple/40">
              <span aria-hidden="true">{{ provider.icon }}</span> {{ provider.label }}
            </a>
          }
        </nav>
      </header>
      <!-- Hosts das páginas filhas são inline por padrão; block garante o espaçamento. -->
      <div class="[&>*]:block">
        <router-outlet></router-outlet>
      </div>
    </section>
  `
})
export class AdminStorageHubComponent {
  readonly providers: StorageProvider[] = [
    { path: 'r2', label: 'Cloudflare R2', icon: '☁️', hint: 'Buckets de objetos da plataforma' },
    { path: 'google-drive', label: 'Google Drive', icon: '📁', hint: 'Conta institucional e pastas gerenciadas' }
  ];
}
