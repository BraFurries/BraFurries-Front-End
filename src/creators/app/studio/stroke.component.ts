import { Component, computed, input } from '@angular/core';

/** An order's progress as a brush stroke that gets painted step by step. */
@Component({
  selector: 'studio-stroke',
  standalone: true,
  host: { class: 'block' },
  template: `
      <svg class="block w-full" [attr.height]="thick() ? 22 : 14" viewBox="0 0 400 22" preserveAspectRatio="none" aria-hidden="true">
        <path [attr.d]="path" fill="none" stroke="#e9e3ee" stroke-width="9" stroke-linecap="round"></path>
        @if (painted() > 0) {
          <path class="transition-[stroke-dasharray] duration-500 ease-out motion-reduce:transition-none" [attr.d]="path"
            fill="none" stroke="#8a3594" stroke-width="9" stroke-linecap="round" pathLength="100"
            [attr.stroke-dasharray]="painted() + ' 100'"></path>
        }
      </svg>
  `
})
export class StrokeComponent {
  readonly value = input.required<number | null>();
  readonly thick = input(false);
  readonly painted = computed(() => Math.round(Math.min(1, Math.max(0, this.value() ?? 0)) * 100));
  readonly path = 'M6 13C60 4 110 19 170 11S290 5 394 12';
}
