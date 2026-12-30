import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of, switchMap } from 'rxjs';
import { CreatorArtType, CreatorPace, CreatorStudioService, CreatorWorkflow } from '../../../app/core/services/creator-studio.service';
import { daysLabel } from './order-progress';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

/** What the artist makes and how; the editors are one click away. */
@Component({
  selector: 'studio-atelier',
  standalone: true,
  imports: [RouterLink, StudioHeaderComponent],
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

  constructor() {
    toObservable(this.store.source).pipe(
      switchMap((source) => {
        this.failed.set(false);
        return source ? forkJoin({ types: this.studio.artTypes(), workflows: this.studio.workflows(),
          pace: this.studio.pace(12).pipe(catchError(() => of(null))) })
          .pipe(catchError(() => { this.failed.set(true); return of(null); })) : of(null);
      }), takeUntilDestroyed()
    ).subscribe((data) => this.data.set(data));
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
