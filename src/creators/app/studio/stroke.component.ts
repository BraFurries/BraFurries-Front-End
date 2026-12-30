import { Component, computed, input } from '@angular/core';

/** An order's progress: a brush paints a pale track towards the finish line, with a mark at the end of each step. */
@Component({
  selector: 'studio-stroke',
  standalone: true,
  host: {
    class: 'block', role: 'progressbar', 'aria-label': 'Progresso', 'aria-valuemin': '0', 'aria-valuemax': '100',
    '[attr.aria-valuenow]': 'painted()'
  },
  template: `
    <div class="relative" [class]="thick() ? 'h-6' : 'h-[18px]'">
      <div class="absolute inset-x-0 inset-y-[22%] rounded-l-full bg-[#e6dfec]"></div>
      @for (mark of marks(); track mark) { <i class="absolute inset-y-[22%] w-0.5 -translate-x-1/2 bg-white" [style.left.%]="mark"></i> }
      <i class="absolute inset-y-0 right-0 w-[3px] rounded-full" [class]="painted() === 100 ? 'bg-[#8a3594]' : 'bg-[#a996b5]'"></i>
      @if (painted() > 0) {
        <div class="absolute inset-y-0 left-0 flex min-w-9 text-[#8a3594] transition-[width] duration-500 ease-out motion-reduce:transition-none" [style.width.%]="painted()">
          <svg class="h-full shrink-0" [attr.width]="thick() ? 10 : 7.5" viewBox="0 0 10 24" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" [attr.d]="start"></path></svg>
          <div class="-mx-px h-full min-w-0 flex-1 overflow-hidden"><svg class="h-full w-full min-w-[225px]" viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" [attr.d]="body"></path>
            <path fill="none" stroke="#c07fc9" stroke-width="1" stroke-linecap="round" stroke-opacity=".6" [attr.d]="bristles"></path></svg></div>
          <svg class="-ml-1 h-full shrink-0" [attr.width]="thick() ? 29 : 22" viewBox="0 0 29 24" preserveAspectRatio="none" aria-hidden="true"><path fill="currentColor" [attr.d]="end"></path></svg>
        </div>
      }
    </div>
  `
})
export class StrokeComponent {
  readonly value = input.required<number | null>();
  readonly thick = input(false);
  /** How many steps the order has; each one but the last gets a mark. */
  readonly steps = input<number | null | undefined>(null);
  readonly painted = computed(() => Math.round(Math.min(1, Math.max(0, this.value() ?? 0)) * 100));
  readonly marks = computed(() => {
    const steps = this.steps() ?? 0;
    return steps > 1 && steps <= 12 ? Array.from({ length: steps - 1 }, (_, index) => (index + 1) * 100 / steps) : [];
  });

  // Three pieces, so the stroke gets longer without stretching its rough ends.
  readonly start = 'M10 4C7 3.4 4.6 3.9 3.4 5.6C1.6 6.4 2.6 8 1.2 9.4C.2 11.4 1.8 12.6.8 14.6C1.4 17 2.8 16.8 3.6 18.8C5.6 20.6 7.6 20.2 10 20Z';
  readonly body = 'M0 4C9.4 4 9.4 3.8 18.8 3.8C28.1 3.8 28.1 4.7 37.5 4.7C46.9 4.7 46.9 3.5 56.2 3.5C65.6 3.5 65.6 3.6 75.0 3.6C84.4 3.6 84.4 3.8 93.8 3.8C103.2 3.8 103.2 2.8 112.5 2.8C121.8 2.8 121.8 3.6 131.2 3.6C140.6 3.6 140.6 3.9 150.0 3.9C159.4 3.9 159.4 4.4 168.8 4.4C178.2 4.4 178.2 2.5 187.5 2.5C196.8 2.5 196.8 3.1 206.2 3.1C215.6 3.1 215.6 2.5 225.0 2.5C234.4 2.5 234.4 4.4 243.8 4.4C253.2 4.4 253.2 4.1 262.5 4.1C271.9 4.1 271.9 2.4 281.2 2.4C290.6 2.4 290.6 4 300 4L300 20C289.3 20 289.3 20.6 278.6 20.6C267.9 20.6 267.9 21.5 257.1 21.5C246.4 21.5 246.4 20.4 235.7 20.4C225.0 20.4 225.0 20.5 214.3 20.5C203.6 20.5 203.6 19.4 192.9 19.4C182.2 19.4 182.2 19.9 171.4 19.9C160.7 19.9 160.7 19.8 150.0 19.8C139.3 19.8 139.3 19.5 128.6 19.5C117.8 19.5 117.8 20.7 107.1 20.7C96.4 20.7 96.4 19.3 85.7 19.3C75.0 19.3 75.0 19.7 64.3 19.7C53.6 19.7 53.6 20.9 42.9 20.9C32.1 20.9 32.1 21.0 21.4 21.0C10.7 21.0 10.7 20 0 20Z';
  readonly bristles = 'M99 5.5Q152.5 4.8 206 5.5M149 8.1Q217.5 7.8 286 8.1M34 9.8Q80.5 10.5 127 9.8M60 12.3Q129 12.7 198 12.3M127 14.7Q162 14.1 197 14.7M70 16.8Q144 16.4 218 16.8M94 18.4Q160 17.8 226 18.4';
  readonly end = 'M0 4L8 4.2Q14 5.0 7 5.7L2 6.0L15 6.2Q21 7.0 14 7.7L8 8.0L12 8.2Q18 9.0 11 9.7L8 10.0L21 10.2Q27 11.0 20 11.7L12 12.0L18 12.2Q24 13.0 17 13.7L15 14.0L23 14.2Q29 15.0 22 15.7L10 16.0L13 16.1Q19 17.0 12 17.6L0 18.0L6 18.1Q12 19.0 5 19.6L0 20Z';
}
