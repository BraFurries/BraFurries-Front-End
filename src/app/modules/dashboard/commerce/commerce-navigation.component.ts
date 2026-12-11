import { Component, EventEmitter, Input, Output } from '@angular/core';

/** Shared browse hierarchy for commercial finance and catalog. Permission-filtered tabs
 * and all business actions remain owned by the parent screens. */
@Component({
  selector: 'app-commerce-navigation',
  standalone: false,
  template: `
    <header class="overflow-hidden border-b border-gray-200 bg-white md:rounded-xl md:border">
      <div class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 md:px-4">
        <h1 class="font-amaranth text-lg font-bold leading-tight text-braDark md:text-xl">Gestão Comercial</h1>
        <nav class="grid w-full grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1 sm:w-auto sm:min-w-[240px]" aria-label="Áreas da Gestão Comercial">
          <a routerLink="/painel/gestao-comercial/financeiro"
            [attr.aria-current]="active === 'financeiro' ? 'page' : null"
            [ngClass]="active === 'financeiro' ? 'bg-white text-braPurple shadow-sm' : 'text-gray-600 hover:text-braPurple'"
            class="flex min-h-10 items-center justify-center rounded-md px-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple">
            Financeiro
          </a>
          <a routerLink="/painel/gestao-comercial/catalogo"
            [attr.aria-current]="active === 'catalogo' ? 'page' : null"
            [ngClass]="active === 'catalogo' ? 'bg-white text-braPurple shadow-sm' : 'text-gray-600 hover:text-braPurple'"
            class="flex min-h-10 items-center justify-center rounded-md px-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple">
            Cadastros
          </a>
        </nav>
      </div>
      <ng-container *ngIf="showSections && tabs.length">
        <nav class="hidden flex-wrap gap-1 border-t border-gray-100 bg-gray-50 px-3 py-1 lg:flex" [attr.aria-label]="sectionAriaLabel">
          <button *ngFor="let tab of tabs" type="button" (click)="sectionChange.emit(tab.key)"
            [attr.aria-current]="selectedTab === tab.key ? 'page' : null"
            [ngClass]="selectedTab === tab.key ? 'border-braPurple bg-purple-50 text-braPurple' : 'border-transparent text-gray-600 hover:bg-white hover:text-braPurple'"
            class="min-h-11 rounded-md border-b-2 px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple">
            {{ tab.label }}
          </button>
        </nav>
        <div class="border-t border-gray-100 px-3 py-3 md:px-4">
          <div class="flex flex-wrap items-center gap-2" data-commerce-toolbar>
            <h2 class="sr-only font-archivo text-base font-bold text-braDark lg:not-sr-only lg:min-w-0 lg:flex-1">{{ sectionTitle || activeSectionLabel }}</h2>
            <label class="min-w-[9rem] flex-1 lg:hidden">
              <span class="sr-only">{{ sectionAriaLabel }}</span>
              <select #sectionPicker [value]="selectedTab" (change)="sectionChange.emit(sectionPicker.value)"
                class="min-h-11 w-full min-w-0 rounded-lg border border-purple-100 bg-purple-50 px-2 text-base font-semibold text-braDark">
                <option *ngFor="let tab of tabs" [value]="tab.key" [selected]="selectedTab === tab.key">{{ tab.label }}</option>
              </select>
            </label>
            <button type="button" (click)="refresh.emit()" [attr.aria-label]="refreshLabel" title="Atualizar dados"
              class="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gray-100 px-2 text-sm font-semibold text-braPurple hover:bg-purple-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple">
              <svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M3 21v-5h5"></path>
              </svg>
              <span class="sr-only lg:not-sr-only">Atualizar dados</span>
            </button>
            <ng-content select="[commerce-primary-action]"></ng-content>
          </div>
          <ng-content select="[commerce-search]"></ng-content>
        </div>
      </ng-container>
    </header>
  `
})
export class CommerceNavigationComponent {
  @Input() active: 'financeiro' | 'catalogo' = 'financeiro';
  @Input() tabs: readonly {key: string; label: string}[] = [];
  @Input() selectedTab = '';
  @Input() sectionAriaLabel = 'Seções comerciais';
  @Input() sectionTitle = '';
  @Input() refreshLabel = 'Atualizar dados';
  @Input() showSections = false;
  @Output() sectionChange = new EventEmitter<string>();
  @Output() refresh = new EventEmitter<void>();

  get activeSectionLabel(): string {
    return this.tabs.find(tab => tab.key === this.selectedTab)?.label || '';
  }
}
