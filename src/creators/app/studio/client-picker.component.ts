import { Component, computed, inject, model, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { CreatorClient, CreatorStudioService } from '../../../app/core/services/creator-studio.service';

/** Picks someone who already ordered, or takes a new name. The name is what ties orders together. */
@Component({
  selector: 'studio-client-picker',
  standalone: true,
  imports: [FormsModule],
  template: `
    <label for="cliente" class="font-semibold">De quem?</label>
    <div class="relative mt-1.5">
      <input id="cliente" name="clientName" required maxlength="120" autocomplete="off" placeholder="Busque um cliente ou escreva um nome novo"
        role="combobox" aria-autocomplete="list" aria-controls="clientes-sugeridos" aria-describedby="cliente-situacao"
        [attr.aria-expanded]="showing()" [attr.aria-activedescendant]="showing() && active() >= 0 ? 'cliente-' + active() : null"
        [ngModel]="name()" [ngModelOptions]="{ standalone: true }" (ngModelChange)="type($event)"
        (focus)="open.set(true)" (blur)="open.set(false)" (keydown)="key($event)"
        class="h-11 w-full rounded-xl border border-gray-400 px-3.5 lg:h-10">
      <ul id="clientes-sugeridos" role="listbox" aria-label="Clientes" [hidden]="!showing()"
        class="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[#d3c7da] bg-white p-1.5 shadow-lg">
        @for (client of matches(); track client.orderId) {
          <!-- mousedown would take the focus, and with it the list, before the click -->
          <li role="option" [id]="'cliente-' + $index" [attr.aria-selected]="active() === $index" (mousedown)="$event.preventDefault()" (click)="pick(client)"
            class="flex min-h-11 cursor-pointer items-center justify-between gap-4 rounded-lg px-3 py-1.5 hover:bg-[#f1ecf5] lg:min-h-9" [class.bg-[#f1ecf5]]="active() === $index">
            <strong class="min-w-0 break-words font-semibold">{{ client.name }}</strong><span class="shrink-0 text-gray-600">{{ orders(client) }}</span>
          </li>
        }
      </ul>
    </div>
    <div id="cliente-situacao" aria-live="polite">
      @if (known(); as client) {
        <p class="mt-1.5 break-words text-[#1c5130]">Já é cliente, com {{ orders(client) }}.</p>
        @if (client.accountName) { <p class="mt-1 break-words text-[#1c5130]">{{ client.accountName }} acompanha pela conta e vai ver este pedido.</p> }
        @if (client.notes) { <p class="mt-1.5 break-words rounded-xl bg-[#fff1c9] px-3 py-2 text-[#5c4300]">{{ client.notes }}</p> }
        @if (!picked()) { <p class="mt-1 text-gray-600">Se for outra pessoa, diferencie o nome. Por exemplo: {{ client.name }} do Telegram.</p> }
      } @else if (isNew()) { <p class="mt-1.5 text-gray-600">Cliente novo</p> }
    </div>
  `
})
export class ClientPickerComponent {
  readonly name = model.required<string>();
  readonly open = signal(false);
  readonly active = signal(-1);
  readonly picked = signal<CreatorClient | null>(null);
  /** What the last answer was about, so an old answer never describes a newer name. */
  private readonly found = signal<{ query: string; clients: CreatorClient[] } | null>(null);

  readonly matches = computed(() => this.found()?.clients ?? []);
  readonly showing = computed(() => this.open() && !this.picked() && this.matches().length > 0);
  readonly known = computed(() => this.picked()
    ?? this.matches().find((client) => sameName(client.name, this.name())) ?? null);
  readonly isNew = computed(() => !!this.name().trim() && this.found()?.query === this.name().trim() && !this.known());

  constructor() {
    const studio = inject(CreatorStudioService);
    // An empty box offers who orders the most. Without an answer, typing a name still works.
    toObservable(this.name).pipe(
      map((name) => name.trim()), debounceTime(200),
      switchMap((query) => studio.clients(query, 1, 6, 'FREQUENT').pipe(
        map((page) => ({ query, clients: page.items })), catchError(() => of(null)))),
      takeUntilDestroyed()
    ).subscribe((found) => { this.found.set(found); this.active.set(-1); });
  }

  type(name: string): void {
    this.picked.set(null);
    this.open.set(true);
    this.name.set(name);
  }

  pick(client: CreatorClient): void {
    this.picked.set(client);
    this.name.set(client.name);
    this.open.set(false);
  }

  key(event: KeyboardEvent): void {
    if (!this.showing()) return;
    const last = this.matches().length - 1;
    if (event.key === 'ArrowDown') this.active.update((index) => index >= last ? 0 : index + 1);
    else if (event.key === 'ArrowUp') this.active.update((index) => index <= 0 ? last : index - 1);
    else if (event.key === 'Enter' && this.active() >= 0) this.pick(this.matches()[this.active()]);
    // The first Escape closes the list, not the whole form.
    else if (event.key === 'Escape') this.open.set(false);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }

  orders(client: CreatorClient): string { return client.totalOrders === 1 ? '1 pedido' : `${client.totalOrders} pedidos`; }
}

/** The API compares names the same way: no case, no accents. */
function sameName(a: string, b: string): boolean {
  const plain = (text: string) => text.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return plain(a) === plain(b);
}
