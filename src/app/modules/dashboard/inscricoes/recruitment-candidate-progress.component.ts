import { Component, Input } from '@angular/core';
import { OwnRecruitmentApplication, OwnRecruitmentStage } from '../../../core/services/recruitment-tracking.service';

const TYPES: Record<string, string> = {
  APPLICATION: 'Formulário de inscrição', ANALYSIS: 'Análise da equipe', HUMAN_EVALUATION: 'Avaliação da equipe',
  AUTO_EVALUATION: 'Prova', INTERVIEW: 'Entrevista', DECISION: 'Decisão da equipe'
};
const STATUS: Record<OwnRecruitmentStage['status'], { label: string; icon: string; badge: string; dot: string }> = {
  APPROVED: { label: 'Aprovado(a)', icon: '✓', badge: 'bg-green-100 text-green-900', dot: 'bg-green-600 text-white' },
  REJECTED: { label: 'Não aprovado(a)', icon: '✕', badge: 'bg-red-100 text-red-900', dot: 'bg-red-600 text-white' },
  IN_PROGRESS: { label: 'Etapa atual', icon: '●', badge: 'bg-braPurple/10 text-braPurple', dot: 'bg-braPurple text-white' },
  IN_REVIEW: { label: 'Em análise', icon: '●', badge: 'bg-amber-100 text-amber-900', dot: 'bg-amber-500 text-white' },
  UPCOMING: { label: 'Próxima', icon: '', badge: 'bg-gray-100 text-gray-600', dot: 'border-2 border-gray-300 bg-white' },
  NOT_REACHED: { label: 'Não realizada', icon: '', badge: 'bg-gray-100 text-gray-600', dot: 'border-2 border-gray-300 bg-white' }
};

/** Where the candidate is in the selection and how each stage ended. */
@Component({
  selector: 'app-recruitment-candidate-progress',
  standalone: false,
  templateUrl: './recruitment-candidate-progress.component.html'
})
export class RecruitmentCandidateProgressComponent {
  @Input({ required: true }) application!: OwnRecruitmentApplication;

  readonly statusOf = STATUS;

  get stages(): OwnRecruitmentStage[] { return this.application.stages ?? []; }

  typeOf(stage: OwnRecruitmentStage): string {
    const type = TYPES[stage.stageType] ?? '';
    return type.toLowerCase() === stage.publicName.trim().toLowerCase() ? '' : type;
  }

  isCurrent(stage: OwnRecruitmentStage): boolean {
    return stage.status === 'IN_PROGRESS' || stage.status === 'IN_REVIEW';
  }

  /** One sentence saying what happened and what the person should expect. */
  get summary(): { title: string; text: string } | null {
    const total = this.stages.length;
    const count = (stage: OwnRecruitmentStage) => `etapa ${this.stages.indexOf(stage) + 1} de ${total}`;
    if (this.application.publicStatus === 'APPROVED') {
      return { title: 'Você foi aprovado(a) nesta seleção!', text: 'Aguarde o contato da equipe com as próximas orientações.' };
    }
    if (this.application.publicStatus === 'WAITLISTED') {
      return { title: 'Você está na lista de espera', text: 'Você passou pela seleção e pode ser chamado(a) quando abrir uma vaga.' };
    }
    if (this.application.publicStatus === 'REJECTED') {
      const stage = this.stages.find(item => item.status === 'REJECTED');
      return { title: 'Sua candidatura não foi aprovada',
        text: stage ? `Ela foi encerrada na ${count(stage)}: ${stage.publicName}.` : 'A seleção foi encerrada para esta candidatura.' };
    }
    const current = this.stages.find(item => this.isCurrent(item));
    if (!current) return null;
    return current.status === 'IN_PROGRESS'
      ? { title: `Você está na ${count(current)}: ${current.publicName}`, text: 'Veja abaixo o que está disponível para você.' }
      : { title: `Você está na ${count(current)}: ${current.publicName}`,
        text: 'A equipe está analisando. Você não precisa fazer nada agora; o andamento aparece aqui.' };
  }
}
