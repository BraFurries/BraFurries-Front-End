import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { CreatorQueue, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { StudioStore } from './studio-store.service';

/** Separate queues, for artists who keep patrons or fan art apart. Most never need one. */
@Component({
  selector: 'studio-queues',
  standalone: true,
  template: `
    @if (store.queues(); as queues) {
      <div class="rounded-2xl bg-white px-5 py-4 lg:px-4">
        @if (queues.length) {
          <ul class="mb-3">
            <li class="flex min-h-11 items-center border-b border-[#ebe5ef] py-1.5"><strong class="font-semibold">Principal</strong></li>
            @for (queue of queues; track queue.id; let first = $first; let last = $last; let index = $index) {
              <li class="border-b border-[#ebe5ef] py-1.5">
                @if (editing() === queue.id) {
                  <form (submit)="rename($event, queue, name.value)" class="flex flex-wrap items-center gap-2">
                    <input #name [value]="queue.name" maxlength="60" aria-label="Nome da fila" class="h-11 min-w-0 flex-1 rounded-xl border border-gray-400 px-3 lg:h-9">
                    <button type="submit" [disabled]="busy()" class="min-h-11 rounded-xl bg-braPurple px-4 font-bold text-white disabled:opacity-60 lg:min-h-9">Salvar</button>
                    <button type="button" (click)="editing.set(null)" class="min-h-11 px-2 font-bold lg:min-h-9">Cancelar</button>
                  </form>
                } @else if (removing() === queue.id) {
                  <p class="flex flex-wrap items-center gap-2"><span class="basis-full">{{ queue.openOrders ? 'Os pedidos de ' + queue.name + ' voltam para a fila principal.' : 'Excluir ' + queue.name + '?' }}</span>
                    <button type="button" (click)="remove(queue)" [disabled]="busy()" class="min-h-11 rounded-xl bg-[#8f1d1d] px-4 font-bold text-white disabled:opacity-60 lg:min-h-9">Excluir fila</button>
                    <button type="button" (click)="removing.set(null)" class="min-h-11 px-2 font-bold lg:min-h-9">Manter</button></p>
                } @else {
                  <div class="flex flex-wrap items-center justify-between gap-x-3">
                    <span class="min-w-0 break-words"><strong class="font-semibold">{{ queue.name }}</strong><span class="ml-2 text-gray-600">{{ queue.openOrders }} em aberto</span></span>
                    <span class="flex items-center font-semibold text-braPurple">
                      @if (!first) { <button type="button" (click)="move(queues, index, -1)" [disabled]="busy()" [attr.aria-label]="'Subir ' + queue.name" class="min-h-11 min-w-11 lg:min-h-9 lg:min-w-9">↑</button> }
                      @if (!last) { <button type="button" (click)="move(queues, index, 1)" [disabled]="busy()" [attr.aria-label]="'Descer ' + queue.name" class="min-h-11 min-w-11 lg:min-h-9 lg:min-w-9">↓</button> }
                      <button type="button" (click)="editing.set(queue.id); removing.set(null)" [attr.aria-label]="'Renomear ' + queue.name" class="min-h-11 px-2 lg:min-h-9">Renomear</button>
                      <button type="button" (click)="removing.set(queue.id); editing.set(null)" [attr.aria-label]="'Excluir ' + queue.name" class="min-h-11 px-2 lg:min-h-9">Excluir</button>
                    </span>
                  </div>
                }
              </li>
            }
          </ul>
        } @else { <p class="mb-3 text-gray-700">Todos os pedidos estão em uma fila só. Crie outra para separar, por exemplo, Patreon ou fanarts.</p> }
        <form (submit)="add($event, fresh)" class="flex flex-wrap gap-2">
          <input #fresh maxlength="60" autocomplete="off" aria-label="Nome da nova fila" placeholder="Patreon" class="h-11 min-w-0 flex-1 basis-40 rounded-xl border border-gray-400 px-3.5 lg:h-10">
          <button type="submit" [disabled]="busy()" class="min-h-11 rounded-xl border-2 border-braPurple/25 px-4 font-bold text-braPurple disabled:opacity-60 lg:min-h-10">Criar fila</button>
        </form>
        @if (failure()) { <p role="alert" class="mt-2 font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
      </div>
    } @else { <p class="rounded-2xl bg-white px-5 py-4">Não conseguimos carregar esta parte agora.</p> }
  `
})
export class QueuesComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly destroyRef = inject(DestroyRef);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly editing = signal<number | null>(null);
  readonly removing = signal<number | null>(null);

  add(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    if (input.value.trim()) this.save(this.studio.addQueue(input.value.trim()), () => { input.value = ''; });
  }

  rename(event: Event, queue: CreatorQueue, name: string): void {
    event.preventDefault();
    if (name.trim()) this.save(this.studio.renameQueue(queue.id, name.trim()));
  }

  move(queues: CreatorQueue[], index: number, by: number): void {
    const ids = queues.map((queue) => queue.id);
    [ids[index], ids[index + by]] = [ids[index + by], ids[index]];
    this.save(this.studio.reorderQueues(ids));
  }

  remove(queue: CreatorQueue): void { this.save(this.studio.removeQueue(queue.id)); }

  private save(change: Observable<CreatorQueue[]>, done?: () => void): void {
    if (this.busy()) return;
    const user = this.store.userId();
    this.busy.set(true);
    this.failure.set('');
    change.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (queues) => {
        this.busy.set(false);
        if (this.store.userId() !== user) return;
        this.store.queues.set(queues);
        this.editing.set(null);
        this.removing.set(null);
        done?.();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        if (this.store.userId() !== user) return;
        this.failure.set(error instanceof HttpErrorResponse && error.status === 409 && error.error?.message
          ? `${error.error.message}.` : 'Não deu para salvar. Tente de novo.');
      }
    });
  }
}
