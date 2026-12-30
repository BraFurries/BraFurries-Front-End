import { Component, inject, input } from '@angular/core';
import { StudioStore } from './studio-store.service';

@Component({
  selector: 'studio-header',
  standalone: true,
  template: `
    <header class="mb-5 flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-amaranth text-2xl font-bold leading-tight text-braDark lg:text-[1.75rem]">{{ title() }}</h1>
      <button type="button" (click)="store.startOrder(client())"
        class="min-h-11 lg:min-h-10 rounded-2xl bg-braPurple px-5 font-bold text-white transition hover:bg-[#6b2574]">Novo pedido</button>
    </header>
  `
})
export class StudioHeaderComponent {
  readonly title = input.required<string>();
  /** The client whose page this is, if any. */
  readonly client = input('');
  readonly store = inject(StudioStore);
}
