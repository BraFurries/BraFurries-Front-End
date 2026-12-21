import { recruitmentStageTypeLabel } from './recruitment-labels';

/** Portable process file understood by the API (`brafurries.recruitment.process`, v1). */
export const IMPORT_SCHEMA = 'brafurries.recruitment.process';
export const IMPORT_VERSION = 1;
export const IMPORT_MAX_BYTES = 1024 * 1024;
export const IMPORT_MAX_STAGES = 30;

const STAGE_TYPES = ['APPLICATION', 'ANALYSIS', 'HUMAN_EVALUATION', 'AUTO_EVALUATION', 'INTERVIEW', 'DECISION', 'CUSTOM'];

export interface ImportSummary {
  title: string;
  description: string;
  stages: { name: string; type: string }[];
  roles: string[];
  networks: string[];
  hasTerms: boolean;
}

export type ImportParse =
  | { ok: true; document: Record<string, unknown>; summary: ImportSummary }
  | { ok: false; error: string };

/**
 * Light client-side check so obvious mistakes fail before the request. The API
 * remains the authority: it re-validates everything and resolves roles and networks.
 */
export function parseImportFile(text: string, size: number): ImportParse {
  if (size > IMPORT_MAX_BYTES) return { ok: false, error: 'O arquivo é maior que 1 MB.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  const document = asRecord(parsed);
  if (!document || document['schema'] !== IMPORT_SCHEMA) {
    return { ok: false, error: 'Este arquivo não é um processo seletivo da BraFurries.' };
  }
  if (document['version'] !== IMPORT_VERSION) {
    return { ok: false, error: 'Versão do arquivo não suportada.' };
  }
  const process = asRecord(document['process']);
  const title = typeof process?.['title'] === 'string' ? process['title'].trim() : '';
  if (!process || !title) return { ok: false, error: 'O arquivo precisa informar o nome do processo.' };
  const stages = document['stages'];
  if (!Array.isArray(stages) || !stages.length) return { ok: false, error: 'O arquivo precisa ter ao menos uma etapa.' };
  if (stages.length > IMPORT_MAX_STAGES) return { ok: false, error: `O arquivo tem mais de ${IMPORT_MAX_STAGES} etapas.` };
  const summaryStages: { name: string; type: string }[] = [];
  for (let index = 0; index < stages.length; index++) {
    const stage = asRecord(stages[index]);
    const name = typeof stage?.['internalName'] === 'string' ? stage['internalName'].trim() : '';
    const publicName = typeof stage?.['publicName'] === 'string' ? stage['publicName'].trim() : '';
    const type = stage?.['stageType'];
    if (!stage || !name || !publicName || typeof type !== 'string' || !STAGE_TYPES.includes(type)) {
      return { ok: false, error: `Etapa ${index + 1} inválida: informe nome interno, nome público e tipo.` };
    }
    summaryStages.push({ name, type });
  }
  const eligibility = asRecord(document['eligibility']);
  const roles = Array.isArray(eligibility?.['requiredRoles'])
    ? (eligibility['requiredRoles'] as unknown[]).filter((item): item is string => typeof item === 'string') : [];
  const networks = Array.isArray(eligibility?.['networkRequirements'])
    ? (eligibility['networkRequirements'] as unknown[]).map(item => asRecord(item)?.['networkName'])
      .filter((item): item is string => typeof item === 'string') : [];
  return {
    ok: true,
    document,
    summary: {
      title,
      description: typeof process['description'] === 'string' ? process['description'] : '',
      stages: summaryStages,
      roles,
      networks,
      hasTerms: typeof document['termsText'] === 'string' && !!(document['termsText'] as string).trim()
    }
  };
}

export function importStageLabel(type: string): string {
  return recruitmentStageTypeLabel(type);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
