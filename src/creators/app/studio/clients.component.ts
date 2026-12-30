import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CreatorClient, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { ClientRequestsComponent } from './client-requests.component';
import { BrowseList } from './browse-list';
import { civilDate } from './order-progress';
import { PagerComponent } from './pager.component';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

type Order = 'RECENT' | 'FREQUENT';

@Component({
  selector: 'studio-clients',
  standalone: true,
  imports: [ClientRequestsComponent, FormsModule, RouterLink, PagerComponent, StudioHeaderComponent],
  template: `
    <studio-header title="Clientes"></studio-header>
    <studio-client-requests></studio-client-requests>
    @if (list.result()?.total || list.applied() || list.filter()) {
      <div class="mb-5 flex flex-wrap gap-3">
        <input type="search" aria-label="Filtrar clientes" placeholder="Filtrar por nome" maxlength="100" [ngModel]="list.filter()" (ngModelChange)="list.filter.set($event)"
        class="h-11 lg:h-10 w-full max-w-sm rounded-xl border border-gray-400 bg-white px-3.5">
        <div role="group" aria-label="Ordenar" class="flex gap-2">
          @for (option of orders; track option.id) {
            <button type="button" (click)="sort(option.id)" [attr.aria-pressed]="order() === option.id"
              class="min-h-11 rounded-xl px-3.5 font-semibold transition-colors lg:min-h-10" [class]="order() === option.id ? 'bg-[#3b1541] text-white' : 'bg-[#e6dfec] hover:bg-[#d9cfe1]'">{{ option.label }}</button>
          }
        </div>
      </div>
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
              @if (client.accountName) { <span class="break-words text-[#1c5130]">{{ client.accountName }} acompanha pela conta</span> }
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
  readonly orders: { id: Order; label: string }[] = [{ id: 'RECENT', label: 'Mais recentes' }, { id: 'FREQUENT', label: 'Mais frequentes' }];
  readonly order = signal<Order>('RECENT');
  readonly list = new BrowseList<CreatorClient>(this.store, (filter, page, size) => this.studio.clients(filter, page, size, this.order()), this.order);

  sort(order: Order): void {
    this.list.page.set(1);
    this.order.set(order);
  }

  summary(client: CreatorClient): string {
    const total = client.totalOrders === 1 ? '1 pedido' : `${client.totalOrders} pedidos`;
    const open = client.openOrders ? `${client.openOrders} em aberto` : 'nada em aberto';
    // One order has one date; from two on, how long they have been around matters.
    return client.totalOrders === 1 ? `${total}, ${open}. Pediu em ${civilDate(client.lastRequestedOn)}`
      : `${total} desde ${since(client.firstRequestedOn)}, ${open}. Último em ${civilDate(client.lastRequestedOn)}`;
  }
}

function since(date: string): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}
