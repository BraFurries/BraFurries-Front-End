import { NgModule, inject } from '@angular/core';
import { ActivatedRouteSnapshot, Router, RouterModule, Routes } from '@angular/router';
import { CreatorCommissionDetailsComponent } from '../../../app/modules/dashboard/creators/creator-commission-details.component';
import { CreatorProductionComponent } from '../../../app/modules/dashboard/creators/creator-production.component';
import { CreatorStudioComponent } from '../../../app/modules/dashboard/creators/creator-studio.component';
import { CreatorStudioScreensModule } from '../../../app/modules/dashboard/creators/creator-studio.module';
import { AtelierComponent } from './atelier.component';
import { CalendarPageComponent } from './calendar-page.component';
import { ClientComponent } from './client.component';
import { ClientsComponent } from './clients.component';
import { ImportBoardComponent } from './import-board.component';
import { OrdersComponent } from './orders.component';
import { PaceComponent } from './pace.component';
import { ReferencesComponent } from './references.component';
import { ShowProgressComponent } from './show-progress.component';
import { StudioShellComponent } from './studio-shell.component';
import { StudioStore } from './studio-store.service';
import { TodayComponent } from './today.component';

/** /pedido/:id opens the order beside the current page; from outside, beside the order board. */
export const openOrderBeside = (route: ActivatedRouteSnapshot) => {
  const router = inject(Router);
  const here = router.parseUrl(router.url);
  const inside = /^\/estudio(?!\/pedido\/)(\/|\?|$)/.test(router.url);
  const target = inside ? here : router.parseUrl('/estudio/pedidos');
  target.queryParams = { ...target.queryParams, pedido: route.paramMap.get('id') };
  return target;
};

export const studioRoutes: Routes = [{
  path: '',
  component: StudioShellComponent,
  providers: [StudioStore],
  children: [
    { path: '', pathMatch: 'full', component: TodayComponent },
    { path: 'pedidos', component: OrdersComponent },
    { path: 'importar', component: ImportBoardComponent },
    { path: 'calendario', component: CalendarPageComponent },
    { path: 'clientes', component: ClientsComponent },
    { path: 'clientes/:orderId', component: ClientComponent },
    { path: 'referencias', component: ReferencesComponent },
    { path: 'ritmo', component: PaceComponent },
    { path: 'pedido/:id', pathMatch: 'full', canActivate: [openOrderBeside], children: [] },
    { path: 'pedido/:id/ficha', component: CreatorCommissionDetailsComponent },
    { path: 'producao', component: AtelierComponent },
    { path: 'producao/andamento', component: ShowProgressComponent },
    { path: 'producao/artes', component: CreatorProductionComponent, data: { section: 'arts' } },
    { path: 'producao/processos', component: CreatorProductionComponent, data: { section: 'processes' } },
    { path: 'producao/dados', component: CreatorStudioComponent, data: { privacyOnly: true } },
    { path: '**', redirectTo: '' }
  ]
}];

/** The shared studio screens are not standalone, so the site loads them through a module. */
@NgModule({ imports: [CreatorStudioScreensModule, RouterModule.forChild(studioRoutes)] })
export class CreatorsStudioModule { }
