import { AfterViewInit, Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { CreatorArtType, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { ClientPickerComponent } from './client-picker.component';
import { Router } from '@angular/router';
import { localToday } from './order-progress';
import { StudioStore, queueFailure } from './studio-store.service';

@Component({
  selector: 'studio-new-order',
  standalone: true,
  imports: [FormsModule, ClientPickerComponent],
  templateUrl: './new-order.component.html'
})
export class NewOrderComponent implements AfterViewInit {
  private readonly studio = inject(CreatorStudioService);
  readonly store = inject(StudioStore);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Without the list the order can still be registered; the type is optional. */
  readonly artTypes = toSignal(this.studio.artTypes().pipe(catchError(() => of<CreatorArtType[]>([]))), { initialValue: [] });

  title = '';
  clientName = this.store.newOrderClient();
  readonly newQueue = -1;
  artTypeId: number | null = null;
  /** Starts in the queue open in Pedidos. */
  queueId = this.openQueue();
  addingQueue = false;
  queueNameDraft = '';
  creatingQueue = false;
  requestedOn = localToday();
  dueOn = '';
  description = '';
  saving = false;
  error = '';

  ngAfterViewInit(): void { this.dialog().nativeElement.showModal(); }

  close(): void { if (!this.saving) this.store.creating.set(false); }

  /** Escape closes too, unless the order is being saved. */
  cancelled(event: Event): void {
    event.preventDefault();
    this.close();
  }

  pickQueue(value: number | null): void {
    this.addingQueue = value === this.newQueue;
    this.queueId = this.addingQueue ? null : value;
  }

  createQueue(event?: Event): void {
    event?.preventDefault(); // Enter must not submit the order.
    const name = this.queueNameDraft.trim();
    if (!name || this.creatingQueue) return;
    this.creatingQueue = true;
    this.error = '';
    this.store.createQueue(name).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (queue) => { this.creatingQueue = false; this.addingQueue = false; this.queueNameDraft = ''; this.queueId = queue.id; },
      error: (error: unknown) => { this.creatingQueue = false; this.error = queueFailure(error); }
    });
  }

  private openQueue(): number | null {
    const url = this.router.parseUrl(this.router.url);
    const id = this.router.url.startsWith('/estudio/pedidos') ? Number(url.queryParams['fila']) : 0;
    return this.store.queues()?.some((queue) => queue.id === id) ? id : null;
  }

  save(): void {
    if (this.addingQueue) { this.error = 'Crie a fila nova ou escolha outra.'; return; }
    if (this.saving) return;
    const title = this.title.trim();
    const clientName = this.clientName.trim();
    if (!title || !clientName || !this.requestedOn) {
      this.error = 'Preencha o que é, de quem e a data do pedido.';
      return;
    }
    this.saving = true;
    this.error = '';
    this.studio.create({
      title, clientName, artTypeId: this.artTypeId, requestedOn: this.requestedOn, dueOn: this.dueOn || null,
      description: this.description.trim() || null, privateNotes: null, workflowId: null, queueId: this.queueId
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving = false;
        this.store.creating.set(false);
        this.store.failure.set('');
        this.store.notice.set(`${title} entrou na fila.`);
        this.store.refresh();
      },
      error: () => {
        this.saving = false;
        this.error = 'Não deu para salvar. Confira os campos e tente de novo.';
      }
    });
  }
}
