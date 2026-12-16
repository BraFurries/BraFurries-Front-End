import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { Subscription } from 'rxjs';
import { PendingReview, RecruitmentPendingReviewsService } from '../../../core/services/recruitment-pending-reviews.service';

/** What the signed-in reviewer still owes. Hidden when there is nothing. */
@Component({
  selector: 'app-recruitment-pending-reviews',
  standalone: false,
  templateUrl: './recruitment-pending-reviews.component.html'
})
export class RecruitmentPendingReviewsComponent implements OnChanges, OnDestroy {
  @Input() communityId: number | null = null;
  @Input() refreshKey = 0;
  @Output() readonly review = new EventEmitter<PendingReview>();

  items: PendingReview[] = [];
  nextBeforeId: number | null = null;
  loading = false;
  error = '';

  private request?: Subscription;

  constructor(private readonly service: RecruitmentPendingReviewsService) {}

  ngOnChanges(): void {
    this.reload();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  reload(): void {
    this.items = [];
    this.nextBeforeId = null;
    this.load();
  }

  load(beforeId?: number): void {
    this.request?.unsubscribe();
    this.error = '';
    if (this.communityId === null) return;
    this.loading = true;
    this.request = this.service.pending(this.communityId, beforeId).subscribe({
      next: page => {
        this.items = beforeId ? [...this.items, ...page.items] : page.items;
        this.nextBeforeId = page.nextBeforeId;
        this.loading = false;
      },
      error: (err: {status?: number}) => {
        this.loading = false;
        // No permission, or an API without this route: the full list remains available.
        if (err.status !== 403 && err.status !== 404)
          this.error = 'Não foi possível consultar suas avaliações pendentes.';
      }
    });
  }
}
