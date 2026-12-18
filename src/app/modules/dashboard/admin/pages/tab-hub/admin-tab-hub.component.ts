import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { map } from 'rxjs';

export interface AdminTabHubTab { path: string; label: string; icon: string; }
export interface AdminTabHubData { title: string; subtitle: string; navLabel: string; tabs: AdminTabHubTab[]; }

/**
 * Container de abas do Admin que agrupam sub-páginas (ex.: Armazenamento, Coddy Bot).
 * Configurado via `data.hub` da rota. A autorização continua nas páginas filhas e na API.
 */
@Component({
  selector: 'app-admin-tab-hub',
  standalone: true,
  imports: [RouterModule],
  template: `
    @if (hub(); as hub) {
      <section>
        <header class="mb-5 flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between md:p-5">
          <div>
            <h2 class="font-amaranth text-2xl font-bold text-gray-800">{{ hub.title }}</h2>
            <p class="mt-0.5 text-sm text-gray-500">{{ hub.subtitle }}</p>
          </div>
          <nav [attr.aria-label]="hub.navLabel"
               class="grid w-full gap-1 rounded-xl bg-gray-100 p-1 md:w-auto"
               [style.grid-template-columns]="'repeat(' + hub.tabs.length + ', minmax(0, 1fr))'">
            @for (tab of hub.tabs; track tab.path) {
              <a [routerLink]="tab.path"
                 routerLinkActive="!bg-white !text-braPurple shadow-sm"
                 ariaCurrentWhenActive="page"
                 class="flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-5 py-2 text-sm font-bold text-gray-500 transition-all hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-braPurple/40">
                <span aria-hidden="true">{{ tab.icon }}</span> {{ tab.label }}
              </a>
            }
          </nav>
        </header>
        <!-- Hosts das páginas filhas são inline por padrão; block garante o espaçamento. -->
        <div class="[&>*]:block">
          <router-outlet></router-outlet>
        </div>
      </section>
    }
  `
})
export class AdminTabHubComponent {
  readonly hub = toSignal(inject(ActivatedRoute).data.pipe(map(data => data['hub'] as AdminTabHubData | undefined)));
}
