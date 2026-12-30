import { AfterViewInit, Component, DestroyRef, ElementRef, inject, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, of } from 'rxjs';
import { CreatorArtType, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { ClientPickerComponent } from './client-picker.component';
import { localToday } from './order-progress';
import { StudioStore } from './studio-store.service';

@Component({
  selector: 'studio-new-order',
  standalone: true,
  imports: [FormsModule, ClientPickerComponent],
  templateUrl: './new-order.component.html'
})
export class NewOrderComponent implements AfterViewInit {
  private readonly studio = inject(CreatorStudioService);
  readonly store = inject(StudioStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  /** Without the list the order can still be registered; the type is optional. */
  readonly artTypes = toSignal(this.studio.artTypes().pipe(catchError(() => of<CreatorArtType[]>([]))), { initialValue: [] });

  title = '';
  clientName = this.store.newOrderClient();
  artTypeId: number | null = null;
  queueId: number | null = null;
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

  save(): void {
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
