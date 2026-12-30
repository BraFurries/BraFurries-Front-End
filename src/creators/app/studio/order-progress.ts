import {
  CreatorCommission, CreatorCommissionStatus, CreatorCommissionStep
} from '../../../app/core/services/creator-studio.service';

export const STATUS_LABELS: Record<CreatorCommissionStatus, string> = {
  QUEUED: 'Na fila',
  IN_PROGRESS: 'Em produção',
  WAITING: 'Esperando o cliente',
  PAUSED: 'Em pausa',
  COMPLETED: 'Entregue'
};

/** Same choice the API makes: the step at work, or the first one still open. */
export function currentStep(steps: CreatorCommissionStep[]): CreatorCommissionStep | null {
  const open = sorted(steps).filter((step) => step.status !== 'DONE');
  return open.find((step) => step.status === 'IN_PROGRESS')
    ?? open.find((step) => step.status === 'WAITING_APPROVAL')
    ?? open[0] ?? null;
}

export type NextAction =
  | { kind: 'STATUS'; status: CreatorCommissionStatus; label: string }
  | { kind: 'STEP'; label: string };

/** The one thing to do next with an order, so every screen offers the same button. */
export function nextAction(order: CreatorCommission): NextAction {
  switch (order.status) {
    case 'QUEUED': return { kind: 'STATUS', status: 'IN_PROGRESS', label: 'Começar' };
    case 'PAUSED': return { kind: 'STATUS', status: 'IN_PROGRESS', label: 'Retomar' };
    case 'WAITING': return { kind: 'STATUS', status: 'IN_PROGRESS', label: 'O cliente respondeu' };
    case 'COMPLETED': return { kind: 'STATUS', status: 'IN_PROGRESS', label: 'Reabrir pedido' };
    case 'IN_PROGRESS': return order.currentStageName
      ? { kind: 'STEP', label: `Concluir ${order.currentStageName}` }
      : { kind: 'STATUS', status: 'COMPLETED', label: 'Marcar como entregue' };
  }
}

/** Share of finished steps, or null when there is nothing to measure. */
export function progressOf(order: CreatorCommission): number | null {
  if (order.status === 'COMPLETED') return 1;
  return order.totalSteps ? (order.completedSteps ?? 0) / order.totalSteps : null;
}

export function stageLabel(order: CreatorCommission): string {
  if (order.status === 'COMPLETED') return 'Entregue';
  if (order.currentStageName) return order.currentStageName;
  return order.totalSteps ? 'Pronto para entregar' : 'Sem etapas';
}

/** Today as a civil date, in the artist's own time zone. */
export function localToday(now = new Date()): string {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

/** "8 de janeiro"; the year only shows when it is not the current one. */
export function civilDate(date: string | null, today = localToday()): string {
  if (!date) return '';
  const value = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(value.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', {
    day: 'numeric', month: 'long', timeZone: 'UTC',
    ...(date.slice(0, 4) === today.slice(0, 4) || isNear(date, today) ? {} : { year: 'numeric' })
  }).format(value);
}

export function dueLabel(due: string | null, today = localToday()): string {
  if (!due) return 'Sem prazo';
  if (due === today) return 'Entrega hoje';
  if (due === addDays(today, 1)) return 'Entrega amanhã';
  return due < today ? `Venceu em ${civilDate(due, today)}` : civilDate(due, today);
}

export function daysLabel(days: number): string {
  return days < 1 ? 'menos de um dia' : days === 1 ? '1 dia' : `${days} dias`;
}

function isNear(date: string, today: string): boolean {
  return date >= addDays(today, -90) && date <= addDays(today, 90);
}

export function sorted(steps: CreatorCommissionStep[]): CreatorCommissionStep[] {
  return [...steps].sort((a, b) => a.position - b.position || a.id - b.id);
}
