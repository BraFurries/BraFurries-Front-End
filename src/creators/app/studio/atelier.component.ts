import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { CreatorArtType, CreatorPace, CreatorStudioService, CreatorVisibility, CreatorWorkflow } from '../../../app/core/services/creator-studio.service';
import { daysLabel } from './order-progress';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';
import { VisibilityOptionsComponent } from './visibility-options.component';

/** What the artist makes and how; the editors are one click away. */
@Component({
  selector: 'studio-atelier',
  standalone: true,
  imports: [RouterLink, StudioHeaderComponent, VisibilityOptionsComponent],
  template: `
    <studio-header title="Meu ateliê"></studio-header>
    @if (failed()) {
      <section role="alert" class="rounded-2xl bg-white p-7">
        <h2 class="font-amaranth text-xl font-bold">Não conseguimos carregar o ateliê</h2>
        <button type="button" (click)="store.refresh()" class="mt-4 min-h-11 lg:min-h-10 rounded-2xl bg-braPurple px-6 font-bold text-white">Tentar de novo</button>
      </section>
    } @else if (data()) {
      <div class="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <section>
          <div class="mb-2.5 flex items-center justify-between gap-3">
            <h2 class="font-amaranth text-xl font-bold">Artes que faço</h2>
            @if (data()!.types.length) { <a routerLink="/estudio/producao/artes" class="py-2 font-bold text-braPurple">Editar artes</a> }
          </div>
          <ul class="rounded-2xl bg-white px-5 py-1.5 lg:px-4">
            @for (type of data()!.types; track type.id) {
              <li class="flex min-h-14 flex-wrap items-center justify-between gap-x-4 border-b border-[#ebe5ef] py-2.5 last:border-0">
                <strong class="min-w-0 break-words font-semibold">{{ type.name }}</strong>
                <span class="text-gray-600">{{ processName(type) }}@if (usual(type.id); as days) {. Costuma levar {{ days }}}</span>
              </li>
            } @empty {
              <li class="py-4"><p class="mb-3">Ícones, ref sheets, stickers: anote o que você faz para escolher em cada pedido.</p>
                <a routerLink="/estudio/producao/artes" class="inline-flex min-h-11 lg:min-h-9 items-center rounded-xl bg-braPurple px-5 font-bold text-white no-underline">Adicionar arte</a></li>
            }
          </ul>
          <h2 class="mb-2.5 mt-6 font-amaranth text-xl font-bold">Mostrar meu andamento</h2>
          <div class="rounded-2xl bg-white px-5 py-4 lg:px-4"><p class="mb-3 text-gray-700">Avise no seu servidor quando um pedido andar e tenha um link com a sua fila.</p>
            <a routerLink="/estudio/producao/andamento" class="inline-flex min-h-11 items-center rounded-xl border-2 border-braPurple/25 px-4 font-bold text-braPurple no-underline hover:border-braPurple lg:min-h-10">Avisos e fila pública</a></div>
          <h2 class="mb-2.5 mt-6 font-amaranth text-xl font-bold">Trazer do Trello</h2>
          <div class="rounded-2xl bg-white px-5 py-4 lg:px-4"><p class="mb-3 text-gray-700">Traga seus pedidos de uma vez, com as filas na ordem em que estão no quadro.</p>
            <a routerLink="/estudio/importar" class="inline-flex min-h-11 items-center rounded-xl border-2 border-braPurple/25 px-4 font-bold text-braPurple no-underline hover:border-braPurple lg:min-h-10">Trazer meu quadro</a></div>
          <h2 class="mb-2.5 mt-6 font-amaranth text-xl font-bold">O que os clientes veem</h2>
          <div class="rounded-2xl bg-white px-5 py-4 lg:px-4">
            @if (visibility(); as value) {
              <p class="mb-2 text-gray-700">Vale para os pedidos em que você não escolher diferente. O nome do pedido e a situação sempre aparecem.</p>
              <studio-visibility-options [value]="value" [disabled]="saving()" (changed)="show($event)"></studio-visibility-options>
              @if (saveFailed()) { <p role="alert" class="mt-2 font-semibold text-[#8f1d1d]">Não deu para salvar. Tente de novo.</p> }
            } @else { <p>Não conseguimos carregar esta parte agora.</p> }
          </div>
        </section>
        <section>
          <div class="mb-2.5 flex items-center justify-between gap-3">
            <h2 class="font-amaranth text-xl font-bold">Meus processos</h2>
            @if (data()!.workflows.length) { <a routerLink="/estudio/producao/processos" class="py-2 font-bold text-braPurple">Editar processos</a> }
          </div>
          <div class="flex flex-col gap-3">
            @for (workflow of data()!.workflows; track workflow.id) {
              <article class="rounded-2xl bg-white p-5 lg:p-4">
                <h3 class="break-words font-amaranth text-xl font-bold leading-tight">{{ workflow.name }}</h3>
                @if (workflow.isDefault) { <p class="text-gray-600">Usado quando a arte não tem processo próprio</p> }
                <ol class="mt-3.5 flex flex-wrap gap-2">
                  @for (step of workflow.steps; track $index) {
                    <li class="flex items-center gap-2 break-words rounded-xl bg-[#f3e2f6] py-1.5 pl-1.5 pr-3 font-medium text-[#4a1851]">
                      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-sm font-bold">{{ $index + 1 }}</span>{{ step.name }}</li>
                  }
                </ol>
              </article>
            } @empty {
              <div class="rounded-2xl bg-white p-5 lg:p-4"><p class="mb-3">Um processo é a sequência de etapas que você segue, do rascunho à entrega. Há modelos prontos para começar.</p>
                <a routerLink="/estudio/producao/processos" class="inline-flex min-h-11 lg:min-h-9 items-center rounded-xl bg-braPurple px-5 font-bold text-white no-underline">Escolher um modelo</a></div>
            }
          </div>
        </section>
      </div>
    } @else { <p role="status" class="py-16 text-center text-lg text-gray-600">Abrindo o ateliê…</p> }
  `
})
export class AtelierComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  readonly data = signal<{ types: CreatorArtType[]; workflows: CreatorWorkflow[]; pace: CreatorPace | null } | null>(null);
  readonly failed = signal(false);
  readonly visibility = signal<CreatorVisibility | null>(null);
  readonly saving = signal(false);
  readonly saveFailed = signal(false);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    toObservable(this.store.source).pipe(
      switchMap((source) => {
        this.failed.set(false);
        return source ? forkJoin({ types: this.studio.artTypes(), workflows: this.studio.workflows(),
          visibility: this.studio.sharingDefaults().pipe(catchError(() => of(null))),
          pace: this.studio.pace(12).pipe(catchError(() => of(null))) })
          .pipe(catchError(() => { this.failed.set(true); return of(null); })) : of(null);
      }), takeUntilDestroyed()
    ).subscribe((data) => {
      this.data.set(data);
      this.visibility.set(data?.visibility ?? null);
      this.saving.set(false);
      this.saveFailed.set(false);
    });
  }

  show(visibility: CreatorVisibility): void {
    const user = this.store.userId();
    this.saving.set(true);
    this.saveFailed.set(false);
    this.studio.saveSharingDefaults(visibility).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => { if (this.store.userId() !== user) return; this.saving.set(false); this.visibility.set(saved); },
      error: () => { if (this.store.userId() !== user) return; this.saving.set(false); this.saveFailed.set(true); }
    });
  }

  /** Only the time actually spent working; nothing until there is some to show. */
  usual(typeId: number): string | null {
    const pace = this.data()?.pace?.types.find((item) => item.artTypeId === typeId)?.sinceStart;
    return pace && pace.days !== null ? daysLabel(pace.days) : null;
  }

  processName(type: CreatorArtType): string {
    const workflows = this.data()?.workflows ?? [];
    return (workflows.find((item) => item.id === type.workflowId) ?? workflows.find((item) => item.isDefault))?.name ?? 'Sem processo';
  }
}
