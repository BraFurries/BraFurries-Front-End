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
  followHint: (artist: string) => `Use o código que ${artist} mandou junto com o link. Ele liga suas encomendas à sua conta da BraFurries.`,
  follow: 'Acompanhar', signIn: 'Entrar e acompanhar', sending: 'Vinculando…',
  code: 'Código do artista', badCode: 'Esse código não existe ou já foi usado. Peça outro ao artista.', ownCode: 'Este código é para o seu cliente usar na conta dele.',
  followFailed: 'Não deu para usar o código agora. Tente de novo.',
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
  followHint: (artist) => `Use the code ${artist} sent with the link to add your orders to your BraFurries account. The account pages are in Portuguese for now.`,
  follow: 'Follow', signIn: 'Sign in and follow', sending: 'Linking…',
  code: 'Code from the artist', badCode: 'This code does not exist or was already used. Ask the artist for another one.', ownCode: 'This code is for your client to use in their own account.',
  followFailed: 'The code could not be used right now. Try again.',
  linked: (artist) => `You follow your orders with ${artist} from your account.`, all: 'See my orders',
  other: 'Português', language: 'View in Portuguese'
};

const LANGUAGE_KEY = 'brf.order-language';

/** The last language chosen on any of these pages, or the browser's. */
export function preferredLanguage(document: Document): TrackingLanguage {
  try {
    const chosen = localStorage.getItem(LANGUAGE_KEY);
    if (chosen === 'pt' || chosen === 'en') return chosen;
  } catch { /* Fall back to the browser. */ }
  return /^pt\b/i.test(document.defaultView?.navigator?.language ?? 'pt') ? 'pt' : 'en';
}

export function rememberLanguage(language: TrackingLanguage): void {
  try { localStorage.setItem(LANGUAGE_KEY, language); } catch { /* Asked again next time. */ }
}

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
