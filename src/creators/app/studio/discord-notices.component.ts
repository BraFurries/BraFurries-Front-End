import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { CreatorNoticeSettings, CreatorStudioService } from '../../../app/core/services/creator-studio.service';
import { GuildWebhooksService, WebhookChannel } from '../../../app/core/services/guild-webhooks.service';
import { ManagedServer, ManagedServersService } from '../../../app/core/services/managed-servers.service';
import { squarePhoto } from '../../../app/shared/utils/square-photo';
import { StudioStore } from './studio-store.service';

type Form = Omit<CreatorNoticeSettings, 'enabled' | 'problem' | 'guildName' | 'channelName'>;
const EMPTY: Form = { guildId: '', channelId: '', name: '', language: 'pt', onStarted: false, onStep: true, onFinished: true };

/** Where and when Coddy tells the artist's server that an order moved. */
@Component({
  selector: 'studio-discord-notices',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="rounded-2xl bg-white p-5 sm:p-6">
      <div class="flex items-center justify-between gap-3"><h2 class="font-amaranth text-xl font-bold">Avisos no Discord</h2>
        @if (saved()?.enabled) { <span class="rounded-lg bg-[#dff3e4] px-2.5 py-0.5 font-semibold text-[#1c5130]">Ligados</span> }</div>
      @if (ready()) {
        @if (saved()?.problem; as problem) { <p role="alert" class="mt-3 rounded-xl bg-[#fdf3f3] px-3.5 py-2.5 text-[#8f1d1d]"><strong>Os avisos pararam.</strong> {{ problem }}.</p> }
        @if (!servers().length && !saved()) {
          <p class="mt-1">O Coddy avisa em um canal do seu servidor quando um pedido anda. Para usar, você precisa administrar um servidor que tenha o Coddy.</p>
        } @else {
          <form (ngSubmit)="save(true)" class="mt-4 flex flex-col gap-4">
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="flex min-w-0 flex-col gap-1.5 font-semibold">Servidor
                <select name="guild" [ngModel]="form().guildId" (ngModelChange)="pickServer($event)" class="h-11 min-w-0 rounded-xl border border-gray-400 bg-white px-3 font-normal lg:h-10">
                  <option value="" disabled>Escolher</option>
                  @for (server of servers(); track server.guildId) { <option [value]="server.guildId">{{ server.name }}</option> }
                </select></label>
              <label class="flex min-w-0 flex-col gap-1.5 font-semibold">Canal
                <select name="channel" [ngModel]="form().channelId" (ngModelChange)="change({ channelId: $event })" [disabled]="!channels().length" class="h-11 min-w-0 rounded-xl border border-gray-400 bg-white px-3 font-normal disabled:bg-[#f1ecf5] lg:h-10">
                  <option value="" disabled>{{ loadingChannels() ? 'Carregando…' : 'Escolher' }}</option>
                  @for (channel of channels(); track channel.id) { <option [value]="channel.id"># {{ channel.name }}</option> }
                </select></label>
              @if (channelProblem()) { <p role="alert" class="font-semibold text-[#8f1d1d] sm:col-span-2">{{ channelProblem() }}</p> }
              <label class="flex min-w-0 flex-col gap-1.5 font-semibold">Nome que aparece
                <input name="name" [ngModel]="form().name" (ngModelChange)="change({ name: $event })" maxlength="80" autocomplete="off" placeholder="Meu ateliê" class="h-11 min-w-0 rounded-xl border border-gray-400 px-3.5 font-normal lg:h-10"></label>
              <label class="flex min-w-0 flex-col gap-1.5 font-semibold">Idioma
                <select name="language" [ngModel]="form().language" (ngModelChange)="change({ language: $event })" class="h-11 rounded-xl border border-gray-400 bg-white px-3 font-normal lg:h-10"><option value="pt">Português</option><option value="en">Inglês</option></select></label>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              @if (photo()) { <img [src]="photo()" alt="Foto escolhida" class="h-12 w-12 rounded-full object-cover"> }
              <label class="flex min-h-11 cursor-pointer items-center rounded-xl border-2 border-braPurple/25 px-4 font-bold text-braPurple focus-within:outline focus-within:outline-2 focus-within:outline-braPurple lg:min-h-10">{{ saved() || photo() ? 'Trocar foto' : 'Escolher foto' }}
                <input type="file" accept="image/png,image/jpeg,image/webp" (change)="pickPhoto($any($event.target))" class="sr-only"></label>
              @if (moved() && !photo()) { <span class="text-gray-600">Ao mudar de canal, escolha a foto de novo.</span> }
            </div>
            <fieldset><legend class="mb-1 font-semibold">Avisar quando</legend>
              <label class="flex min-h-11 cursor-pointer items-center gap-3 lg:min-h-9"><input type="checkbox" name="started" [ngModel]="form().onStarted" (ngModelChange)="change({ onStarted: $event })" class="h-5 w-5 accent-braPurple">Um pedido começar</label>
              <label class="flex min-h-11 cursor-pointer items-center gap-3 lg:min-h-9"><input type="checkbox" name="step" [ngModel]="form().onStep" (ngModelChange)="change({ onStep: $event })" class="h-5 w-5 accent-braPurple">Uma etapa ficar pronta</label>
              <label class="flex min-h-11 cursor-pointer items-center gap-3 lg:min-h-9"><input type="checkbox" name="finished" [ngModel]="form().onFinished" (ngModelChange)="change({ onFinished: $event })" class="h-5 w-5 accent-braPurple">Um pedido for finalizado</label>
              <p class="mt-1 text-gray-600">O aviso sai uns 5 minutos depois da mudança. Se você voltar atrás antes disso, nada aparece no canal.</p>
            </fieldset>
            @if (failure()) { <p role="alert" class="font-semibold text-[#8f1d1d]">{{ failure() }}</p> }
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="submit" [disabled]="busy()" class="min-h-11 rounded-xl bg-braPurple px-5 font-bold text-white disabled:opacity-60 lg:min-h-10">{{ busy() ? 'Salvando…' : saved()?.enabled ? 'Salvar' : 'Ligar avisos' }}</button>
              @if (saved()?.enabled) { <button type="button" (click)="save(false)" [disabled]="busy()" class="min-h-11 font-semibold text-braPurple disabled:opacity-60 lg:min-h-10">Desligar</button> }
              @else if (saved()) { <button type="button" (click)="disconnect()" [disabled]="busy()" class="min-h-11 font-semibold text-braPurple disabled:opacity-60 lg:min-h-10">Remover do canal</button> }
              <span role="status" class="text-gray-600">{{ done() }}</span>
            </div>
          </form>
        }
      } @else if (failed()) {
        <p role="alert" class="mt-1">Não conseguimos carregar esta parte. <button type="button" (click)="attempt.set(attempt() + 1)" class="py-1 font-bold text-braPurple">Tentar de novo</button></p>
      } @else { <p role="status" class="mt-1 text-gray-600">Carregando…</p> }
    </section>
  `
})
export class DiscordNoticesComponent {
  private readonly store = inject(StudioStore);
  private readonly studio = inject(CreatorStudioService);
  private readonly managed = inject(ManagedServersService);
  private readonly webhooks = inject(GuildWebhooksService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ready = signal(false);
  readonly failed = signal(false);
  readonly attempt = signal(0);
  readonly servers = signal<Pick<ManagedServer, 'guildId' | 'name'>[]>([]);
  readonly channels = signal<Pick<WebhookChannel, 'id' | 'name'>[]>([]);
  readonly loadingChannels = signal(false);
  readonly channelProblem = signal('');
  readonly saved = signal<CreatorNoticeSettings | null>(null);
  readonly form = signal<Form>(EMPTY);
  readonly photo = signal<string | null>(null);
  readonly busy = signal(false);
  readonly failure = signal('');
  readonly done = signal('');
  readonly moved = computed(() => !!this.saved() && !!this.form().channelId && this.saved()!.channelId !== this.form().channelId);

  constructor() {
    toObservable(computed(() => ({ user: this.store.source()?.user ?? null, attempt: this.attempt() }), { equal: (a, b) => a.user === b.user && a.attempt === b.attempt })).pipe(
      switchMap(({ user }) => {
        this.ready.set(false);
        this.failed.set(false);
        this.busy.set(false);
        this.photo.set(null);
        this.failure.set('');
        this.done.set('');
        return user === null ? of(null) : forkJoin({ settings: this.studio.discordNotices(), servers: this.managed.getManagedServers() })
          .pipe(catchError(() => { this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed()
    ).subscribe((data) => {
      if (!data) return;
      const saved = data.settings.settings;
      // The saved server stays in the list even if the artist no longer manages it.
      const known = !saved || data.servers.some((server) => server.guildId === saved.guildId);
      this.servers.set(known ? data.servers : [{ guildId: saved.guildId, name: saved.guildName }, ...data.servers]);
      this.show(saved);
      this.ready.set(true);
      if (saved) this.loadChannels(saved.guildId);
      else if (data.servers.length === 1) this.pickServer(data.servers[0].guildId);
    });
  }

  change(part: Partial<Form>): void { this.form.update((form) => ({ ...form, ...part })); this.done.set(''); }

  pickServer(guildId: string): void {
    this.change({ guildId, channelId: '' });
    this.loadChannels(guildId);
  }

  async pickPhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const user = this.store.userId();
    this.failure.set('');
    try {
      const photo = await squarePhoto(file);
      if (this.store.userId() === user) { this.photo.set(photo); this.done.set(''); }
    } catch { this.failure.set('Não conseguimos abrir essa imagem. Use PNG, JPG ou WebP.'); }
  }

  save(enabled: boolean): void {
    // Turning off never applies half-finished changes.
    const form = enabled ? this.form() : this.saved()!;
    if (enabled) {
      if (!form.guildId || !form.channelId) { this.failure.set('Escolha o servidor e o canal.'); return; }
      if (!form.name.trim()) { this.failure.set('Dê um nome para aparecer nos avisos.'); return; }
      if (!form.onStarted && !form.onStep && !form.onFinished) { this.failure.set('Escolha ao menos um momento para avisar.'); return; }
    }
    this.run(this.studio.saveDiscordNotices({
      enabled, guildId: form.guildId, guildName: this.servers().find((server) => server.guildId === form.guildId)?.name ?? '',
      channelId: form.channelId, name: form.name.trim(), avatar: enabled ? this.photo() : null, language: form.language,
      onStarted: form.onStarted, onStep: form.onStep, onFinished: form.onFinished
    }).pipe(map((state) => state.settings)), enabled ? 'Salvo.' : 'Avisos desligados.');
  }

  disconnect(): void { this.run(this.studio.disconnectDiscordNotices().pipe(map(() => null)), 'Removido do canal.'); }

  private run(change: Observable<CreatorNoticeSettings | null>, done: string): void {
    if (this.busy()) return;
    const user = this.store.userId();
    this.busy.set(true);
    this.failure.set('');
    this.done.set('');
    change.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (settings) => { if (this.store.userId() !== user) return; this.busy.set(false); this.photo.set(null); this.show(settings); this.done.set(done); },
      error: (error: unknown) => { if (this.store.userId() !== user) return; this.busy.set(false); this.failure.set(explain(error, 'Não deu para salvar. Tente de novo.')); }
    });
  }

  private loadChannels(guildId: string): void {
    const user = this.store.userId();
    const current = () => this.store.userId() === user && this.form().guildId === guildId;
    this.channels.set([]);
    this.channelProblem.set('');
    this.loadingChannels.set(true);
    this.webhooks.list(guildId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (state) => {
        if (!current()) return;
        this.loadingChannels.set(false);
        this.channels.set(state.channels);
        if (!state.botCanManage) this.channelProblem.set('Dê ao Coddy a permissão "Gerenciar webhooks" nesse servidor.');
        else if (!state.channels.length) this.channelProblem.set('O Coddy não pode criar avisos em nenhum canal desse servidor.');
      },
      error: (error: unknown) => { if (!current()) return; this.loadingChannels.set(false); this.channelProblem.set(explain(error, 'Não conseguimos carregar os canais. Tente de novo.')); }
    });
  }

  private show(settings: CreatorNoticeSettings | null): void {
    this.saved.set(settings);
    if (!settings) { this.form.update((form) => ({ ...EMPTY, guildId: form.guildId && this.ready() ? form.guildId : '' })); return; }
    const { guildId, channelId, name, language, onStarted, onStep, onFinished } = settings;
    this.form.set({ guildId, channelId, name, language, onStarted, onStep, onFinished });
  }
}

/** The API already explains, in Portuguese, what Discord or Coddy refused. */
function explain(error: unknown, fallback: string): string {
  const message = error instanceof HttpErrorResponse ? error.error?.message : null;
  return typeof message === 'string' && message ? (/[.!?]$/.test(message) ? message : `${message}.`) : fallback;
}
