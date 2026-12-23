import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { Subscription } from 'rxjs';
import { PendingDecision, RecruitmentPendingDecisionsService } from '../../../core/services/recruitment-pending-decisions.service';

/** Cases ready for a person. Stays hidden for anyone without something to decide. */
@Component({
  selector: 'app-recruitment-pending-decisions',
  standalone: false,
  templateUrl: './recruitment-pending-decisions.component.html'
})
export class RecruitmentPendingDecisionsComponent implements OnChanges, OnDestroy {
  @Input() communityId: number | null = null;
  @Input() refreshKey = 0;
  @Input() limitedAccess = true;
  /** An open case takes the whole page; the parent hides everything else. */
  @Output() readonly caseOpen = new EventEmitter<boolean>();

  items: PendingDecision[] = [];
  selected: PendingDecision | null = null;
  nextBeforeId: number | null = null;
  loading = false;
  error = '';
  notice = '';

  private request?: Subscription;

  constructor(private readonly service: RecruitmentPendingDecisionsService) {}

  ngOnChanges(): void {
    this.selected = null;
    this.notice = '';
    this.reload();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  get visible(): boolean {
    return !!(this.items.length || this.selected || this.notice || this.error || this.nextBeforeId);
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
        // No permission, or an API without this route: there is nothing to show.
        if (err.status !== 403 && err.status !== 404)
          this.error = 'Não foi possível consultar as decisões pendentes.';
      }
    });
  }

  open(item: PendingDecision): void {
    this.selected = item;
    this.notice = '';
    this.caseOpen.emit(true);
  }

  resolved(message: string): void {
    this.selected = null;
    this.caseOpen.emit(false);
    this.notice = message;
    this.reload();
  }

  close(): void {
    this.selected = null;
    this.caseOpen.emit(false);
    this.reload();
  }
}
