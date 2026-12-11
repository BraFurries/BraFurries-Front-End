import { Component, Input } from '@angular/core';

/** Single source of truth for the two permanent commercial section links. */
@Component({
  selector: 'app-commerce-navigation',
  standalone: false,
  template: `
    <header>
      <h1 class="font-amaranth text-2xl font-bold text-braDark sm:text-3xl">Gestão Comercial</h1>
      <p class="text-xs text-gray-600">Operação interna da BraFurries</p>
      <nav class="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap" aria-label="Áreas da Gestão Comercial">
        <a routerLink="/painel/gestao-comercial/financeiro"
          [attr.aria-current]="active === 'financeiro' ? 'page' : null"
          [ngClass]="active === 'financeiro' ? 'bg-braPurple text-white' : 'border border-purple-100 bg-white text-braPurple hover:bg-purple-50'"
          class="flex min-h-11 items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-bold transition sm:px-5">
          Financeiro
        </a>
        <a routerLink="/painel/gestao-comercial/catalogo"
          [attr.aria-current]="active === 'catalogo' ? 'page' : null"
          [ngClass]="active === 'catalogo' ? 'bg-braPurple text-white' : 'border border-purple-100 bg-white text-braPurple hover:bg-purple-50'"
          class="flex min-h-11 items-center justify-center rounded-lg px-3 py-2 text-center text-sm font-bold transition sm:px-5">
          Cadastros
        </a>
      </nav>
    </header>
  `
})
export class CommerceNavigationComponent {
  @Input() active: 'financeiro' | 'catalogo' = 'financeiro';
}
