import { AfterViewInit, Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';
import { CreatorSearchResult, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { STATUS_LABELS } from './order-progress';

/** Finds an order or a client from anywhere in the studio. */
@Component({
  selector: 'studio-search',
  standalone: true,
  imports: [FormsModule],
  template: `
    <dialog #dialog (cancel)="closed.emit()" aria-label="Buscar no estúdio"
      class="mx-auto mt-[8vh] max-h-[80vh] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl bg-white p-4 text-braDark backdrop:bg-[#260e2a]/60 sm:p-5">
      <div class="flex gap-2">
        <input type="search" autofocus aria-label="Pedido ou cliente" placeholder="Pedido ou cliente" maxlength="100" autocomplete="off" [ngModel]="text()" (ngModelChange)="text.set($event)"
          class="h-12 min-w-0 flex-1 rounded-xl border border-gray-400 px-3.5 text-lg">
        <button type="button" (click)="closed.emit()" class="min-h-11 lg:min-h-10 rounded-xl px-3 font-bold text-braPurple">Fechar</button>
      </div>
      <div aria-live="polite">
        @if (failed()) { <p class="px-1 pt-4 font-semibold text-[#8f1d1d]">A busca falhou. Tente de novo em instantes.</p> }
        @if (result(); as found) {
          @if (!found.orders.length && !found.clients.length) { <p class="px-1 pt-4">Nada encontrado.</p> }
          @if (found.clients.length) {
            <h2 class="px-3 pb-1 pt-5 font-amaranth text-lg font-bold">Clientes</h2>
            @for (client of found.clients; track client.orderId) {
              <button type="button" (click)="openClient(client.orderId)" class="flex min-h-11 lg:min-h-10 w-full items-center rounded-xl px-3 py-2 text-left font-semibold hover:bg-[#f1ecf5]"><span class="min-w-0 break-words">{{ client.name }}</span></button>
            }
          }
          @if (found.orders.length) {
            <h2 class="px-3 pb-1 pt-5 font-amaranth text-lg font-bold">Pedidos</h2>
            @for (order of found.orders; track order.id) {
              <button type="button" (click)="openOrder(order.id)" class="flex min-h-14 w-full items-center justify-between gap-4 rounded-xl px-3 py-2 text-left hover:bg-[#f1ecf5]">
                <span class="min-w-0"><strong class="block break-words font-semibold">{{ order.title }}</strong><span class="text-gray-600">{{ order.clientName }}</span></span>
                <span class="shrink-0 text-gray-600">{{ labels[order.status] }}</span>
              </button>
            }
          }
        }
      </div>
    </dialog>
  `
})
export class SearchComponent implements AfterViewInit {
  readonly closed = output<void>();
  readonly text = signal('');
  readonly result = signal<CreatorSearchResult | null>(null);
  readonly failed = signal(false);
  readonly labels = STATUS_LABELS;
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly router = inject(Router);

  constructor() {
    const studio = inject(CreatorStudioService);
    toObservable(this.text).pipe(
      map((text) => text.trim()), debounceTime(250), tap(() => this.failed.set(false)),
      switchMap((text) => text.length < 2 ? of(null)
        : studio.search(text).pipe(catchError(() => { this.failed.set(true); return of(null); }))),
      takeUntilDestroyed()
    ).subscribe((result) => this.result.set(result));
  }

  ngAfterViewInit(): void { this.dialog().nativeElement.showModal(); }

  openOrder(id: number): void {
    this.closed.emit();
    void this.router.navigate(['/estudio/pedido', id]);
  }

  openClient(orderId: number): void {
    this.closed.emit();
    void this.router.navigate(['/estudio/clientes', orderId]);
  }
}
