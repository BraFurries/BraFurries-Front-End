import { Component, input, output } from '@angular/core';
import { CreatorVisibility } from '../../../app/core/services/creator-studio.service';

/** The three things an artist may add to what the client always sees. */
@Component({
  selector: 'studio-visibility-options',
  standalone: true,
  template: `
    @for (option of options; track option.key) {
      <label class="flex min-h-11 cursor-pointer items-center gap-3 py-1 lg:min-h-9">
        <input type="checkbox" class="h-5 w-5 shrink-0 accent-braPurple" [checked]="value()[option.key]" [disabled]="disabled()" (change)="toggle(option.key, $any($event.target))">
        <span>{{ option.label }}@if (option.hint) { <span class="block text-sm text-gray-600">{{ option.hint }}</span> }</span>
      </label>
    }
  `
})
export class VisibilityOptionsComponent {
  readonly value = input.required<CreatorVisibility>();
  readonly disabled = input(false);
  readonly changed = output<CreatorVisibility>();
  readonly options: { key: keyof CreatorVisibility; label: string; hint?: string }[] = [
    { key: 'showSteps', label: 'Todas as etapas', hint: 'Desligado, aparece só a etapa atual.' },
    { key: 'showDue', label: 'Data de entrega' },
    { key: 'showQueue', label: 'Posição na fila', hint: 'Só enquanto o pedido está na fila.' }
  ];

  toggle(key: keyof CreatorVisibility, box: HTMLInputElement): void {
    const next = { ...this.value(), [key]: box.checked };
    // The box follows what was saved, not what was clicked.
    box.checked = this.value()[key];
    this.changed.emit(next);
  }
}
