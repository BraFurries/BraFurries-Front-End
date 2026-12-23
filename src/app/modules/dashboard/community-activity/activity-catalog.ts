import { CommunityActivityEvent } from '../../../core/services/community-activity.service';

/** What a text needs: who did it and on what (already resolved by the API). */
export interface ActivityTextContext {
  actor: string;
  target: string;
  event: CommunityActivityEvent;
}

type ActivityText = (context: ActivityTextContext) => string;

const on = (target: string, fallback: string) => target && target !== 'item administrativo' ? target : fallback;

/**
 * Texts for activities beyond the original team/access/notes set. Keys are the action
 * codes written by the API; anything missing falls back to the generic text.
 */
export const ACTIVITY_TEXTS: Record<string, ActivityText> = {
  // Equipe
  TEAM_ROLE_DISCORD_LINKED: ({ actor, target }) => `${actor} vinculou um cargo do Discord ao cargo ${target}`,
  TEAM_ROLE_DISCORD_UNLINKED: ({ actor, target }) => `${actor} desvinculou um cargo do Discord do cargo ${target}`,

  // Recrutamento: processo
  RECRUITMENT_PROCESS_CREATED: ({ actor, target }) => `${actor} criou o recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_PROCESS_IMPORTED: ({ actor, target }) => `${actor} importou o recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_PROCESS_RENAMED: ({ actor, target }) => `${actor} renomeou o recrutamento para ${on(target, 'um novo nome')}`,
  RECRUITMENT_PROCESS_PUBLISHED: ({ actor, target }) => `${actor} publicou o recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_PROCESS_CANCELLED: ({ actor, target }) => `${actor} cancelou o recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_PROCESS_ARCHIVED: ({ actor, target }) => `${actor} arquivou o recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_PROCESS_PURGED: ({ actor }) => `${actor} excluiu definitivamente um recrutamento`,
  RECRUITMENT_DRAFT_UPDATED: ({ actor, target }) => `${actor} editou o rascunho do recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_DRAFT_DELETED: ({ actor }) => `${actor} descartou um rascunho de recrutamento`,
  RECRUITMENT_TERMS_UPDATED: ({ actor, target }) => `${actor} atualizou os termos do recrutamento ${on(target, '')}`.trim(),
  RECRUITMENT_ELIGIBILITY_UPDATED: ({ actor, target }) => `${actor} alterou quem pode se inscrever em ${on(target, 'um recrutamento')}`,
  RECRUITMENT_ATTEMPT_POLICY_UPDATED: ({ actor, target }) => `${actor} alterou as regras de tentativas de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_GRADE_POLICY_UPDATED: ({ actor, target }) => `${actor} alterou as regras de nota de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_DECISION_POLICY_UPDATED: ({ actor }) => `${actor} alterou como uma etapa do recrutamento é decidida`,
  RECRUITMENT_ENROLLMENT_OPENED: ({ actor, target }) => `${actor} abriu as inscrições de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_ENROLLMENT_CLOSED: ({ actor, target }) => `${actor} encerrou as inscrições de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_STAGE_ADDED: ({ actor, target }) => `${actor} adicionou uma etapa a ${on(target, 'um recrutamento')}`,
  RECRUITMENT_STAGE_UPDATED: ({ actor, target }) => `${actor} editou uma etapa de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_STAGE_REMOVED: ({ actor, target }) => `${actor} removeu uma etapa de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_STAGES_REORDERED: ({ actor, target }) => `${actor} reordenou as etapas de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_DECIDER_ASSIGNED: ({ actor }) => `${actor} definiu quem decide uma etapa do recrutamento`,
  RECRUITMENT_DECIDER_REVOKED: ({ actor }) => `${actor} removeu um responsável pela decisão de uma etapa`,
  RECRUITMENT_REVIEWER_ASSIGNED: ({ actor }) => `${actor} definiu um avaliador para uma etapa do recrutamento`,
  RECRUITMENT_REVIEWER_REVOKED: ({ actor }) => `${actor} removeu um avaliador de uma etapa do recrutamento`,

  // Recrutamento: candidatos e decisões
  RECRUITMENT_APPLICATION_SUBMITTED: ({ actor, target }) => `${actor} enviou ${on(target, 'uma inscrição')}`,
  RECRUITMENT_APPLICATION_ARCHIVED: ({ actor, target }) => `${actor} arquivou ${on(target, 'uma inscrição')}`,
  RECRUITMENT_APPLICATION_AUTO_ARCHIVED: ({ target }) => `${capitalize(on(target, 'uma inscrição'))} foi arquivada automaticamente`,
  RECRUITMENT_CANDIDATE_ATTEMPT_STARTED: ({ actor }) => `${actor} começou uma prova do recrutamento`,
  RECRUITMENT_CANDIDATE_ATTEMPT_SUBMITTED: ({ actor }) => `${actor} entregou uma prova do recrutamento`,
  RECRUITMENT_ASSESSMENT_SUBMITTED: ({ actor, target }) => `${actor} avaliou ${on(target, 'uma inscrição')}`,
  RECRUITMENT_BALLOT_CAST: ({ actor, target }) => `${actor} votou sobre ${on(target, 'uma inscrição')}`,
  RECRUITMENT_BALLOTS_CONSOLIDATED: ({ target }) => `Os votos sobre ${on(target, 'uma inscrição')} foram consolidados`,
  RECRUITMENT_VOTE_DECISION_FINALIZED: ({ target }) => `A votação sobre ${on(target, 'uma inscrição')} foi concluída`,
  RECRUITMENT_STAGE_DECIDED: ({ actor, target }) => `${actor} decidiu uma etapa de ${on(target, 'uma inscrição')}`,
  RECRUITMENT_STAGE_AUTO_DECIDED: ({ target }) => `Uma etapa de ${on(target, 'uma inscrição')} foi decidida automaticamente`,
  RECRUITMENT_OBJECTIVE_STAGE_FINALIZED: ({ target }) => `A prova objetiva de ${on(target, 'uma inscrição')} foi corrigida`,
  RECRUITMENT_OBJECTIVE_ATTEMPT_GRADED: ({ actor }) => `${actor} corrigiu uma prova objetiva`,
  RECRUITMENT_RESULT_PUBLISHED: ({ actor, target }) => `${actor} publicou o resultado de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_WAITLIST_PROMOTED: ({ actor }) => `${actor} chamou alguém da lista de espera`,
  RECRUITMENT_WAITLIST_REORDERED: ({ actor }) => `${actor} reordenou a lista de espera`,
  RECRUITMENT_REAPPLY_COOLDOWN_SET: ({ actor }) => `${actor} definiu um prazo para um candidato se inscrever de novo`,
  RECRUITMENT_REAPPLY_COOLDOWN_CLEARED: ({ actor }) => `${actor} liberou um candidato para se inscrever de novo`,
  RECRUITMENT_EXAM_ATTEMPT_BLOCKED: () => 'Uma prova foi bloqueada por comportamento suspeito',
  RECRUITMENT_EXAM_COPY_PREVENTED: () => 'Uma tentativa de copiar o conteúdo de uma prova foi bloqueada',
  RECRUITMENT_EXAM_FOCUS_LOST: () => 'Um candidato saiu da tela durante uma prova',
  RECRUITMENT_EXAM_FOCUS_WARNING_ACKNOWLEDGED: ({ actor }) => `${actor} confirmou o aviso de saída da tela na prova`,
  RECRUITMENT_EXAM_BLOCK_APPEAL_REQUESTED: ({ actor }) => `${actor} pediu revisão de uma prova bloqueada`,
  RECRUITMENT_EXAM_BLOCK_APPEAL_DENIED: ({ actor }) => `${actor} negou a revisão de uma prova bloqueada`,
  RECRUITMENT_EXAM_ATTEMPT_REINSTATED: ({ actor }) => `${actor} liberou de novo uma prova bloqueada`,

  // Consultas
  RECRUITMENT_PENDING_DECISIONS_VIEWED: ({ actor }) => `${actor} consultou as decisões pendentes do recrutamento`,
  RECRUITMENT_PENDING_REVIEWS_VIEWED: ({ actor }) => `${actor} consultou as avaliações pendentes do recrutamento`,
  RECRUITMENT_APPLICATION_VIEWED: ({ actor, target }) => `${actor} abriu ${on(target, 'uma inscrição')}`,
  RECRUITMENT_APPLICATION_HISTORY_VIEWED: ({ actor, target }) => `${actor} consultou o histórico de ${on(target, 'uma inscrição')}`,
  RECRUITMENT_MANAGER_QUEUE_VIEWED: ({ actor, target }) => `${actor} consultou a fila de decisões de ${on(target, 'um recrutamento')}`,
  RECRUITMENT_MANAGER_APPLICATION_VIEWED: ({ actor, target }) => `${actor} abriu ${on(target, 'uma inscrição')} na mesa de decisão`,
  RECRUITMENT_MANAGER_EVIDENCE_VIEWED: ({ actor, target }) => `${actor} consultou as avaliações de ${on(target, 'uma inscrição')}`,
  RECRUITMENT_VOTE_TALLY_VIEWED: ({ actor, target }) => `${actor} consultou a apuração de votos de ${on(target, 'uma inscrição')}`,
  RECRUITMENT_GRADE_SUMMARY_VIEWED: ({ actor }) => `${actor} consultou o resumo de notas de uma prova`,
  RECRUITMENT_CANDIDATE_GRADE_VIEWED: ({ actor }) => `${actor} consultou a nota de um candidato`,
  RECRUITMENT_CANDIDATE_GRADE_HISTORY_VIEWED: ({ actor }) => `${actor} consultou o histórico de notas de um candidato`,
  RECRUITMENT_EXAM_BLOCK_REVIEW_VIEWED: ({ actor }) => `${actor} consultou a revisão de uma prova bloqueada`,

  // Moderação e portaria
  MODERATION_STAFF_ROLES_UPDATED: ({ actor }) => `${actor} alterou os cargos da staff de moderação`,
  COLLABORATIVE_MODERATION_UPDATED: ({ actor }) => `${actor} alterou a moderação colaborativa`,
  PORTARIA_BYPASS_CREATED: ({ actor }) => `${actor} liberou uma entrada sem passar pela portaria`,
  PORTARIA_BYPASS_UPDATED: ({ actor }) => `${actor} alterou uma liberação da portaria`,
  PORTARIA_BYPASS_REMOVED: ({ actor }) => `${actor} removeu uma liberação da portaria`,
  PORTARIA_BYPASS_EXPIRED: () => 'Uma liberação da portaria expirou',
  PORTARIA_CLARIFICATION_CONFIG: ({ actor }) => `${actor} alterou os esclarecimentos da portaria`,

  // Servidor
  BACKUP_SETTINGS_UPDATED: ({ actor }) => `${actor} alterou as configurações de backup`,
  BACKUP_CREATE_REQUESTED: ({ actor }) => `${actor} pediu um backup do servidor`,
  BACKUP_CREATE_COMPLETED: () => 'Um backup do servidor foi concluído',
  BACKUP_RESTORE_REQUESTED: ({ actor }) => `${actor} pediu a restauração de um backup`,
  BACKUP_RESTORE_COMPLETED: () => 'A restauração de um backup foi concluída',
  BACKUP_DELETED: ({ actor }) => `${actor} excluiu um backup`,
  THEME_CREATED: ({ actor }) => `${actor} criou um tema do servidor`,
  THEME_UPDATED: ({ actor }) => `${actor} editou um tema do servidor`,
  THEME_DELETED: ({ actor }) => `${actor} excluiu um tema do servidor`,
  THEME_APPLY_REQUESTED: ({ actor }) => `${actor} pediu para aplicar um tema no servidor`,
  THEME_APPLIED: () => 'Um tema foi aplicado no servidor',
  THEME_APPLY_PARTIAL: () => 'Um tema foi aplicado parcialmente no servidor',
  THEME_APPLY_FAILED: () => 'Não foi possível aplicar um tema no servidor',
  THEME_RESTORE_REQUESTED: ({ actor }) => `${actor} pediu para restaurar o visual do servidor`,
  THEME_RESTORED: () => 'O visual do servidor foi restaurado',
  THEME_RESTORE_PARTIAL: () => 'O visual do servidor foi restaurado parcialmente',
  THEME_RESTORE_FAILED: () => 'Não foi possível restaurar o visual do servidor',
  FORM_SAVED: ({ actor }) => `${actor} salvou um formulário do servidor`,
  FORM_PUBLISHED: ({ actor }) => `${actor} publicou um formulário no servidor`,
  FORM_CLOSED: ({ actor }) => `${actor} encerrou um formulário do servidor`,
  FORM_DELETED: ({ actor }) => `${actor} excluiu um formulário do servidor`,
  FORM_RESPONSE_APPROVED: ({ actor }) => `${actor} aprovou uma resposta de formulário`,
  FORM_RESPONSE_REJECTED: ({ actor }) => `${actor} recusou uma resposta de formulário`,
  LEVEL_ROLES_UPDATED: ({ actor }) => `${actor} alterou os cargos por nível`,
  LEVEL_REWARD_CREATED: ({ actor }) => `${actor} criou uma recompensa de nível`,
  LEVEL_REWARD_REMOVED: ({ actor }) => `${actor} removeu uma recompensa de nível`,
  RAFFLE_CREATED: ({ actor }) => `${actor} publicou um sorteio`,
  RAFFLE_ENDED_EARLY: ({ actor }) => `${actor} encerrou um sorteio antes da hora`,
  RAFFLE_CANCELLED: ({ actor }) => `${actor} cancelou um sorteio`,
  RAFFLE_REDRAWN: ({ actor }) => `${actor} trocou o vencedor de um sorteio`,
  WEBHOOK_CREATED: ({ actor }) => `${actor} criou um webhook no servidor`,
  WEBHOOK_DELETED: ({ actor }) => `${actor} excluiu um webhook do servidor`,
  WEBHOOK_MESSAGE_SENT: ({ actor }) => `${actor} enviou uma mensagem por webhook`,
  WEBHOOK_MESSAGE_EDITED: ({ actor }) => `${actor} editou uma mensagem enviada por webhook`,
  MESSAGE_TEMPLATE_SAVED: ({ actor }) => `${actor} salvou um modelo de mensagem`,
  MESSAGE_TEMPLATE_DELETED: ({ actor }) => `${actor} excluiu um modelo de mensagem`,
  MESSAGE_SCHEDULE_SAVED: ({ actor }) => `${actor} agendou uma mensagem`,
  MESSAGE_SCHEDULE_PAUSED: ({ actor }) => `${actor} pausou uma mensagem agendada`,
  MESSAGE_SCHEDULE_RESUMED: ({ actor }) => `${actor} retomou uma mensagem agendada`,
  MESSAGE_SCHEDULE_DELETED: ({ actor }) => `${actor} excluiu uma mensagem agendada`,
  THEME_SCHEDULED: ({ actor }) => `${actor} programou um tema do servidor`,
  THEME_SCHEDULE_RESUMED: ({ actor }) => `${actor} retomou a programação de um tema`,
  THEME_SCHEDULE_CANCELLED: ({ actor }) => `${actor} cancelou a programação de um tema`,
  WEBHOOK_ACTION_REJECTED: ({ actor }) => `${actor} tentou usar um webhook, mas a ação foi recusada`,
  WEBHOOK_ACTION_UNCONFIRMED: ({ actor }) => `${actor} usou um webhook, mas o resultado não foi confirmado`,
  TEMPORARY_ROLE_GRANTED: ({ actor, target }) => `${actor} deu um cargo temporário a ${on(target, 'um membro')}`,
  TEMPORARY_ROLE_RENEWED: ({ actor, target }) => `${actor} renovou o cargo temporário de ${on(target, 'um membro')}`,
  TEMPORARY_ROLE_CANCELLED: ({ actor, target }) => `${actor} cancelou o cargo temporário de ${on(target, 'um membro')}`,

  // Configurações
  VIP_CONFIG_UPDATED: ({ actor }) => `${actor} alterou as configurações de VIP`,
  AI_CONFIG_UPDATED: ({ actor }) => `${actor} alterou as configurações de IA do Coddy`,
  AI_TOKEN_ROTATED: ({ actor }) => `${actor} trocou a chave de IA do Coddy`,
  AI_TOKEN_REMOVED: ({ actor }) => `${actor} removeu a chave de IA do Coddy`,
  ECONOMY_CONFIG_UPDATED: ({ actor }) => `${actor} alterou as configurações da economia`,
  ECONOMY_STORE_ITEM_CREATED: ({ actor, target }) => `${actor} adicionou ${on(target, 'um item')} à loja`,
  ECONOMY_STORE_ITEM_UPDATED: ({ actor, target }) => `${actor} editou ${on(target, 'um item')} da loja`,
  ECONOMY_STORE_ITEM_ARCHIVED: ({ actor, target }) => `${actor} removeu ${on(target, 'um item')} da loja`,
  ECONOMY_BALANCE_ADJUSTED: ({ actor, target }) => `${actor} ajustou o saldo de ${on(target, 'um membro')}`,

  GUILD_SETTINGS_UPDATED: ({ actor, target }) => `${actor} alterou ${on(target, 'as configurações do servidor')}`,

  // Incidentes do Coddy (tratados pela equipe da BraFurries)
  COMMAND_INCIDENTS_STATUS_CHANGED: ({ actor, target }) => `${actor} atualizou a situação d${on(target, 'e um erro do Coddy')}`,
  COMMAND_INCIDENT_NOTIFICATION_REQUESTED: ({ actor, target }) => `${actor} pediu ao Coddy para avisar quem foi afetado pel${on(target, 'o erro')}`
};

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
