import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, of, switchMap } from 'rxjs';
import { orderLink } from '../../../app/core/services/creator-orders.service';
import { CreatorPublicMode, CreatorSharing, CreatorStudioService, CreatorVisibility } from '../../../app/core/services/creator-studio.service';
import { TrackedOrderComponent } from '../../../app/modules/order-tracking/tracked-order.component';
import { clientMessage } from './client-message';
import { StudioStore } from './studio-store.service';
import { VisibilityOptionsComponent } from './visibility-options.component';

/** In the open order: the message with the client's link and code, and what they see through it or in their account. */
@Component({
  selector: 'studio-order-sharing',
  standalone: true,
  imports: [TrackedOrderComponent, VisibilityOptionsComponent],
  template: `
    <h3 class="font-amaranth text-xl font-bold">Para o cliente acompanhar</h3>
    @if (sharing(); as data) {
      @if (data.linkToken) {
        @if (data.account; as account) {
          <p class="mt-2 break-words rounded-xl bg-[#dff3e4] px-3.5 py-2.5 text-[#1c5130]"><strong>{{ account.name }}</strong> {{ data.hiddenFromAccount ? 'acompanha este cliente, mas não vê este pedido.' : 'acompanha este pedido pela conta.' }}</p>
        }
        <p class="mt-1 text-gray-700">{{ data.clientCode ? 'O link mostra só este pedido e não pede conta. O código vale uma vez e leva todos os pedidos para a conta do cliente.' : 'Quem tem o link vê o andamento, sem precisar de conta.' }}</p>
        <div class="mt-2 whitespace-pre-line break-words rounded-xl bg-[#f8f5fa] px-3.5 py-3" #message tabindex="-1">{{ text() }}</div>
        <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" (click)="copy(message)" class="min-h-11 rounded-xl bg-braPurple px-4 font-bold text-white lg:min-h-10">{{ copied() ? 'Copiada' : 'Copiar mensagem' }}</button>
          <button type="button" (click)="english.set(!english())" class="min-h-11 font-semibold text-braPurple lg:min-h-9">{{ english() ? 'Em português' : 'Em inglês' }}</button>
          @if (!data.clientCode && !data.account) { <button type="button" (click)="createLink()" [disabled]="busy()" class="min-h-11 font-semibold text-braPurple disabled:opacity-60 lg:min-h-9">Criar código</button> }
          @if (!cancelling()) { <button type="button" (click)="cancelling.set(true)" class="min-h-11 font-semibold text-braPurple lg:min-h-9">Cancelar link</button> }
        </div>
        @if (cancelling()) {
          <p class="mt-1 flex flex-wrap items-center gap-2 rounded-xl bg-[#fdf3f3] px-3.5 py-2.5"><span class="basis-full">{{ data.clientCode ? 'O link e o código param de funcionar de vez.' : 'O endereço atual para de funcionar de vez.' }}</span>
            <button type="button" (click)="cancelLink()" [disabled]="busy()" class="min-h-11 rounded-xl bg-[#8f1d1d] px-4 font-bold text-white disabled:opacity-60 lg:min-h-9">Cancelar link</button>
            <button type="button" (click)="cancelling.set(false)" class="min-h-11 px-2 font-bold lg:min-h-9">Manter</button></p>
        }
      } @else {
        @if (data.account; as account) {
          <p class="mt-2 break-words rounded-xl bg-[#dff3e4] px-3.5 py-2.5 text-[#1c5130]"><strong>{{ account.name }}</strong> {{ data.hiddenFromAccount ? 'acompanha este cliente, mas não vê este pedido.' : 'acompanha este pedido pela conta.' }}</p>
        }
        <p class="mt-1 text-gray-700">Um link privado mostra o andamento sem o cliente precisar de conta.</p>
        <button type="button" (click)="createLink()" [disabled]="busy()" class="mt-2 min-h-11 rounded-xl border-2 border-braPurple/25 px-4 font-bold text-braPurple hover:border-braPurple disabled:opacity-60 lg:min-h-10">Criar link</button>
      }

      <details class="mt-3 rounded-xl bg-[#f6f4f9] px-4">
        <summary class="cursor-pointer py-3 font-semibold text-braPurple">O que o cliente vê</summary>
        <div class="pb-4">
          <studio-visibility-options [value]="data.visibility" [disabled]="busy()" (changed)="show($event)"></studio-visibility-options>
          @if (data.account) {
            <label class="flex min-h-11 cursor-pointer items-center gap-3 py-1 lg:min-h-9"><input type="checkbox" class="h-5 w-5 shrink-0 accent-braPurple" [checked]="data.hiddenFromAccount" [disabled]="busy()" (change)="hide($any($event.target))">
              <span>Esconder da conta do cliente<span class="block text-sm text-gray-600">O link, se existir, continua funcionando.</span></span></label>
          }
          <p class="mb-2 mt-4 font-semibold">Fica assim</p>
          <div class="rounded-xl bg-white p-4"><p class="mb-3 break-words font-amaranth text-xl font-bold leading-tight">{{ data.preview.title }}</p><app-tracked-order [order]="data.preview"></app-tracked-order></div>
          <p class="mt-2 text-sm text-gray-600">Nome do cliente, descrição, anotações e referências nunca aparecem.</p>
        </div>
      </details>
      @if (data.shownPublicly) {
        <fieldset class="mt-6 flex flex-col gap-2" [disabled]="busy()">
          <legend class="mb-2 font-amaranth text-xl font-bold">No Discord e na fila pública</legend>
          @for (option of publicModes; track option.mode) {
            <label class="flex cursor-pointer items-start gap-3 rounded-xl bg-[#f6f4f9] px-3.5 py-2.5"><input type="radio" name="public-mode" class="mt-0.5 h-5 w-5 shrink-0 accent-braPurple" [checked]="data.publicMode === option.mode" (change)="showPublicly(option.mode, $any($event.target))">
              <span class="min-w-0"><strong class="block font-semibold">{{ option.label }}</strong><span class="block break-words text-gray-600">{{ option.mode === 'NAME' ? 'Aparece como ' + data.preview.title : option.hint }}</span></span></label>
          }
        </fieldset>
      }
      @if (failure()) { <p role="alert" class="mt-2 font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
      <p aria-live="polite" class="sr-only">{{ copied() ? 'Mensagem copiada' : '' }}</p>
    } @else if (failed()) {
      <p role="alert" class="mt-1">Não conseguimos carregar esta parte. <button type="button" (click)="attempt.set(attempt() + 1)" class="py-1 font-bold text-braPurple">Tentar de novo</button></p>
    } @else { <p role="status" class="mt-1 text-gray-600">Carregando…</p> }
  `
})
export class OrderSharingComponent {
  readonly orderId = input.required<number>();
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly destroyRef = inject(DestroyRef);

