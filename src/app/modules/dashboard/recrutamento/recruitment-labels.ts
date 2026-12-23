import type { ReviewAnswerQuestion } from '../../../core/services/recruitment-tracking.service';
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
  APPROVED: 'Aprovada', WAITLISTED: 'Lista de espera', REJECTED: 'Reprovada', WITHDRAWN: 'Desistência',
  CANCELLED: 'Cancelada', ARCHIVED: 'Arquivada'
};

const stageStatuses: Readonly<Record<string, string>> = {
  PENDING: 'Ainda não começou', IN_PROGRESS: 'Em andamento', AWAITING_CANDIDATE: 'Aguardando candidato', AWAITING_CONSOLIDATION: 'Prova encerrada',
  AWAITING_REVIEW: 'Aguardando avaliação', AWAITING_ASSESSMENTS: 'Aguardando pareceres', AWAITING_DECISION: 'Aguardando decisão', AWAITING_PUBLICATION: 'Aguardando publicação',
  COMPLETED: 'Concluída', SKIPPED: 'Ignorada', BLOCKED: 'Bloqueada'
};

export function recruitmentApplicationStatusLabel(value: string): string {
  return labelFor(applicationStatuses, value, 'Situação não reconhecida');
}

export function recruitmentStageStatusLabel(value: string | null): string {
  return value === null ? 'Sem registro de andamento' : labelFor(stageStatuses, value, 'Situação não reconhecida');
}

export function recruitmentAnswerEntries(answers: Record<string,unknown> | null | undefined, questions: ReviewAnswerQuestion[] = []): {question:string;value:string}[] {
  if (!answers) return [];
  const known = new Set(questions.map(question => question.id));
  const entries = questions.map(question => ({
    question: question.label || 'Pergunta sem título',
    value: formatRecruitmentAnswer(Object.prototype.hasOwnProperty.call(answers,question.id) ? answers[question.id] : null,question)
  }));
  for (const [id,value] of Object.entries(answers)) {
    if (!known.has(id)) entries.push({question:'Pergunta indisponível ('+id+')',value:formatRecruitmentAnswer(value)});
  }
  return entries;
}

function formatRecruitmentAnswer(value: unknown, question?: ReviewAnswerQuestion): string {
  if (value === null || value === undefined || value === '') return 'Não respondida';
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (Array.isArray(value)) return value.length ? value.map(item => formatRecruitmentAnswer(item,question)).join(', ') : 'Não respondida';
  if (typeof value === 'string') return question?.options?.find(option => option.id === value)?.label ?? value;
  return typeof value === 'number' ? String(value) : JSON.stringify(value);
}

export function recruitmentApplicationStatusClass(status:string):string {
  switch(status) {
    case 'APPROVED': return 'bg-green-50 text-green-800';
    case 'REJECTED': case 'CANCELLED': return 'bg-red-50 text-red-800';
    case 'WAITLISTED': return 'bg-blue-50 text-blue-800';
    case 'IN_PROGRESS': return 'bg-purple-50 text-braPurple';
    case 'ON_HOLD': case 'AWAITING_PUBLICATION': return 'bg-amber-50 text-amber-800';
    default: return 'bg-gray-100 text-gray-600';
  }
}

export function recruitmentStageStatusClass(status:string|null):string {
  switch(status) {
    case 'COMPLETED': return 'bg-green-50 text-green-800';
    case 'IN_PROGRESS': case 'AWAITING_CANDIDATE': case 'AWAITING_REVIEW': case 'AWAITING_ASSESSMENTS': case 'AWAITING_DECISION': return 'bg-purple-50 text-braPurple';
    case 'AWAITING_PUBLICATION': case 'BLOCKED': case 'AWAITING_CONSOLIDATION': return 'bg-amber-50 text-amber-800';
    default: return 'bg-gray-100 text-gray-600';
  }
}

export function recruitmentStageMarkerClass(status:string|null):string {
  switch(status) {
    case 'COMPLETED': return 'border-green-200 bg-green-50 text-green-700';
    case 'IN_PROGRESS': case 'AWAITING_CANDIDATE': case 'AWAITING_REVIEW': case 'AWAITING_ASSESSMENTS': case 'AWAITING_DECISION': return 'border-braPurple/30 bg-purple-50 text-braPurple';
    case 'AWAITING_PUBLICATION': case 'BLOCKED': case 'AWAITING_CONSOLIDATION': return 'border-amber-200 bg-amber-50 text-amber-800';
    default: return 'border-gray-200 bg-white text-gray-500';
  }
}

export function recruitmentExamAttemptStatusLabel(value:string):string {
  return labelFor({STARTED:'Iniciada',BLOCKED:'Bloqueada',EXPIRED:'Expirada',SUBMITTED:'Enviada'},value,'Situação não reconhecida');
}
export function recruitmentExamAppealStatusLabel(value:string):string {
  return labelFor({PENDING:'Aguardando análise',APPROVED:'Aprovada',DENIED:'Negada'},value,'Situação não reconhecida');
}
export function recruitmentExamEventLabel(value:string):string {
  return labelFor({FOCUS_LOST:'Perda de foco',COPY_PREVENTED:'Cópia impedida'},value,'Evento não reconhecido');
}
export function recruitmentExamSignalSourceLabel(value:string):string {
  return labelFor({TAB_HIDDEN:'Aba ocultada',WINDOW_BLUR:'Janela perdeu o foco',COPY:'Copiar',CUT:'Recortar',CONTEXT_MENU:'Menu de contexto'},value,'Origem não reconhecida');
}
