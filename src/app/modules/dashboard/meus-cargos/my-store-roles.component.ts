import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription, timer } from 'rxjs';

import { MyStoreRolesService, OwnedStoreRole } from '../../../core/services/my-store-roles.service';

interface ServerGroup {
  guildId: string;
  guildName: string;
  roles: OwnedStoreRole[];
}

/**
 * "Meus cargos": equippable roles the member bought in Coddy stores, grouped by
 * server. Used by the BraFurries dashboard (/painel/meus-cargos) and the Coddy
 * site (/meus-cargos). The switch records the choice; Coddy applies it in Discord.
 */
@Component({
  selector: 'app-my-store-roles',
  standalone: true,
  template: `
    <section class="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 class="font-amaranth text-4xl font-bold text-gray-900">Meus cargos</h1>
      <p class="mt-2 text-gray-600">
        Cargos que você comprou nas lojas do Coddy. Equipados aparecem no seu perfil do servidor; desequipados ficam guardados com você.
      </p>

      @if (loading) {
        <p class="mt-10 text-gray-500" role="status">Carregando seus cargos…</p>
      } @else if (error) {
        <div class="mt-8 rounded-2xl border border-braMagenta/30 bg-braMagenta/10 p-6" role="alert">
          <p>{{ error }}</p>
          <button type="button" class="mt-4 rounded-xl bg-braPurple px-5 py-2 font-bold text-white" (click)="load()">Tentar de novo</button>
        </div>
      } @else if (!groups.length) {
        <div class="mt-8 rounded-[2rem] border border-gray-100 bg-white p-9 text-center shadow-sm">
          <div class="text-4xl" aria-hidden="true">🎨</div>
          <p class="mt-3 font-amaranth text-2xl font-bold">Nenhum cargo por aqui ainda</p>
          <p class="mx-auto mt-2 max-w-md text-gray-600">Eles aparecem na <code>/eco loja</code> dos servidores como <strong>Cargo equipável</strong>.</p>
        </div>
      } @else {
        @if (actionError) { <p class="mt-6 rounded-xl bg-amber-50 p-3 text-sm text-amber-800" role="alert">{{ actionError }}</p> }
        @for (group of groups; track group.guildId) {
          <div class="mt-8">
            <h2 class="text-sm font-bold uppercase tracking-wider text-gray-500">{{ group.guildName }}</h2>
            <ul class="mt-3 grid gap-3">
              @for (role of group.roles; track role.id) {
                <li class="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                  <span class="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-braPurple/10 text-xl" aria-hidden="true">🎨</span>
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-bold text-gray-900">{{ role.name }}</p>
                    <p class="text-sm" [class]="statusClass(role)">{{ statusText(role) }}</p>
                  </div>
                  <label class="flex cursor-pointer items-center gap-2 text-sm font-bold text-gray-700">
                    <span>{{ role.equipped ? 'Equipado' : 'Guardado' }}</span>
                    <input type="checkbox" role="switch" class="h-5 w-5 accent-braPurple"
                      [attr.aria-label]="(role.equipped ? 'Desequipar ' : 'Equipar ') + role.name"
                      [checked]="role.equipped" [disabled]="busyId === role.id"
                      (change)="toggle(role, $any($event.target).checked)" />
                  </label>
                </li>
              }
            </ul>
          </div>
        }
        <p class="mt-8 text-sm text-gray-500">No Discord, o mesmo vale pelo comando <code>/eco cargos</code>.</p>
      }
    </section>
  `
})
export class MyStoreRolesComponent implements OnInit, OnDestroy {
  groups: ServerGroup[] = [];
  loading = true;
  error = '';
  busyId: number | null = null;
  actionError = '';
  private refresh?: Subscription;
  private polls = 0;

  constructor(private readonly service: MyStoreRolesService) {}

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.refresh?.unsubscribe();
  }

  load(): void {
    this.loading = true;
    this.error = '';
    this.service.list().subscribe({
      next: response => {
        this.loading = false;
        this.polls = 0;
        this.setRoles(response.roles);
      },
      error: () => {
        this.loading = false;
        this.error = 'Não foi possível carregar seus cargos agora.';
      }
    });
  }

  toggle(role: OwnedStoreRole, equipped: boolean): void {
    this.busyId = role.id;
    this.actionError = '';
    this.polls = 0;
    this.service.setEquipped(role.id, equipped).subscribe({
      next: saved => {
        this.busyId = null;
        this.replace(saved);
      },
      error: () => {
        this.busyId = null;
        this.replace({ ...role });
        this.actionError = 'Não foi possível salvar agora. Tente de novo em instantes.';
      }
    });
  }

  statusText(role: OwnedStoreRole): string {
    switch (role.syncStatus) {
      case 'PENDING':
      case 'PROCESSING':
        return role.equipped ? 'Colocando no seu perfil…' : 'Tirando do seu perfil…';
      case 'FAILED':
        return 'O Coddy não conseguiu aplicar. Ele tenta de novo sozinho em alguns minutos.';
      default:
        return role.equipped ? 'No seu perfil do servidor' : 'Guardado com você';
    }
  }

  statusClass(role: OwnedStoreRole): string {
    return role.syncStatus === 'FAILED' ? 'text-amber-700' : 'text-gray-500';
  }

  private replace(saved: OwnedStoreRole): void {
    this.setRoles(this.groups.flatMap(group => group.roles).map(role => role.id === saved.id ? saved : role));
  }

  /** Pending changes are applied by Coddy within moments: poll briefly until they settle. */
  private setRoles(roles: OwnedStoreRole[]): void {
    const groups = new Map<string, ServerGroup>();
    for (const role of roles) {
      const group = groups.get(role.guildId)
        ?? { guildId: role.guildId, guildName: role.guildName || 'Servidor', roles: [] };
      group.roles.push(role);
      groups.set(role.guildId, group);
    }
    this.groups = [...groups.values()];
    this.refresh?.unsubscribe();
    const pending = roles.some(role => role.syncStatus === 'PENDING' || role.syncStatus === 'PROCESSING');
    if (pending && this.polls < 8) {
      this.polls++;
      this.refresh = timer(4000).subscribe(() => this.service.list().subscribe({
        next: response => this.setRoles(response.roles),
        error: () => undefined
      }));
    }
  }
}
