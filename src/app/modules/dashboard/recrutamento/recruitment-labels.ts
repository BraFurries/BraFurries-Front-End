import { RecruitmentStageType } from '../../../core/services/recruitment-drafts.service';

const processStatuses: Readonly<Record<string, string>> = {
  DRAFT: 'Rascunho', SCHEDULED: 'Agendado', ACTIVE: 'Ativo',
  PAUSED: 'Pausado', FINISHED: 'Finalizado', CANCELLED: 'Cancelado', ARCHIVED: 'Arquivado'
};

const visibilities: Readonly<Record<string, string>> = {
  PUBLIC: 'Público', UNLISTED: 'Não listado', PRIVATE: 'Privado'
};

const versionStatuses: Readonly<Record<string, string>> = {
  DRAFT: 'Rascunho', PUBLISHED: 'Publicada', SUPERSEDED: 'Substituída'
};

export const recruitmentStageTypes: { value: RecruitmentStageType; label: string }[] = [
  { value: 'APPLICATION', label: 'Inscrição' },
  { value: 'ANALYSIS', label: 'Análise' },
  { value: 'HUMAN_EVALUATION', label: 'Avaliação humana' },
  { value: 'AUTO_EVALUATION', label: 'Avaliação automática' },
  { value: 'INTERVIEW', label: 'Entrevista' },
  { value: 'DECISION', label: 'Decisão' },
  { value: 'CUSTOM', label: 'Personalizada' }
];

function labelFor(labels: Readonly<Record<string, string>>, value: string, fallback: string): string {
  return Object.prototype.hasOwnProperty.call(labels, value) ? labels[value] : fallback;
}

export function recruitmentProcessStatusLabel(value: string): string {
  return labelFor(processStatuses, value, 'Situação não reconhecida');
}

export function recruitmentVisibilityLabel(value: string): string {
  return labelFor(visibilities, value, 'Visibilidade não reconhecida');
}

export function recruitmentVersionStatusLabel(value: string): string {
  return labelFor(versionStatuses, value, 'Situação não reconhecida');
}

export function recruitmentStageTypeLabel(value: string): string {
  return recruitmentStageTypes.find(item => item.value === value)?.label ?? 'Tipo não reconhecido';
}

const applicationStatuses: Readonly<Record<string, string>> = {
  IN_PROGRESS: 'Em andamento', ON_HOLD: 'Em espera', AWAITING_PUBLICATION: 'Aguardando publicação',
  APPROVED: 'Aprovada', REJECTED: 'Reprovada', WITHDRAWN: 'Desistência', CANCELLED: 'Cancelada'
};

const stageStatuses: Readonly<Record<string, string>> = {
  PENDING: 'Pendente', IN_PROGRESS: 'Em andamento', AWAITING_CANDIDATE: 'Aguardando candidato',
  AWAITING_REVIEW: 'Aguardando avaliação', AWAITING_PUBLICATION: 'Aguardando publicação',
  COMPLETED: 'Concluída', SKIPPED: 'Ignorada', BLOCKED: 'Bloqueada'
};

export function recruitmentApplicationStatusLabel(value: string): string {
  return labelFor(applicationStatuses, value, 'Situação não reconhecida');
}

export function recruitmentStageStatusLabel(value: string | null): string {
  return value === null ? 'Sem registro de andamento' : labelFor(stageStatuses, value, 'Situação não reconhecida');
}
