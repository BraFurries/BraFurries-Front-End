import { Component, computed, input } from '@angular/core';
import type { TrackedOrder } from '../../core/services/creator-orders.service';
import { TRACKING_TEXTS, TrackingLanguage, trackingDate } from './order-tracking-texts';

/** What a client sees of an order: on the link, in their account and in the artist's preview. */
@Component({
  selector: 'app-tracked-order',
  standalone: true,
  template: `
    @let view = order();
    <p class="inline-block rounded-lg px-2.5 py-1 text-sm font-bold" [class]="tone()">{{ t().status[view.status] }}</p>
    @if (view.status === 'WAITING') { <p class="mt-2">{{ t().waiting(view.artistName) }}</p> }
    <dl class="mt-4 grid grid-cols-2 gap-x-6 gap-y-3">
      @if (view.currentStep && !view.steps) { <div class="col-span-2"><dt class="text-sm text-gray-600">{{ t().now }}</dt><dd class="break-words font-semibold">{{ view.currentStep }}</dd></div> }
      @if (view.queuePosition) { <div><dt class="text-sm text-gray-600">{{ t().queue }}</dt><dd class="font-semibold">{{ view.queuePosition }}</dd></div> }
      @if (view.deliveredAtUtc) { <div><dt class="text-sm text-gray-600">{{ t().delivered }}</dt><dd class="font-semibold">{{ date(view.deliveredAtUtc) }}</dd></div> }
      @if (view.dueOn) { <div><dt class="text-sm text-gray-600">{{ t().due }}</dt><dd class="font-semibold">{{ date(view.dueOn) }}</dd></div> }
      <div><dt class="text-sm text-gray-600">{{ t().ordered }}</dt><dd class="font-semibold">{{ date(view.requestedOn) }}</dd></div>
    </dl>
    @if (view.steps; as steps) {
      <ol class="mt-5" [attr.aria-label]="t().steps">
        @for (step of steps; track $index) {
          <li class="relative flex gap-3 pb-4 last:pb-0" [attr.aria-current]="step.state === 'CURRENT' ? 'step' : null">
            @if (!$last) { <span aria-hidden="true" class="absolute bottom-0 left-[11px] top-6 w-0.5" [class]="step.state === 'DONE' ? 'bg-braPurple' : 'bg-[#ddd3e3]'"></span> }
            <span aria-hidden="true" class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
              [class]="step.state === 'DONE' ? 'bg-braPurple text-white' : step.state === 'CURRENT' ? 'border-[6px] border-braYellow bg-white' : 'border-2 border-[#ddd3e3] bg-white'">
              @if (step.state === 'DONE') { <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"></path></svg> }
            </span>
            <span class="flex min-w-0 flex-1 justify-between gap-3"><span class="min-w-0 break-words" [class.font-bold]="step.state === 'CURRENT'">{{ step.name }}</span>
              <span class="shrink-0 text-gray-600">{{ t().state[step.state] }}</span></span>
          </li>
        }
      </ol>
    }
  `
})
export class TrackedOrderComponent {
  readonly order = input.required<TrackedOrder>();
  readonly language = input<TrackingLanguage>('pt');
  readonly t = computed(() => TRACKING_TEXTS[this.language()]);
  readonly tone = computed(() => ({
    QUEUED: 'bg-[#ece7f1] text-[#3b1541]', IN_PROGRESS: 'bg-[#f3e2f6] text-[#6b2574]', WAITING: 'bg-[#fff1c9] text-[#5c4300]',
    PAUSED: 'bg-[#ece7f1] text-[#3b1541]', COMPLETED: 'bg-[#dff3e4] text-[#1c5130]'
  })[this.order().status]);

  date(value: string): string { return trackingDate(value, this.language()); }
}
