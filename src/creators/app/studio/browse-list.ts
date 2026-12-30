import { DestroyRef, Signal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Observable, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { CreatorPage } from '../../../app/core/services/creator-studio.service';
import { StudioStore } from './studio-store.service';

const PAGE_SIZE = 24;

/** A filtered, paged list that follows the account and reloads when orders change. */
export class BrowseList<T> {
  readonly filter = signal('');
  readonly page = signal(1);
  readonly result = signal<CreatorPage<T> | null>(null);
  readonly failed = signal(false);
  readonly pageCount = computed(() => Math.max(1, Math.ceil((this.result()?.total ?? 0) / PAGE_SIZE)));
  /** The filter that produced the list on screen, so the empty message matches it. */
  readonly applied = signal('');

  constructor(store: StudioStore, load: (filter: string, page: number, size: number) => Observable<CreatorPage<T>>,
              order: Signal<unknown> = signal(null)) {
    toObservable(this.filter).pipe(debounceTime(250), distinctUntilChanged(), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe((filter) => { this.page.set(1); this.applied.set(filter.trim()); });
    const request = computed(() => ({ source: store.source(), filter: this.applied(), page: this.page(), order: order() }));
    toObservable(request).pipe(
      switchMap(({ source, filter, page }) => {
        this.failed.set(false);
        if (!source) return of(null);
        return load(filter, page, PAGE_SIZE).pipe(catchError(() => { this.failed.set(true); return of(null); }));
      }), takeUntilDestroyed(inject(DestroyRef))
    ).subscribe((result) => this.result.set(result));
  }
}
