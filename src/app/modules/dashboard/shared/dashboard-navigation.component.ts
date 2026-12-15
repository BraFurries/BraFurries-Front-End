import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface DashboardNavigationTab {
  key: string;
  label: string;
}

/** Presentation-only navigation. Parents own permissions, selection, refresh and mutations. */
@Component({
  selector: 'app-dashboard-navigation',
  standalone: false,
  host: { class: 'block' },
  template: `
    <header class="overflow-hidden border-b border-gray-200 bg-white md:rounded-xl md:border">
      <div *ngIf="title || (mode === 'segmented' && tabs.length)" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 md:px-4">
        <h1 *ngIf="title" class="font-amaranth text-lg font-bold leading-tight text-braDark md:text-xl">{{ title }}</h1>
        <ng-container *ngIf="showRefresh && mode === 'segmented' && !showToolbar">
          <ng-container *ngTemplateOutlet="refreshButton"></ng-container>
        </ng-container>
        <nav *ngIf="mode === 'segmented' && tabs.length" class="grid w-full grid-cols-2 gap-1 rounded-lg bg-gray-100 p-1 sm:w-auto sm:min-w-[240px]" [attr.aria-label]="navigationLabel">
          <button *ngFor="let tab of tabs" type="button" (click)="choose(tab.key)"
            [disabled]="disabled" [attr.aria-pressed]="selectedTab === tab.key"
            [ngClass]="selectedTab === tab.key ? 'bg-white text-braPurple shadow-sm' : 'text-gray-600 hover:text-braPurple'"
            class="flex min-h-11 min-w-0 items-center justify-center rounded-md px-2 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple disabled:opacity-60">
            {{ tab.label }}
          </button>
        </nav>
      </div>
      <nav *ngIf="mode === 'sections' && tabs.length" class="hidden flex-wrap gap-1 border-t border-gray-100 bg-gray-50 px-3 py-1 lg:flex" [attr.aria-label]="navigationLabel">
        <button *ngFor="let tab of tabs" type="button" (click)="choose(tab.key)"
          [disabled]="disabled" [attr.aria-pressed]="selectedTab === tab.key"
          [ngClass]="selectedTab === tab.key ? 'border-braPurple bg-purple-50 text-braPurple' : 'border-transparent text-gray-600 hover:bg-white hover:text-braPurple'"
          class="min-h-11 rounded-md border-b-2 px-3 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple disabled:opacity-50">
          {{ tab.label }}
        </button>
      </nav>
      <div *ngIf="(mode === 'sections' && tabs.length) || showToolbar" [ngClass]="mode === 'sections' && !showRefresh && !showToolbar ? 'lg:hidden' : ''" class="flex flex-wrap items-center gap-2 border-t border-gray-100 px-3 py-2 md:px-4">
        <div *ngIf="mode === 'sections' && tabs.length" class="min-w-0 flex-1 lg:hidden">
          <button type="button" [matMenuTriggerFor]="sectionMenu" #sectionTrigger="matMenuTrigger" [disabled]="disabled"
            [attr.aria-label]="navigationLabel + ': ' + activeLabel"
            class="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-lg border border-purple-100 bg-purple-50 px-3 py-2 text-left text-sm font-semibold text-braDark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple disabled:opacity-50">
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-4 w-4 shrink-0 text-braPurple"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>
            <span class="min-w-0 flex-1 break-words leading-snug">{{ activeLabel }}</span>
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" [class.rotate-180]="sectionTrigger.menuOpen" class="h-4 w-4 shrink-0 text-braPurple transition-transform"><path d="m6 9 6 6 6-6"/></svg>
          </button>
          <mat-menu #sectionMenu="matMenu" class="dashboard-section-menu" [overlapTrigger]="false" xPosition="after">
            <ng-template matMenuContent>
              <button *ngFor="let tab of tabs" mat-menu-item type="button" [disabled]="disabled" [class.dashboard-section-selected]="selectedTab === tab.key" [attr.aria-current]="selectedTab === tab.key ? 'true' : null" (click)="choose(tab.key)">
                <span class="flex w-full items-center justify-between gap-3 text-sm font-semibold">
                  <span class="min-w-0 break-words leading-snug">{{ tab.label }}</span>
                  <svg *ngIf="selectedTab === tab.key" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4 shrink-0"><path d="m5 12 4 4L19 6"/></svg>
                </span>
              </button>
            </ng-template>
          </mat-menu>
        </div>
        <h2 *ngIf="mode === 'sections' && tabs.length && (showRefresh || showToolbar)" class="hidden min-w-0 flex-1 font-archivo text-sm font-bold text-braDark lg:block">{{ activeLabel }}</h2>
        <ng-content select="[dashboard-toolbar]"></ng-content>
        <ng-container *ngIf="showRefresh">
          <ng-container *ngTemplateOutlet="refreshButton"></ng-container>
        </ng-container>
      </div>
      <ng-template #refreshButton>
        <button type="button" (click)="requestRefresh()" [disabled]="refreshDisabled || disabled" [attr.aria-label]="refreshLabel" [title]="refreshLabel"
          class="ml-auto inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-gray-100 px-2 text-sm font-semibold text-braPurple hover:bg-purple-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-braPurple disabled:opacity-50">
          <svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M3 21v-5h5"/></svg>
          <span class="sr-only lg:not-sr-only">Atualizar</span>
        </button>
      </ng-template>
    </header>
  `
})
export class DashboardNavigationComponent {
  @Input() title = '';
  @Input() mode: 'segmented' | 'sections' = 'segmented';
  @Input() tabs: readonly DashboardNavigationTab[] = [];
  @Input() selectedTab = '';
  @Input() navigationLabel = 'Seções';
  @Input() disabled = false;
  @Input() showRefresh = false;
  @Input() showToolbar = false;
  @Input() refreshDisabled = false;
  @Input() refreshLabel = 'Atualizar dados';
  @Output() sectionChange = new EventEmitter<string>();
  @Output() refresh = new EventEmitter<void>();

  get activeLabel(): string {
    return this.tabs.find(tab => tab.key === this.selectedTab)?.label || '';
  }

  choose(key: string): void {
    if (!this.disabled && key !== this.selectedTab && this.tabs.some(tab => tab.key === key)) this.sectionChange.emit(key);
  }

  requestRefresh(): void {
    if (this.showRefresh && !this.disabled && !this.refreshDisabled) this.refresh.emit();
  }
}
