import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  CommunityContextService,
  ManagedServerTarget
} from '../../../app/core/services/community-context.service';

const ADD_BOT_URL = 'https://discord.com/oauth2/authorize?client_id=1106756281420759051';

/**
 * Entry point of the Coddy panel: the Discord servers the person manages. The
 * Community behind each server is resolved here and never asked for.
 */
@Component({
  selector: 'coddy-servers',
  standalone: true,
  imports: [RouterLink],
  template: `
    <section class="mx-auto max-w-5xl px-6 py-12">
      <h1 class="font-amaranth text-4xl font-bold">Seus servidores</h1>
      <p class="mt-2 text-gray-600">Escolha um servidor para configurar o Coddy.</p>

      @switch (state) {
        @case ('loading') {
          <p class="mt-10 text-gray-500" role="status">Carregando servidores…</p>
        }
        @case ('error') {
          <div class="mt-10 rounded-2xl border border-braMagenta/30 bg-braMagenta/10 p-6" role="alert">
            <p>Não foi possível carregar seus servidores agora.</p>
            <button type="button" (click)="load(true)" class="mt-4 rounded-xl bg-braPurple px-5 py-2 font-bold text-white">Tentar de novo</button>
          </div>
        }
        @case ('empty') {
          <div class="mt-10 rounded-[2rem] border border-gray-100 bg-white p-9 text-center shadow-sm">
            <p class="font-amaranth text-2xl font-bold">Nenhum servidor para configurar</p>
            <p class="mx-auto mt-3 max-w-lg text-gray-600">Aqui aparecem os servidores com o Coddy em que você tem permissão de administração.</p>
            <a [href]="addBotUrl" target="_blank" rel="noopener noreferrer"
              class="mt-6 inline-flex rounded-2xl bg-braCyan px-6 py-3 font-bold text-braDark no-underline transition hover:bg-braDark hover:text-white">Adicionar o Coddy a um servidor <span class="ml-2" aria-hidden="true">↗</span></a>
          </div>
        }
        @default {
          <ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            @for (target of targets; track target.server.guildId) {
              <li>
                <a [routerLink]="['/servidores', target.community.communityId, target.server.guildId]"
                  class="flex items-center gap-4 rounded-[1.5rem] border border-gray-100 bg-white p-5 text-braDark no-underline shadow-sm transition hover:-translate-y-0.5 hover:border-braCyan">
                  @if (target.server.iconUrl) {
                    <img [src]="target.server.iconUrl" alt="" class="h-14 w-14 rounded-2xl object-cover" />
                  } @else {
                    <span class="flex h-14 w-14 items-center justify-center rounded-2xl bg-braPurple/10 font-amaranth text-xl font-bold text-braPurple" aria-hidden="true">{{ initials(target.server.name) }}</span>
                  }
                  <span class="min-w-0">
                    <span class="block truncate font-bold">{{ target.server.name }}</span>
                    <span class="mt-1 flex items-center gap-2 text-xs text-gray-500">
                      <span class="h-2 w-2 rounded-full" [class.bg-emerald-500]="target.server.botOnline" [class.bg-gray-300]="!target.server.botOnline" aria-hidden="true"></span>
                      {{ target.server.botOnline ? 'Coddy online' : 'Coddy offline' }}
                      @if (target.server.memberCount) { · {{ target.server.memberCount }} membros }
                    </span>
                  </span>
                </a>
              </li>
            }
          </ul>
          <a [href]="addBotUrl" target="_blank" rel="noopener noreferrer" class="mt-8 inline-block text-sm font-bold text-braPurple">Adicionar o Coddy a outro servidor ↗</a>
        }
      }
    </section>
  `
})
export class CoddyServersComponent implements OnInit {
  readonly addBotUrl = ADD_BOT_URL;
  state: 'loading' | 'error' | 'empty' | 'ready' = 'loading';
  targets: ManagedServerTarget[] = [];

  constructor(
    private readonly context: CommunityContextService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    this.load(false);
  }

  load(forceRefresh: boolean): void {
    this.state = 'loading';
    this.context.listManagedServerTargets(forceRefresh).subscribe({
      next: ({ available, targets }) => {
        this.targets = targets;
        if (!available && !targets.length) { this.state = 'error'; return; }
        if (!targets.length) { this.state = 'empty'; return; }
        if (targets.length === 1) {
          const only = targets[0];
          this.router.navigate(['/servidores', only.community.communityId, only.server.guildId], { replaceUrl: true });
          return;
        }
        this.state = 'ready';
      },
      error: () => { this.state = 'error'; }
    });
  }

  initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]!.toUpperCase()).join('') || '?';
  }
}
