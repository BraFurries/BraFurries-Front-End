import { Component, computed, signal } from '@angular/core';
import { StrokeComponent } from '../studio/stroke.component';

/** Invented orders; nothing here is saved or sent. */
const ORDERS = [
  { title: 'Ref sheet do Pingo', client: 'Duda', steps: ['Rascunho', 'Lineart', 'Cores', 'Finalização'], done: 2 },
  { title: 'Badge para convenção', client: 'Teo', steps: ['Rascunho', 'Lineart', 'Cores'], done: 0 },
  { title: 'Figurinhas do Biscoito', client: 'Rafa', steps: ['Rascunhos', 'Cores', 'Recorte'], done: 1 }
];

/** The studio's main gesture, to try before having an account. */
@Component({
  selector: 'creators-demo-order',
  standalone: true,
  imports: [StrokeComponent],
  template: `
    <section aria-label="Experimente o estúdio" class="rounded-3xl bg-white p-6 text-braDark shadow-[0_24px_60px_rgba(20,4,24,.45)] sm:p-7">
      <div class="flex items-start justify-between gap-4">
        <div><h2 class="font-amaranth text-2xl font-bold leading-tight">{{ order().title }}</h2><p class="text-gray-600">{{ order().client }}</p></div>
        <span class="shrink-0 rounded-lg bg-[#f3e2f6] px-3 py-1 font-semibold text-[#5a1e62]">{{ delivered() ? 'Entregue' : current() ?? 'Pronto' }}</span>
      </div>
      <studio-stroke class="mt-5" [value]="done() / order().steps.length" [thick]="true"></studio-stroke>
      <ol class="mt-5 grid gap-1.5" aria-label="Etapas">
        @for (step of order().steps; track step) {
          <li class="flex min-h-10 items-center justify-between rounded-xl px-3.5" [class]="$index === done() ? 'bg-[#fff1c9] font-bold' : 'bg-[#f8f5fa]'">
            {{ step }}<span class="font-normal text-gray-600">{{ $index < done() ? 'Pronta' : $index === done() ? 'Agora' : '' }}</span></li>
        }
      </ol>
      <button type="button" (click)="advance()" class="mt-5 min-h-12 w-full rounded-2xl px-4 text-lg font-bold transition"
        [class]="delivered() ? 'bg-braPurple text-white hover:bg-[#6b2574]' : 'bg-braYellow text-braDark hover:brightness-95'">{{ label() }}</button>
      <p class="sr-only" aria-live="polite">{{ delivered() ? order().title + ' entregue' : '' }}</p>
    </section>
  `
})
export class DemoOrderComponent {
  private readonly index = signal(0);
  readonly order = computed(() => ORDERS[this.index()]);
  readonly done = signal(ORDERS[0].done);
  readonly delivered = signal(false);
  readonly current = computed(() => this.order().steps.at(this.done()) ?? null);
  readonly label = computed(() => this.delivered() ? 'Ver o próximo da fila'
    : this.current() ? `Concluir ${this.current()}` : 'Marcar como entregue');

  advance(): void {
    if (this.delivered()) {
      this.index.update((index) => (index + 1) % ORDERS.length);
      this.done.set(this.order().done);
      this.delivered.set(false);
    } else if (this.current()) this.done.update((done) => done + 1);
    else this.delivered.set(true);
  }
}
