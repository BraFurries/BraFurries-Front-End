import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild } from '@angular/core';

/**
 * Asks what to do with a draft before leaving it. The native modal sits above the whole page,
 * including the side menu, blocks what is behind it and gives focus back when closed.
 */
@Component({
  selector: 'app-unsaved-changes-dialog',
  standalone: false,
  template: `
    <dialog #dialog aria-labelledby="unsaved-changes-title" aria-describedby="unsaved-changes-text" (cancel)="keepEditing($event)">
      <span class="icon" aria-hidden="true">!</span>
      <h2 id="unsaved-changes-title">Você tem alterações não salvas</h2>
      <p id="unsaved-changes-text">Se sair agora, o que você mudou nesta aba será perdido.</p>
      <footer>
        <button type="button" class="secondary-button" [disabled]="busy" (click)="discard.emit()">Descartar e sair</button>
        <button type="button" class="primary-button" autofocus [disabled]="busy" (click)="keep.emit()">Continuar editando</button>
      </footer>
    </dialog>
  `,
  styles: [`
    dialog { width: min(28rem, calc(100vw - 2rem)); margin: auto; padding: 1.75rem; border: 0; border-radius: 1.25rem; text-align: center; background: #fff; box-shadow: 0 24px 70px rgba(0, 0, 0, .35); }
    dialog::backdrop { background: rgba(20, 15, 25, .6); }
    .icon { display: grid; place-items: center; width: 3rem; height: 3rem; margin: 0 auto 1rem; border-radius: 999px; color: #b45309; background: #fef3c7; font-size: 1.5rem; font-weight: 800; }
    h2 { color: #262626; font: 700 1.5rem/1.2 Amaranth, sans-serif; }
    p { margin-top: .6rem; color: #4b5563; }
    footer { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1.5rem; }
    footer button { flex: 1 1 11rem; min-height: 2.75rem; }
  `]
})
export class UnsavedChangesDialogComponent implements AfterViewInit, OnDestroy {
  @Input() busy = false;
  @Output() readonly keep = new EventEmitter<void>();
  @Output() readonly discard = new EventEmitter<void>();
  @ViewChild('dialog', { static: true }) private dialog!: ElementRef<HTMLDialogElement>;

  ngAfterViewInit(): void { this.dialog.nativeElement.showModal(); }

  ngOnDestroy(): void { this.dialog.nativeElement.close(); }

  /** Esc keeps the draft; the parent decides when the dialog goes away. */
  keepEditing(event: Event): void {
    event.preventDefault();
    if (!this.busy) this.keep.emit();
  }
}
