import { Component, Input } from '@angular/core';
import { recruitmentStageMarkerClass, recruitmentStageStatusLabel } from './recruitment-labels';

export interface RecruitmentStageStep { stageId: number; position: number; publicName: string; status: string; }

/** Where a case is in the selection. Presentation only; the parent decides the current stage. */
@Component({
  selector: 'app-recruitment-stage-steps',
  standalone: false,
  host: { class: 'block' },
  template: `
    <ol aria-label="Etapas da seleção" class="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
      <li *ngFor="let step of steps; trackBy: byStage" [attr.aria-current]="step.stageId === currentId ? 'step' : null"
        class="flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 sm:min-w-[150px] sm:flex-1"
        [ngClass]="step.stageId === currentId ? 'border-braPurple bg-purple-50' : 'border-gray-200 bg-white'">
        <span aria-hidden="true" class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold"
          [ngClass]="markerClass(step.status)">{{ step.status === 'COMPLETED' ? '✓' : step.status === 'SKIPPED' ? '–' : step.position }}</span>
        <span class="min-w-0 flex-1">
          <span class="block break-words text-sm font-semibold leading-snug text-braDark">{{ step.publicName }}</span>
          <span class="block text-xs" [ngClass]="step.stageId === currentId ? 'font-semibold text-braPurple' : 'text-gray-500'">{{ statusLabel(step.status) }}</span>
        </span>
      </li>
    </ol>
  `
})
export class RecruitmentStageStepsComponent {
  @Input() steps: RecruitmentStageStep[] = [];
  @Input() currentId: number | null = null;

  readonly markerClass = recruitmentStageMarkerClass;
  readonly statusLabel = recruitmentStageStatusLabel;
  readonly byStage = (_: number, step: RecruitmentStageStep) => step.stageId;
}
