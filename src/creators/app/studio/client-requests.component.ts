import { Component, inject } from '@angular/core';
import { CreatorAccountRequest, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { StudioStore } from './studio-store.service';

/** People who opened an order's link and asked to follow it from their account. */
@Component({
  selector: 'studio-client-requests',
  standalone: true,
  template: `
    @if (store.accountRequests().length) {
      <section class="mb-5 rounded-2xl bg-[#f3e2f6] p-5 lg:p-4" aria-labelledby="querem-acompanhar">
        <h2 id="querem-acompanhar" class="font-amaranth text-xl font-bold">Querem acompanhar pela conta</h2>
        <p class="text-[#4a1851]">Confirme só se você reconhece a pessoa. Ela passa a ver os pedidos desse cliente.</p>
        <ul class="mt-3 flex flex-col gap-2">
          @for (request of store.accountRequests(); track request.id) {
            <li class="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 rounded-xl bg-white px-4 py-3">
              <span class="min-w-0 break-words"><strong>{{ request.name }}</strong>@if (request.username !== request.name) { ({{ request.username }})}, no pedido de <strong>{{ request.clientName }}</strong></span>
              <span class="flex gap-2">
                <button type="button" (click)="answer(request, true)" [disabled]="store.busyId() !== null" [attr.aria-label]="'Confirmar ' + request.name" class="min-h-11 rounded-xl bg-braPurple px-4 font-bold text-white disabled:opacity-60 lg:min-h-9">Confirmar</button>
                <button type="button" (click)="answer(request, false)" [disabled]="store.busyId() !== null" [attr.aria-label]="'Recusar ' + request.name" class="min-h-11 rounded-xl px-3 font-bold text-braPurple hover:bg-[#f1ecf5] disabled:opacity-60 lg:min-h-9">Recusar</button>
              </span>
            </li>
          }
        </ul>
      </section>
    }
  `
})
export class ClientRequestsComponent {
  readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);

  answer(request: CreatorAccountRequest, accepted: boolean): void {
    this.store.settleAccount(request, accepted ? this.studio.acceptAccount(request.id) : this.studio.removeAccount(request.id),
      accepted ? `${request.name} agora acompanha os pedidos de ${request.clientName}.` : `Pedido de ${request.name} recusado.`);
  }
}
