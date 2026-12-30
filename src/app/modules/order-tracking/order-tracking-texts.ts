import type { TrackedOrder } from '../../core/services/creator-orders.service';

/** Clients of Brazilian artists are often abroad; the artist's own words are never translated. */
export type TrackingLanguage = 'pt' | 'en';

const PT = {
  by: 'por', ordered: 'Pedido em', due: 'Previsão de entrega', delivered: 'Entregue em', queue: 'Posição na fila', now: 'Etapa atual', steps: 'Etapas',
  state: { DONE: 'Pronta', CURRENT: 'Agora', NEXT: '' },
  status: { QUEUED: 'Na fila', IN_PROGRESS: 'Em produção', WAITING: 'Esperando você', PAUSED: 'Em pausa', COMPLETED: 'Entregue' },
  waiting: (artist: string) => `${artist} precisa de uma resposta sua para continuar.`,
  loading: 'Abrindo a encomenda…', retry: 'Tentar de novo', failed: 'Não conseguimos abrir a encomenda agora',
  unavailable: 'Este link não está disponível', unavailableHint: 'Ele pode ter sido cancelado ou copiado pela metade. Peça um novo link ao artista.',
  own: 'É assim que o seu cliente vê este pedido.',
  followTitle: (artist: string) => `Todas as suas encomendas com ${artist} em um só lugar`,
  followHint: (artist: string) => `Acompanhe pela sua conta da BraFurries. ${artist} confirma que é você.`,
  follow: 'Acompanhar pela minha conta', signIn: 'Entrar e acompanhar', sending: 'Enviando…',
  followFailed: 'Não deu para enviar o pedido. Tente de novo.',
  pending: (artist: string) => `Pedido enviado. Quando ${artist} confirmar, suas encomendas aparecem na sua conta. Até lá, este link continua funcionando.`,
  linked: (artist: string) => `Você acompanha suas encomendas com ${artist} pela sua conta.`, all: 'Ver minhas encomendas',
  other: 'English', language: 'Ver em inglês'
};

const EN: typeof PT = {
  by: 'by', ordered: 'Ordered on', due: 'Expected delivery', delivered: 'Delivered on', queue: 'Place in the queue', now: 'Current step', steps: 'Steps',
  state: { DONE: 'Done', CURRENT: 'Now', NEXT: '' },
  status: { QUEUED: 'In the queue', IN_PROGRESS: 'In progress', WAITING: 'Waiting for you', PAUSED: 'On hold', COMPLETED: 'Delivered' },
  waiting: (artist) => `${artist} needs an answer from you to continue.`,
  loading: 'Opening your order…', retry: 'Try again', failed: 'We could not open this order right now',
  unavailable: 'This link is not available', unavailableHint: 'It may have been cancelled or only partly copied. Ask the artist for a new link.',
  own: 'This is how your client sees this order.',
  followTitle: (artist) => `All your orders with ${artist} in one place`,
  followHint: (artist) => `Follow them from your BraFurries account. ${artist} confirms it is you. The account pages are in Portuguese for now.`,
  follow: 'Follow from my account', signIn: 'Sign in and follow', sending: 'Sending…',
  followFailed: 'Your request could not be sent. Try again.',
  pending: (artist) => `Request sent. Once ${artist} confirms, your orders show up in your account. This link keeps working meanwhile.`,
  linked: (artist) => `You follow your orders with ${artist} from your account.`, all: 'See my orders',
  other: 'Português', language: 'View in Portuguese'
};

export const TRACKING_TEXTS: Record<TrackingLanguage, typeof PT> = { pt: PT, en: EN };

export function trackingDate(date: string, language: TrackingLanguage): string {
  // Civil dates have no time zone; a delivery is a moment, shown in the reader's day.
  const civil = date.length === 10;
  const value = new Date(civil ? `${date}T00:00:00Z` : /Z|[+-]\d\d:\d\d$/.test(date) ? date : `${date}Z`);
  if (Number.isNaN(value.getTime())) return '';
  return new Intl.DateTimeFormat(language === 'pt' ? 'pt-BR' : 'en-US',
    { day: 'numeric', month: 'long', year: 'numeric', ...(civil ? { timeZone: 'UTC' } : {}) }).format(value);
}

/** One line for lists: the step being worked on, or the situation. */
export function trackingSummary(order: TrackedOrder, language: TrackingLanguage): string {
  const status = TRACKING_TEXTS[language].status[order.status];
  if (order.status === 'QUEUED' && order.queuePosition) return `${status}, ${language === 'pt' ? 'posição' : 'place'} ${order.queuePosition}`;
  return order.status === 'IN_PROGRESS' && order.currentStep ? order.currentStep : status;
}
