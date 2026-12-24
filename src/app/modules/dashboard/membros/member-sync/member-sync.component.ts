import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, OnChanges, OnDestroy, Output } from '@angular/core';
import { Subscription, switchMap, takeWhile, timer } from 'rxjs';

import { CommunityAccessService, CommunitySyncRun } from '../../../../core/services/community-access.service';

const POLL_INTERVAL_MS = 3000;

/** Rereads the whole Discord member list on demand, for when the directory looks out of date. */
@Component({
  selector: 'app-member-sync',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './member-sync.component.html'
})
export class MemberSyncComponent implements OnChanges, OnDestroy {
  @Input({ required: true }) communityId!: number;
  @Output() readonly synced = new EventEmitter<void>();

  latest: CommunitySyncRun | null = null;
  requesting = false;
  errorMessage = '';
  private request?: Subscription;
  private polling?: Subscription;

  constructor(private readonly communityAccess: CommunityAccessService) {}

  ngOnChanges(): void {
    this.stop();
    this.latest = null;
    this.requesting = false;
    this.errorMessage = '';
    // Without a previous result the action is still available, so a failure here stays silent.
    this.request = this.communityAccess.getLatestSync(this.communityId).subscribe({
      next: run => {
        this.latest = run;
        if (this.isActive(run)) this.follow();
      },
      error: () => undefined
    });
  }

  ngOnDestroy(): void {
    this.stop();
  }

  get inProgress(): boolean {
    return this.requesting || this.isActive(this.latest);
  }

  /** The API sends server time (UTC) without an offset. */
  get completedAt(): string | null {
    const value = this.latest?.completedAt;
    if (!value) return null;
    return /(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`;
  }

  sync(): void {
    if (this.inProgress) return;
    this.requesting = true;
    this.errorMessage = '';
    this.stop();
    this.request = this.communityAccess.requestSync(this.communityId).subscribe({
      next: () => this.follow(),
      error: error => {
        this.requesting = false;
        this.errorMessage = error?.error?.message || 'Não foi possível pedir a sincronização.';
      }
    });
  }

  private follow(): void {
    this.polling?.unsubscribe();
    this.polling = timer(0, POLL_INTERVAL_MS).pipe(
      switchMap(() => this.communityAccess.getLatestSync(this.communityId)),
      takeWhile(run => this.isActive(run), true)
    ).subscribe({
      next: run => {
        this.latest = run;
        this.requesting = false;
        if (run?.status === 'SUCCESS') this.synced.emit();
      },
      error: () => {
        this.latest = null;
        this.requesting = false;
        this.errorMessage = 'Não foi possível acompanhar a sincronização. Ela pode continuar em segundo plano.';
      }
    });
  }

  private stop(): void {
    this.request?.unsubscribe();
    this.polling?.unsubscribe();
  }

  private isActive(run: CommunitySyncRun | null): boolean {
    return run?.status === 'QUEUED' || run?.status === 'RUNNING';
  }
}
