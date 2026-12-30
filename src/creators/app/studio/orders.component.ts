import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import { Component, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, forkJoin, map, of, switchMap } from 'rxjs';
import {
  CreatorArtType, CreatorCommission, CreatorCommissionPage, CreatorCommissionStatus, CreatorStudioService, CreatorWorkflow
} from '../../../app/core/services/creator-studio.service';
import { CreatorStageBoardComponent } from '../../../app/modules/dashboard/creators/creator-stage-board.component';
import { CreatorStudioScreensModule } from '../../../app/modules/dashboard/creators/creator-studio.module';
import { STATUS_LABELS, civilDate, dueLabel, localToday, progressOf, stageLabel } from './order-progress';
import { PagerComponent } from './pager.component';
import { QueueTabsComponent } from './queue-tabs.component';
import { StrokeComponent } from './stroke.component';
import { StudioHeaderComponent } from './studio-header.component';
import { StudioStore } from './studio-store.service';

type View = 'situacao' | 'etapas' | 'lista' | 'entregues';
type Grouping = 'none' | 'type' | 'stage';
interface Column { status: CreatorCommissionStatus; label: string; items: CreatorCommission[]; total: number; }

const VIEWS: { id: View; label: string }[] = [
  { id: 'situacao', label: 'Por situação' }, { id: 'etapas', label: 'Por etapa' },
  { id: 'lista', label: 'Lista' }, { id: 'entregues', label: 'Entregues' }
];
const BOARD: CreatorCommissionStatus[] = ['QUEUED', 'IN_PROGRESS', 'WAITING', 'PAUSED'];
const PAGE_SIZE = 25;

