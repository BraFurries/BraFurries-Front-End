import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, of, switchMap } from 'rxjs';
import { publicQueueLink } from '../../../app/core/services/creator-public-queue.service';
import { CreatorPublicQueueSettings, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { StudioStore } from './studio-store.service';

/** The page with the whole queue: off until the artist opens it. */
@Component({
  selector: 'studio-public-queue',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="rounded-2xl bg-white p-5 sm:p-6">
      <div class="flex items-center justify-between gap-3"><h2 class="font-amaranth text-xl font-bold">Fila pública</h2>
        @if (saved()?.enabled) { <span class="rounded-lg bg-[#dff3e4] px-2.5 py-0.5 font-semibold text-[#1c5130]">Ligada</span> }</div>
      @if (saved(); as settings) {
        <p class="mt-1 text-gray-700">{{ settings.enabled ? showing() : 'Um link com toda a sua fila, para fixar no servidor ou pôr no seu perfil.' }}</p>
        @if (settings.enabled) {
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <a #link [href]="address()" target="_blank" rel="noopener" class="min-w-0 flex-1 basis-56 break-all rounded-xl bg-[#f6f4f9] px-3.5 py-2.5 font-semibold text-braPurple">{{ short(settings.handle) }}</a>
            <button type="button" (click)="copy(link)" class="min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white lg:min-h-10">{{ copied() ? 'Copiado' : 'Copiar' }}</button>
          </div>
        }
        <form (ngSubmit)="save(true)" class="mt-4 flex flex-col gap-4">
          <label class="flex flex-col gap-1.5 font-semibold">Endereço
            <span class="flex items-center rounded-xl border border-gray-400 pl-3.5 font-normal focus-within:outline focus-within:outline-2 focus-within:outline-braPurple"><span class="text-gray-600">/fila/</span>
              <input name="handle" [(ngModel)]="handle" maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false" class="h-11 min-w-0 flex-1 rounded-r-xl pr-3 outline-none lg:h-10"></span>
            @if (settings.enabled && handle.trim().toLowerCase() !== settings.handle) { <span class="font-normal text-[#5c4300]">O endereço antigo para de funcionar.</span> }</label>
          <label class="flex flex-col gap-1.5 font-semibold">Recado no topo
            <textarea name="message" [(ngModel)]="message" rows="2" maxlength="300" placeholder="Comissões fechadas até eu terminar a fila!" class="rounded-xl border border-gray-400 px-3.5 py-2.5 font-normal"></textarea></label>
          @if (failure()) { <p role="alert" class="font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="submit" [disabled]="busy()" class="min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white disabled:opacity-60 lg:min-h-10">{{ settings.enabled ? 'Salvar' : 'Ligar fila pública' }}</button>
            @if (settings.enabled) { <button type="button" (click)="save(false)" [disabled]="busy()" class="min-h-11 font-semibold text-braPurple disabled:opacity-60 lg:min-h-10">Desligar</button> }
            <span role="status" class="text-gray-600">{{ done() }}</span>
          </div>
        </form>
      } @else if (failed()) {
        <p role="alert" class="mt-1">Não conseguimos carregar esta parte. <button type="button" (click)="attempt.set(attempt() + 1)" class="py-1 font-bold text-braPurple">Tentar de novo</button></p>
      } @else { <p role="status" class="mt-1 text-gray-600">Carregando…</p> }
    </section>
  `
})
export class PublicQueueComponent {
  private readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly destroyRef = inject(DestroyRef);
  readonly saved = signal<CreatorPublicQueueSettings | null>(null);
  readonly failed = signal(false);
  readonly attempt = signal(0);
  readonly busy = signal(false);
  readonly copied = signal(false);
  readonly failure = signal('');
  readonly done = signal('');
  readonly address = computed(() => publicQueueLink(this.saved()?.handle ?? ''));
  readonly showing = computed(() => {
    const orders = this.saved()?.openOrders ?? 0;
    return orders === 1 ? 'Mostra 1 pedido em aberto.' : `Mostra ${orders} pedidos em aberto.`;
  });
  handle = '';
  message = '';

  constructor() {
    toObservable(computed(() => ({ user: this.store.source()?.user ?? null, attempt: this.attempt() }), { equal: (a, b) => a.user === b.user && a.attempt === b.attempt })).pipe(
      switchMap(({ user }) => {
        this.saved.set(null);
        this.failed.set(false);
        this.busy.set(false);
        return user === null ? of(null) : this.studio.publicQueue().pipe(catchError(() => { this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed()
    ).subscribe((settings) => { if (settings) this.show(settings); });
  }

  short(handle: string): string { return publicQueueLink(handle).replace(/^https?:\/\//, ''); }

  save(enabled: boolean): void {
    const handle = this.handle.trim().toLowerCase();
    if (this.busy()) return;
    this.done.set('');
    if (!/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(handle)) { this.failure.set('Use de 3 a 30 letras sem acento, números ou hífens no endereço.'); return; }
    const user = this.store.userId();
    this.busy.set(true);
    this.failure.set('');
    this.studio.savePublicQueue({ enabled, handle, message: this.message.trim() || null }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (settings) => { if (this.store.userId() !== user) return; this.busy.set(false); this.show(settings); this.done.set(enabled ? 'Salvo.' : 'Fila desligada.'); },
      error: (error: unknown) => {
        if (this.store.userId() !== user) return;
        this.busy.set(false);
        this.failure.set(error instanceof HttpErrorResponse && error.status === 409 ? 'Esse endereço já é de outra pessoa. Escolha outro.' : 'Não deu para salvar. Tente de novo.');
      }
    });
  }

  copy(link: HTMLElement): void {
    const done = () => { this.copied.set(true); setTimeout(() => this.copied.set(false), 2500); };
    const fallback = () => { getSelection()?.selectAllChildren(link); this.failure.set('Não deu para copiar sozinho. O link está selecionado: use Ctrl+C.'); };
    this.failure.set('');
    if (navigator.clipboard) navigator.clipboard.writeText(this.address()).then(done, fallback); else fallback();
  }

  private show(settings: CreatorPublicQueueSettings): void {
    this.saved.set(settings);
    this.handle = settings.handle;
    this.message = settings.message ?? '';
  }
}
