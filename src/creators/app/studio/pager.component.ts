import { Component, input, output } from '@angular/core';

@Component({
  selector: 'studio-pager',
  standalone: true,
  template: `
    @if (count() > 1) {
      <nav aria-label="Páginas" class="mt-5 flex items-center gap-4">
        <button type="button" (click)="changed.emit(page() - 1)" [disabled]="page() <= 1" class="min-h-11 lg:min-h-9 rounded-xl bg-white px-4 font-bold text-braPurple disabled:opacity-50">Anterior</button>
        <span>{{ page() }} de {{ count() }}</span>
        <button type="button" (click)="changed.emit(page() + 1)" [disabled]="page() >= count()" class="min-h-11 lg:min-h-9 rounded-xl bg-white px-4 font-bold text-braPurple disabled:opacity-50">Próxima</button>
      </nav>
    }
  `
})
export class PagerComponent {
  readonly page = input.required<number>();
  readonly count = input.required<number>();
  readonly changed = output<number>();
}