/** The same orders, seen by situation, by step or as a list. */
@Component({
  selector: 'studio-orders',
  standalone: true,
  imports: [CdkDrag, CdkDropList, CdkDropListGroup, FormsModule, CreatorStudioScreensModule, PagerComponent, QueueTabsComponent, StrokeComponent, StudioHeaderComponent],
  templateUrl: './orders.component.html'
})
export class OrdersComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly stageBoard = viewChild(CreatorStageBoardComponent);

  readonly views = VIEWS;
  readonly today = localToday();
  readonly dragDelay = { touch: 200, mouse: 0 };
  readonly filters = BOARD.map((value) => ({ value, label: STATUS_LABELS[value] }));
  readonly statusLabels = STATUS_LABELS;
  readonly completed: CreatorCommissionStatus = 'COMPLETED';

  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  readonly view = computed<View>(() => VIEWS.find((view) => view.id === this.query().get('ver'))?.id ?? 'situacao');
  readonly status = computed<CreatorCommissionStatus | null>(() => BOARD.find((status) => status === this.query().get('situacao')) ?? null);
  /** 0 is the main queue; null shows every queue. */
  readonly queue = computed<number | null>(() => /^\d{1,15}$/.test(this.query().get('fila') ?? '') ? Number(this.query().get('fila')) : null);
  readonly page = computed(() => Math.max(1, Math.min(4000, Math.trunc(Number(this.query().get('pagina'))) || 1)));

  readonly columns = signal<Column[] | null>(null);
  readonly list = signal<CreatorCommissionPage | null>(null);
  readonly failed = signal(false);
  readonly grouping = signal<Grouping>('none');
  readonly artTypes = signal<CreatorArtType[]>([]);
  readonly workflows = signal<CreatorWorkflow[]>([]);
  readonly workflowId = signal<number | null>(null);
  readonly canOrganize = signal(false);
  readonly organizing = signal(false);
  readonly movingStep = signal(false);

  readonly pageCount = computed(() => Math.max(1, Math.ceil((this.list()?.total ?? 0) / PAGE_SIZE)));
  readonly groups = computed(() => {
    const items = this.list()?.items ?? [];
    if (this.grouping() === 'none') return [{ name: '', items }];
    const groups = new Map<string, CreatorCommission[]>();
    items.forEach((order) => {
      const name = this.grouping() === 'stage' ? stageLabel(order)
        : this.artTypes().find((type) => type.id === order.artTypeId)?.name ?? 'Sem tipo de arte';
      groups.set(name, [...(groups.get(name) ?? []), order]);
    });
    return Array.from(groups, ([name, orders]) => ({ name, items: orders }));
  });

  readonly civilDate = civilDate;
  readonly dueLabel = dueLabel;
  readonly progressOf = progressOf;
  readonly stageLabel = stageLabel;

  constructor() {
    const request = computed(() => {
      const view = this.view();
      return { source: this.store.source(), view, queue: view === 'etapas' ? null : this.queue(), status: view === 'lista' ? this.status() : null, page: view === 'situacao' ? 1 : this.page() };
    }, { equal: (a, b) => a.source === b.source && a.view === b.view && a.queue === b.queue && a.status === b.status && a.page === b.page });

    toObservable(request).pipe(
      switchMap(({ source, view, queue, status, page }) => {
        this.failed.set(false);
        if (!source) { this.columns.set(null); this.list.set(null); return of(null); }
        if (view === 'etapas') return of(null);
        const orders = (wanted: CreatorCommissionStatus | null, from: number, size: number) => queue === null
          ? this.studio.commissions(wanted, from, size) : this.studio.commissions(wanted, from, size, queue);
        const load = view === 'situacao'
          ? forkJoin(BOARD.map((item) => orders(item, 1, 12))).pipe(map((pages) => {
              this.columns.set(BOARD.map((item, index) => ({
                status: item, label: STATUS_LABELS[item], items: pages[index].items, total: pages[index].total
              })));
            }))
          : orders(view === 'entregues' ? 'COMPLETED' : status, page, PAGE_SIZE)
              .pipe(map((result) => { this.list.set(result); }));
        return load.pipe(catchError(() => { this.columns.set(null); this.list.set(null); this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed()
    ).subscribe();

    // Never show one list under another list's name while the new one loads.
    effect(() => { this.view(); this.status(); this.queue(); this.page(); untracked(() => this.list.set(null)); });

    toObservable(computed(() => this.store.source()?.user ?? null)).pipe(
      switchMap((user) => user === null ? of({ types: [], workflows: [] }) : forkJoin({
        types: this.studio.artTypes().pipe(catchError(() => of<CreatorArtType[]>([]))),
        workflows: this.studio.workflows().pipe(catchError(() => of<CreatorWorkflow[]>([])))
      })), takeUntilDestroyed()
    ).subscribe((catalog) => { this.artTypes.set(catalog.types); this.workflows.set(catalog.workflows); });

    // The step board loads by itself; tell it when an order changed elsewhere.
    let seen = this.store.source();
    effect(() => {
      const source = this.store.source();
      if (source === seen) return;
      seen = source;
      if (source) untracked(() => this.stageBoard()?.reloadBoard());
    });
  }

  show(view: View, status: CreatorCommissionStatus | null = null): void {
    this.organizing.set(false);
    void this.router.navigate([], { queryParams: { ver: view === 'situacao' ? null : view, situacao: status, pagina: null }, queryParamsHandling: 'merge' });
  }

  filterQueue(queue: number | null): void {
    void this.router.navigate([], { queryParams: { fila: queue, pagina: null }, queryParamsHandling: 'merge' });
  }

  goToPage(page: number): void {
    void this.router.navigate([], { queryParams: { pagina: page > 1 ? page : null }, queryParamsHandling: 'merge' });
  }

  open(id: number): void { void this.router.navigate([], { queryParams: { pedido: id }, queryParamsHandling: 'merge' }); }

  drop(event: CdkDragDrop<CreatorCommissionStatus, CreatorCommissionStatus, CreatorCommission>): void {
    const order = event.item.data;
    const status = event.container.data;
    if (order.status === status || this.store.busyId() !== null) return;
    // Shown in place right away; the reload that follows confirms or undoes it.
    this.columns.update((columns) => columns?.map((column) => {
      if (column.status === order.status) return { ...column, items: column.items.filter((item) => item.id !== order.id), total: column.total - 1 };
      if (column.status !== status) return column;
      const items = [...column.items, { ...order, status }].sort((a, b) => a.requestedOn.localeCompare(b.requestedOn) || a.id - b.id);
      return { ...column, items, total: column.total + 1 };
    }) ?? null);
    this.store.changeStatus(order, status);
  }
}
