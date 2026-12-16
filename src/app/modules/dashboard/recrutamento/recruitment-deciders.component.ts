import { Component } from '@angular/core';
import { RecruitmentReviewerAssignmentsService } from '../../../core/services/recruitment-reviewer-assignments.service';
import { RecruitmentStageDecidersService } from '../../../core/services/recruitment-stage-deciders.service';
import { RecruitmentReviewersComponent } from './recruitment-reviewers.component';

/** Final deciders per stage. The API remains the authority for every decision. */
@Component({
  selector: 'app-recruitment-deciders',
  standalone: false,
  templateUrl: './recruitment-reviewers.component.html',
  providers: [{ provide: RecruitmentReviewerAssignmentsService, useExisting: RecruitmentStageDecidersService }]
})
export class RecruitmentDecidersComponent extends RecruitmentReviewersComponent {
  override readonly copy = {
    title: 'Responsáveis pela decisão',
    help: 'Como funcionam os decisores',
    helpText: 'Numa etapa com decisores, somente eles registram a decisão humana. Eles precisam de vínculo ativo e permissão de revisão de candidaturas. Votações com resultado definitivo continuam encerrando automaticamente quando essa opção está ativa.',
    listTitle: 'Decisores',
    empty: 'Nenhum decisor designado: a decisão desta etapa fica com quem gerencia os processos.',
    unavailable: 'Decisores indisponíveis: o recurso pode não estar ativado ou sua permissão mudou.'
  };
}
