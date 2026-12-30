import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CreatorOrdersService } from '../../core/services/creator-orders.service';
import { TRACKING_TEXTS, TrackingLanguage } from './order-tracking-texts';

/** The artist's single-use code: it links the account at once. */
@Component({
  selector: 'app-order-code-form',
  standalone: true,
  imports: [FormsModule],
  template: `
    <form (ngSubmit)="submit()" class="flex flex-wrap items-end gap-3">
      <label class="min-w-0 flex-1 basis-52 font-semibold">{{ t().code }}
        <input name="codigo" [ngModel]="code()" (ngModelChange)="type($event)" maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX"
          [attr.aria-invalid]="!!problem()" aria-describedby="codigo-problema" class="mt-1 h-11 w-full rounded-xl border border-gray-400 bg-white px-3.5 font-normal uppercase tracking-wide placeholder:tracking-normal">
      </label>
      <button type="submit" [disabled]="sending() || !code().trim()" class="min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white disabled:opacity-60">
        {{ sending() ? t().sending : userId() === null ? t().signIn : t().follow }}</button>
    </form>
    <p id="codigo-problema" role="alert" class="font-semibold text-[#8f1d1d]" [class.mt-2]="problem()">{{ problem() }}</p>
  `
})
export class OrderCodeFormComponent {
  readonly userId = input.required<number | null>();
  readonly language = input<TrackingLanguage>('pt');
  readonly code = model('');
  /** The artist's name, once the account is linked. */
  readonly linked = output<string>();
  readonly signIn = output<void>();
  readonly sending = signal(false);
  readonly failure = signal<'badCode' | 'ownCode' | 'followFailed' | null>(null);
  readonly t = computed(() => TRACKING_TEXTS[this.language()]);
  readonly problem = computed(() => this.failure() ? this.t()[this.failure()!] : '');
  private readonly orders = inject(CreatorOrdersService);
  private readonly destroyRef = inject(DestroyRef);

  type(code: string): void { this.code.set(code); this.failure.set(null); }

  submit(): void {
    if (this.sending() || !this.code().trim()) return;
    const user = this.userId();
    if (user === null) { this.signIn.emit(); return; }
    this.sending.set(true);
    this.failure.set(null);
    this.orders.redeem(this.code().trim()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ artistName }) => { this.sending.set(false); if (this.userId() === user) { this.code.set(''); this.linked.emit(artistName); } },
      error: (error: unknown) => {
        this.sending.set(false);
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        if (this.userId() === user) this.failure.set(status === 404 ? 'badCode' : status === 409 ? 'ownCode' : 'followFailed');
      }
    });
  }
}
