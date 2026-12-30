import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreatorClient, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { BrowseList } from './browse-list';
import { civilDate } from './order-progress';
import { PagerComponent } from './pager.component';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

@Component({
  selector: 'studio-clients',
  standalone: true,
  imports: [FormsModule, RouterLink, PagerComponent, StudioHeaderComponent],
  template: `
    <studio-header title="Clientes"></studio-header>
    @if (list.result()?.total || list.applied() || list.filter()) {
      <input type="search" aria-label="Filtrar clientes" placeholder="Filtrar por nome" maxlength="100" [ngModel]="list.filter()" (ngModelChange)="list.filter.set($event)"
        class="mb-5 h-11 lg:h-10 w-full max-w-sm rounded-xl border border-gray-400 bg-white px-3.5">
    }
    @if (list.failed()) {
      <section role="alert" class="rounded-2xl bg-white p-7">
        <h2 class="font-amaranth text-xl font-bold">Não conseguimos carregar os clientes</h2>
        <button type="button" (click)="store.refresh()" class="mt-4 min-h-11 lg:min-h-10 rounded-2xl bg-braPurple px-6 font-bold text-white">Tentar de novo</button>
      </section>
    } @else if (list.result()) {
      <ul class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        @for (client of list.result()!.items; track client.orderId) {
          <li>
            <a [routerLink]="['/estudio/clientes', client.orderId]" class="flex h-full flex-col gap-1 rounded-2xl bg-white p-5 text-braDark no-underline transition-shadow hover:shadow-[0_6px_18px_rgba(59,21,65,.12)] lg:p-4">
              <strong class="break-words font-amaranth text-xl leading-tight">{{ client.name }}</strong>
              <span class="text-gray-600">{{ summary(client) }}</span>
              @if (client.notes) { <span class="mt-2 line-clamp-2 break-words rounded-xl bg-[#fff1c9] px-3 py-2 text-[#5c4300]">{{ client.notes }}</span> }
            </a>
          </li>
        } @empty {
          <li class="rounded-2xl bg-white p-7 text-lg md:col-span-2">{{ list.applied() ? 'Ninguém com esse nome.' : 'Quem encomendar com você aparece aqui, a partir do primeiro pedido.' }}</li>
        }
      </ul>
      <studio-pager [page]="list.page()" [count]="list.pageCount()" (changed)="list.page.set($event)"></studio-pager>
    } @else { <p role="status" class="py-16 text-center text-lg text-gray-600">Carregando clientes…</p> }
  `
})
export class ClientsComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  readonly list = new BrowseList<CreatorClient>(this.store, (filter, page, size) => this.studio.clients(filter, page, size));

  summary(client: CreatorClient): string {
    const total = client.totalOrders === 1 ? '1 pedido' : `${client.totalOrders} pedidos`;
    const open = client.openOrders ? `${client.openOrders} em aberto` : 'nada em aberto';
    return `${total}, ${open}. Último em ${civilDate(client.lastRequestedOn)}`;
  }
}
