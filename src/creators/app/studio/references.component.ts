import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CreatorReferenceItem, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { BrowseList } from './browse-list';
import { PagerComponent } from './pager.component';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

/** Links only: nothing is loaded from the other sites until the artist opens one. */
@Component({
  selector: 'studio-references',
  standalone: true,
  imports: [FormsModule, PagerComponent, StudioHeaderComponent],
  template: `
    <studio-header title="Referências"></studio-header>
    @if (list.result()?.total || list.applied() || list.filter()) {
      <input type="search" aria-label="Filtrar referências" placeholder="Filtrar por nome, pedido ou cliente" maxlength="100" [ngModel]="list.filter()" (ngModelChange)="list.filter.set($event)"
        class="mb-5 h-11 lg:h-10 w-full max-w-sm rounded-xl border border-gray-400 bg-white px-3.5">
    }
    @if (list.failed()) {
      <section role="alert" class="rounded-2xl bg-white p-7">
        <h2 class="font-amaranth text-xl font-bold">Não conseguimos carregar as referências</h2>
        <button type="button" (click)="store.refresh()" class="mt-4 min-h-11 lg:min-h-10 rounded-2xl bg-braPurple px-6 font-bold text-white">Tentar de novo</button>
      </section>
    } @else if (list.result()) {
      <ul class="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        @for (reference of list.result()!.items; track reference.id) {
          <li class="flex flex-col items-start gap-1 rounded-2xl bg-white p-5 lg:p-4">
            <a [href]="reference.url" target="_blank" rel="noopener noreferrer" class="break-words font-amaranth text-xl font-bold leading-tight text-braPurple">{{ reference.label || host(reference.url) }}</a>
            @if (reference.label) { <span class="text-gray-600">{{ host(reference.url) }}</span> }
            <button type="button" (click)="open(reference.commissionId)" class="mt-auto min-h-11 lg:min-h-9 break-words pt-2 text-left font-semibold hover:text-braPurple">{{ reference.commissionTitle }}, de {{ reference.clientName }}</button>
          </li>
        } @empty {
          <li class="rounded-2xl bg-white p-7 text-lg md:col-span-2">{{ list.applied() ? 'Nenhuma referência encontrada.' : 'Os links de referência que você guardar nos pedidos aparecem aqui, todos juntos.' }}</li>
        }
      </ul>
      <studio-pager [page]="list.page()" [count]="list.pageCount()" (changed)="list.page.set($event)"></studio-pager>
    } @else { <p role="status" class="py-16 text-center text-lg text-gray-600">Carregando referências…</p> }
  `
})
export class ReferencesComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly router = inject(Router);
  readonly list = new BrowseList<CreatorReferenceItem>(this.store, (filter, page, size) => this.studio.allReferences(filter, page, size));

  host(url: string): string {
    try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; }
  }

  open(id: number): void { void this.router.navigate([], { queryParams: { pedido: id }, queryParamsHandling: 'merge' }); }
}
