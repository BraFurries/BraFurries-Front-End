import { DragDropModule } from '@angular/cdk/drag-drop';
import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { CreatorCalendarComponent } from './creator-calendar.component';
import { CreatorCommissionDetailsComponent } from './creator-commission-details.component';
import { CreatorProductionComponent } from './creator-production.component';
import { CreatorStageBoardComponent } from './creator-stage-board.component';
import { CreatorStudioComponent } from './creator-studio.component';

const routes: Routes = [
  { path: '', pathMatch: 'full', component: CreatorStudioComponent },
  // Existing deep link becomes a quiet overview, with focused child pages.
  { path: 'producao', component: CreatorProductionComponent, data: { section: 'home' } },
  { path: 'producao/artes', component: CreatorProductionComponent, data: { section: 'arts' } },
  { path: 'producao/dados', component: CreatorStudioComponent, data: { privacyOnly: true } },
  { path: 'producao/processos', component: CreatorProductionComponent, data: { section: 'processes' } },
  { path: 'producao/quadro', redirectTo: '', pathMatch: 'full' },
  { path: 'pedido/:id', component: CreatorCommissionDetailsComponent }
];

/** Studio screens, for hosts that bring their own routes (the Creators site). */
@NgModule({
  declarations: [
    CreatorStudioComponent,
    CreatorProductionComponent,
    CreatorCommissionDetailsComponent,
    CreatorStageBoardComponent
  ],
  imports: [CommonModule, FormsModule, DragDropModule, CreatorCalendarComponent, RouterModule],
  exports: [CreatorStageBoardComponent]
})
export class CreatorStudioScreensModule { }

/** The studio as it is in the BraFurries dashboard. */
@NgModule({ imports: [CreatorStudioScreensModule, RouterModule.forChild(routes)] })
export class CreatorStudioModule { }
