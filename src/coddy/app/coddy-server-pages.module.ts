import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { CoddyServerModule } from '../../app/modules/dashboard/servidores/coddy-server.module';
import { ServidoresComponent } from '../../app/modules/dashboard/servidores/servidores.component';

/** /servidores/:communityId/… on the Coddy site: the same screens as the BraFurries dashboard. */
@NgModule({
  imports: [
    CoddyServerModule,
    RouterModule.forChild([
      { path: '', component: ServidoresComponent },
      { path: ':guildId', component: ServidoresComponent },
      { path: ':guildId/:section', component: ServidoresComponent }
    ])
  ]
})
export class CoddyServerPagesModule { }
