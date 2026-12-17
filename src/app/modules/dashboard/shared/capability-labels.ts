import { CommunityCapabilityDefinition } from '../../../core/services/community-capability.service';

export interface CapabilityGroup {
  title: string;
  definitions: CommunityCapabilityDefinition[];
}

const GROUPS: { title: string; prefix: string }[] = [
  { title: 'Comunidade', prefix: 'COMMUNITY_' },
  { title: 'Membros', prefix: 'MEMBER' },
  { title: 'Recrutamento', prefix: 'RECRUITMENT_' },
  { title: 'Times', prefix: 'TEAM_' }
];

const LABELS: Record<string, string> = {
  COMMUNITY_ADMIN: 'Administrador da comunidade',
  TEAM_ASSIGN_MEMBERS: 'Atribuir membros aos cargos abaixo',
  TEAM_MANAGE_STRUCTURE: 'Gerenciar cargos abaixo',
  TEAM_MANAGE_DEMANDS: 'Gerenciar demandas abaixo',
  RECRUITMENT_MANAGE_PROCESSES: 'Gerenciar processos seletivos',
  RECRUITMENT_PUBLISH_PROCESSES: 'Publicar processos seletivos',
  RECRUITMENT_REVIEW_APPLICATIONS: 'Avaliar candidaturas',
  MEMBERS_VIEW: 'Ver membros',
  MEMBER_DETAILS_VIEW: 'Ver detalhes e gerenciar membros',
  MEMBER_NOTES_VIEW: 'Ver notas internas',
  MEMBER_NOTES_MANAGE: 'Gerenciar notas internas'
};

const HELP: Record<string, string> = {
  COMMUNITY_ADMIN: 'Acesso operacional completo. Somente o dono pode adicionar ou remover outro administrador.',
  MEMBERS_VIEW: 'Pesquisar membros e ver a identificação de cada um.',
  MEMBER_DETAILS_VIEW: 'Ficha completa, com advertências, bans e atividade, e ações de gestão do membro.',
  MEMBER_NOTES_VIEW: 'Ler as notas que a staff deixou sobre os membros.',
  MEMBER_NOTES_MANAGE: 'Criar, editar e arquivar notas internas.',
  RECRUITMENT_MANAGE_PROCESSES: 'Criar, configurar e gerenciar processos seletivos e suas etapas.',
  RECRUITMENT_PUBLISH_PROCESSES: 'Publicar e administrar a divulgação dos processos seletivos.',
  RECRUITMENT_REVIEW_APPLICATIONS: 'Analisar inscrições e participar das avaliações de candidaturas.'
};

export function capabilityLabel(code: string): string {
  return LABELS[code] ?? code;
}

export function capabilityHelp(definition: CommunityCapabilityDefinition): string {
  if (HELP[definition.code]) return HELP[definition.code];
  return definition.hierarchicalTeamScope ? 'Vale somente para os cargos abaixo deste na hierarquia.' : '';
}

export function groupCapabilities(definitions: CommunityCapabilityDefinition[]): CapabilityGroup[] {
  const known = GROUPS.map(group => ({
    title: group.title,
    definitions: definitions.filter(definition => definition.code.startsWith(group.prefix))
  }));
  const other = definitions.filter(definition => !GROUPS.some(group => definition.code.startsWith(group.prefix)));
  return [...known, { title: 'Outros', definitions: other }].filter(group => group.definitions.length);
}
