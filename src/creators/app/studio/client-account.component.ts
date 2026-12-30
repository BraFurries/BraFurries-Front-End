import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, map, of, switchMap } from 'rxjs';
import { CreatorClient, CreatorClientAccount, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { StudioStore } from './studio-store.service';

/** In the client's page: which account follows this client's orders, if any. */
@Component({
  selector: 'studio-client-account',
  standalone: true,
  template: `
    <h2 class="font-amaranth text-xl font-bold">Conta do cliente</h2>
    @if (failed()) { <p role="alert" class="mt-1">Não conseguimos carregar esta parte.</p> }
    @else if (linked()) {
      @let account = linked()!;
      <p class="mt-1 break-words"><strong>{{ account.name }}</strong>@if (account.username !== account.name) { ({{ account.username }})} vê os pedidos de {{ client().name }} em “Minhas encomendas”, na BraFurries.</p>
      <p class="mt-1 text-gray-600">Para esconder um deles, abra o pedido. Trocar o nome do cliente nos pedidos desfaz o vínculo.</p>
      @if (confirming()) {
        <p class="mt-3 flex flex-wrap items-center gap-2"><span class="basis-full">{{ account.name }} deixa de ver os pedidos pela conta. Os links continuam funcionando.</span>
          <button type="button" (click)="unlink(account)" [disabled]="store.busyId() !== null" class="min-h-11 rounded-xl bg-[#8f1d1d] px-4 font-bold text-white disabled:opacity-60 lg:min-h-9">Desvincular</button>
          <button type="button" (click)="confirming.set(false)" class="min-h-11 px-2 font-bold lg:min-h-9">Manter</button></p>
      } @else { <button type="button" (click)="confirming.set(true)" class="mt-1 min-h-11 font-bold text-braPurple lg:min-h-9">Desvincular</button> }
    } @else if (accounts()) {
      <p class="mt-1 text-gray-700">Mande o link de um pedido. Quando {{ client().name }} pedir para acompanhar pela conta, você confirma aqui.</p>
    }
  `
})
export class ClientAccountComponent {
  readonly client = input.required<CreatorClient>();
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  readonly accounts = signal<CreatorClientAccount[] | null>(null);
  readonly failed = signal(false);
  readonly confirming = signal(false);
  readonly linked = computed(() => this.accounts()?.find((account) => account.status === 'LINKED') ?? null);

  constructor() {
    toObservable(computed(() => ({ source: this.store.source(), id: this.client().orderId }))).pipe(
      switchMap(({ source, id }) => {
        this.failed.set(false);
        this.confirming.set(false);
        return source ? this.studio.sharing(id).pipe(map((sharing) => sharing.accounts), catchError(() => { this.failed.set(true); return of(null); })) : of(null);
      }), takeUntilDestroyed()
    ).subscribe((accounts) => this.accounts.set(accounts));
  }

  unlink(account: CreatorClientAccount): void {
    this.store.settleAccount(account, this.studio.removeAccount(account.id), `${account.name} não acompanha mais os pedidos de ${this.client().name}.`);
  }
}
