import { Component, ElementRef, HostListener, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

/** The artist's account: opens over the page and closes by itself. */
@Component({
  selector: 'studio-account-menu',
  standalone: true,
  imports: [RouterLink],
  host: { class: 'relative block shrink-0', '(keydown.escape)': 'escape($event)' },
  template: `
    <button #trigger type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()" aria-controls="menu-da-conta" [attr.aria-label]="'Conta de ' + shown()" [title]="collapsed() ? shown() : ''"
      class="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors hover:bg-white/15" [class]="(open() ? 'bg-white/15 ' : '') + (collapsed() ? 'lg:justify-center' : 'lg:bg-white/10')">
      @if (photo() && photo() !== broken()) {
        <img [src]="photo()" alt="" referrerpolicy="no-referrer" (error)="broken.set(photo())" class="h-9 w-9 shrink-0 rounded-full object-cover lg:h-8 lg:w-8">
      } @else {
        <span aria-hidden="true" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-braYellow font-amaranth text-lg font-bold text-braDark lg:h-8 lg:w-8">{{ initial() }}</span>
      }
      <span class="hidden min-w-0 flex-1 truncate font-semibold" [class]="collapsed() ? '' : 'lg:block'">{{ shown() }}</span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="mr-1 hidden shrink-0" [class]="collapsed() ? '' : 'lg:block'"><path d="m8 10 4-4 4 4M8 14l4 4 4-4"></path></svg>
    </button>
    @if (open()) {
      <div id="menu-da-conta" class="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl bg-white p-2 text-braDark shadow-[0_10px_34px_rgba(38,14,42,.35)] lg:bottom-full lg:left-0 lg:right-auto lg:top-auto lg:mb-2 lg:mt-0">
        <p class="break-words px-3 pb-2 pt-1.5 font-amaranth text-lg font-bold leading-tight">{{ shown() }}</p>
        @for (item of pages(); track item.path) {
          <a [routerLink]="item.path" (click)="open.set(false)" class="flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold text-braDark no-underline hover:bg-[#f1ecf5] lg:hidden">
            <svg class="text-braPurple" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="item.icon"></path></svg>{{ item.label }}</a>
        }
        <a routerLink="/estudio/producao/dados" (click)="open.set(false)" class="flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold text-braDark no-underline hover:bg-[#f1ecf5] lg:min-h-9">
          <svg class="text-braPurple" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6zM9.5 12l2 2 3.5-4"></path></svg>Dados e privacidade</a>
        <div class="my-1.5 border-t border-[#ebe5ef]"></div>
        @for (link of brafurries; track link.url) {
          <a [href]="link.url" class="flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold text-braDark no-underline hover:bg-[#f1ecf5] lg:min-h-9">
            <svg class="text-braPurple" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="link.icon"></path></svg>{{ link.label }}</a>
        }
        <div class="my-1.5 border-t border-[#ebe5ef]"></div>
        <button type="button" (click)="open.set(false); left.emit()" class="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-semibold text-[#8f1d1d] hover:bg-[#fde4e4] lg:min-h-9">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H10"></path></svg>Sair</button>
      </div>
    }
  `
})
export class AccountMenuComponent {
  readonly name = input.required<string>();
  readonly photo = input<string | null>(null);
  /** The address that failed, so a new photo gets its own chance. */
  readonly broken = signal<string | null>(null);
  readonly collapsed = input(false);
  /** Studio pages that do not fit the phone bar. */
  readonly pages = input<{ label: string; path: string; icon: string }[]>([]);
  readonly left = output<void>();
  readonly open = signal(false);
  readonly shown = computed(() => this.name().trim() || 'Sua conta');
  readonly initial = computed(() => Array.from(this.shown())[0].toUpperCase());
  readonly brafurries = [
    { label: 'Meu perfil na BraFurries', url: 'https://brafurries.com.br/painel/perfil', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 20a8 8 0 0 1 16 0' },
    { label: 'Ir para a BraFurries', url: 'https://brafurries.com.br/painel', icon: 'M7 17 17 7M9 7h8v8' }
  ];
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');

  @HostListener('document:pointerdown', ['$event'])
  @HostListener('document:focusin', ['$event'])
  outside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) this.open.set(false);
  }

  /** Only this menu closes, not the order that may be open behind it. */
  escape(event: Event): void {
    if (!this.open()) return;
    event.stopPropagation();
    this.open.set(false);
    this.trigger().nativeElement.focus();
  }
}
