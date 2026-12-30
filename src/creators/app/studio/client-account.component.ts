import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, of, switchMap } from 'rxjs';
import { CreatorClient, CreatorClientAccount, CreatorSharing, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { StudioStore } from './studio-store.service';

/** In the client's page: the account that follows this client's orders, or the code to link one. */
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
    } @else if (sharing()) {
      @let data = sharing()!;
      @if (data.clientCode) {
        <p class="mt-1 text-gray-700">Este código vai junto na mensagem do pedido. {{ client().name }} usa uma vez e passa a ver todos os pedidos na própria conta.</p>
        <p class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1"><strong class="rounded-xl bg-[#f8f5fa] px-3.5 py-2 text-lg tracking-wide">{{ data.clientCode }}</strong>
          <button type="button" (click)="newCode()" [disabled]="busy()" class="min-h-11 font-bold text-braPurple disabled:opacity-60 lg:min-h-9">Trocar código</button></p>
        <p class="mt-1 text-gray-600">Trocar anula o anterior. Use se ele foi parar com outra pessoa.</p>
      } @else {
        <p class="mt-1 text-gray-700">Com um código, {{ client().name }} vê todos os pedidos na própria conta da BraFurries.</p>
        <button type="button" (click)="newCode()" [disabled]="busy()" class="mt-2 min-h-11 rounded-xl border-2 border-braPurple/25 px-4 font-bold text-braPurple hover:border-braPurple disabled:opacity-60 lg:min-h-10">Criar código</button>
      }
      @if (codeFailed()) { <p role="alert" class="mt-2 font-semibold text-[#8f1d1d]">Não deu para salvar. Tente de novo.</p> }
    }
  `
})
export class ClientAccountComponent {
  readonly client = input.required<CreatorClient>();
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly destroyRef = inject(DestroyRef);
  readonly sharing = signal<CreatorSharing | null>(null);
  readonly busy = signal(false);
  readonly codeFailed = signal(false);
  readonly failed = signal(false);
  readonly confirming = signal(false);
  readonly linked = computed(() => this.sharing()?.account ?? null);

  constructor() {
    toObservable(computed(() => ({ source: this.store.source(), id: this.client().orderId }))).pipe(
      switchMap(({ source, id }) => {
        this.failed.set(false);
        this.confirming.set(false);
        this.busy.set(false);
        this.codeFailed.set(false);
        return source ? this.studio.sharing(id).pipe(catchError(() => { this.failed.set(true); return of(null); })) : of(null);
      }), takeUntilDestroyed()
    ).subscribe((sharing) => this.sharing.set(sharing));
  }

  newCode(): void {
    const key = this.key();
    this.busy.set(true);
    this.codeFailed.set(false);
    this.studio.newClientCode(this.client().orderId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (sharing) => { if (key !== this.key()) return; this.busy.set(false); this.sharing.set(sharing); },
      error: () => { if (key !== this.key()) return; this.busy.set(false); this.codeFailed.set(true); }
    });
  }

  private key(): string { return `${this.store.userId()}:${this.client().orderId}`; }

  unlink(account: CreatorClientAccount): void {
    this.store.settleAccount(account, this.studio.removeAccount(account.id), `${account.name} não acompanha mais os pedidos de ${this.client().name}.`);
  }
}