  readonly sharing = signal<CreatorSharing | null>(null);
  readonly failed = signal(false);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly copied = signal(false);
  readonly cancelling = signal(false);
  readonly publicModes: { mode: CreatorPublicMode; label: string; hint: string }[] = [
    { mode: 'NAME', label: 'Com o nome do pedido', hint: '' },
    { mode: 'ANONYMOUS', label: 'Anônimo', hint: 'Aparece só o tipo de arte' },
    { mode: 'HIDDEN', label: 'Não aparecer', hint: 'Sem aviso no canal e fora da fila' }
  ];
  readonly attempt = signal(0);
  readonly english = signal(false);
  readonly text = computed(() => {
    const data = this.sharing();
    return data?.linkToken ? clientMessage(orderLink(data.linkToken), data.clientCode, this.english() ? 'en' : 'pt') : '';
  });
  private shown = '';

  constructor() {
    toObservable(computed(() => ({ id: this.orderId(), source: this.store.source(), attempt: this.attempt() }))).pipe(
      switchMap(({ id, source }) => {
        const key = source ? `${source.user}:${id}` : '';
        // Another order or another account never shows the previous one's link.
        if (key !== this.shown) { this.shown = key; this.sharing.set(null); this.busy.set(false); this.cancelling.set(false); this.copied.set(false); this.failure.set(''); }
        this.failed.set(false);
        return source ? this.studio.sharing(id).pipe(catchError(() => { this.sharing.set(null); this.failed.set(true); return of(null); })) : of(null);
      }), takeUntilDestroyed()
    ).subscribe((data) => { if (data) this.sharing.set(data); });
  }

  createLink(): void { this.save(this.studio.createOrderLink(this.orderId())); }
  cancelLink(): void { this.save(this.studio.cancelOrderLink(this.orderId())); }

  show(visibility: CreatorVisibility): void {
    this.save(this.studio.saveSharing(this.orderId(), { ...visibility, hiddenFromAccount: this.sharing()!.hiddenFromAccount }));
  }

  hide(box: HTMLInputElement): void {
    const hiddenFromAccount = box.checked;
    box.checked = this.sharing()!.hiddenFromAccount;
    this.save(this.studio.saveSharing(this.orderId(), { ...this.sharing()!.visibility, hiddenFromAccount }));
  }

  showPublicly(mode: CreatorPublicMode, box: HTMLInputElement): void {
    const id = this.orderId();
    // The server's answer checks the option; until then the previous one stays.
    box.checked = false;
    const current = box.closest('fieldset')?.querySelectorAll<HTMLInputElement>('input')[this.publicModes.findIndex((option) => option.mode === this.sharing()!.publicMode)];
    if (current) current.checked = true;
    this.save(this.studio.setPublicMode(id, mode).pipe(switchMap(() => this.studio.sharing(id))));
  }

  copy(message: HTMLElement): void {
    const done = () => { this.copied.set(true); setTimeout(() => this.copied.set(false), 2500); };
    // Without clipboard access the message stays selected, ready for the usual shortcut.
    const fallback = () => { getSelection()?.selectAllChildren(message); this.failure.set('Não deu para copiar sozinho. A mensagem está selecionada: use Ctrl+C.'); };
    this.failure.set('');
    if (navigator.clipboard) navigator.clipboard.writeText(this.text()).then(done, fallback); else fallback();
  }

  private save(change: Observable<CreatorSharing>): void {
    if (this.busy()) return;
    const key = this.shown;
    this.busy.set(true);
    this.failure.set('');
    change.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (data) => { if (key !== this.shown) return; this.busy.set(false); this.cancelling.set(false); this.copied.set(false); this.sharing.set(data); },
      error: () => { if (key !== this.shown) return; this.busy.set(false); this.failure.set('Não deu para salvar a mudança. Tente de novo.'); }
    });
  }
}
