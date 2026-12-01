import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, ElementRef, Inject, Input, NgZone, OnChanges, OnDestroy, PLATFORM_ID, SimpleChanges } from '@angular/core';
import { Subscription, timeout } from 'rxjs';
import { CommerceCatalogService } from '../../../core/services/commerce-catalog.service';

@Component({
  selector: 'app-commerce-artwork-preview',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="flex h-32 w-32 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-gray-50 sm:h-36 sm:w-36"
      [attr.aria-busy]="fileId && !url && !failed ? 'true' : 'false'">
      <img *ngIf="url; else placeholder" [src]="url" [alt]="'Prévia de ' + title"
        decoding="async" (error)="imageFailed()" class="h-full w-full object-contain" />
      <ng-template #placeholder>
        <div *ngIf="failed; else waiting" class="space-y-2 px-2 text-center">
          <p class="text-xs text-gray-600">Prévia indisponível</p>
          <button type="button" (click)="retry()" class="rounded-md border border-purple-200 bg-white px-2 py-1 text-xs font-semibold text-braPurple">Tentar novamente</button>
        </div>
        <ng-template #waiting>
          <div *ngIf="fileId; else empty" role="status" class="flex flex-col items-center gap-2 px-2 text-center">
            <div aria-hidden="true" class="h-7 w-7 animate-spin rounded-full border-2 border-purple-100 border-t-braPurple motion-reduce:animate-none"></div>
            <span class="text-xs text-gray-500">Carregando prévia</span>
          </div>
          <ng-template #empty><span class="px-2 text-center text-xs text-gray-500">Sem prévia</span></ng-template>
        </ng-template>
      </ng-template>
    </div>
  `
})
export class CommerceArtworkPreviewComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input() artworkId!: number;
  @Input() fileId: number | null | undefined;
  @Input() title = '';
  @Input() eager = false;
  url: string | null = null;
  failed = false;
  private visible = false;
  private destroyed = false;
  private observer?: IntersectionObserver;
  private request?: Subscription;

  constructor(private readonly catalog: CommerceCatalogService,
              private readonly host: ElementRef<HTMLElement>,
              private readonly zone: NgZone,
              @Inject(PLATFORM_ID) private readonly platformId: object) {}

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    if (this.eager || typeof IntersectionObserver === 'undefined') {
      // Start the first visible records without waiting for an observer callback.
      Promise.resolve().then(() => this.start());
      return;
    }
    this.observer = new IntersectionObserver(entries => {
      if (this.destroyed || !entries.some(entry => entry.isIntersecting)) return;
      this.zone.run(() => this.start());
    }, {rootMargin: '240px 0px'});
    this.observer.observe(this.host.nativeElement);
  }

  ngOnChanges(changes: SimpleChanges): void {
    // Renaming a record must not revoke/re-download the same thumbnail.
    if (!changes['artworkId'] && !changes['fileId']) return;
    this.clear();
    if (this.visible) this.load();
  }

  private start(): void {
    if (this.destroyed) return;
    this.observer?.disconnect();
    this.visible = true;
    this.load();
  }

  private load(): void {
    if (this.destroyed || !this.fileId || this.request || this.url) return;
    this.request = this.catalog.artworkPreview(this.artworkId, this.fileId).pipe(
      timeout({first: 20000})
    ).subscribe({
      next: blob => {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(blob.type)) {
          this.failed = true;
          return;
        }
        this.url = URL.createObjectURL(blob);
      },
      error: () => this.failed = true
    });
  }

  retry(): void {
    this.clear();
    if (this.visible) this.load();
  }

  imageFailed(): void {
    this.clear();
    this.failed = true;
  }

  private clear(): void {
    this.request?.unsubscribe();
    this.request = undefined;
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = null;
    this.failed = false;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.visible = false;
    this.observer?.disconnect();
    this.clear();
  }
}
