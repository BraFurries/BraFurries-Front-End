import { Component, inject, input } from '@angular/core';
import { StudioStore } from './studio-store.service';

@Component({
  selector: 'studio-header',
  standalone: true,
  template: `
    <header class="mb-7 flex flex-wrap items-center justify-between gap-4">
      <h1 class="font-amaranth text-3xl font-bold leading-tight text-braDark sm:text-4xl">{{ title() }}</h1>
      <button type="button" (click)="store.creating.set(true)"
        class="min-h-12 rounded-2xl bg-braPurple px-5 font-bold text-white transition hover:bg-[#6b2574]">Novo pedido</button>
    </header>
  `
})
export class StudioHeaderComponent {
  readonly title = input.required<string>();
  readonly store = inject(StudioStore);
}
