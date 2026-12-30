import { CreatorCommissionStatus, CreatorImportOrder } from '../../../app/core/services/creator-studio.service';
import { localToday } from './order-progress';

export type Destination = Exclude<CreatorCommissionStatus, 'COMPLETED'> | 'SKIP';
export interface BoardCard extends CreatorImportOrder { chosen: boolean; }
export interface BoardList {
  name: string;
  destination: Destination;
  /** A queue's name; empty is the main one. */
  queue: string;
  cards: BoardCard[];
}

export class NotABoardError extends Error {}

const MAX_STEPS = 40;
/** Boards are often decorated with blank letters and emoji. */
const INVISIBLE = /[\u115f\u1160\u2800\u3164\uffa0\u200b-\u200f\u2060\ufeff]/g;
const text = (value: unknown, limit: number) => typeof value === 'string' ? value.replace(INVISIBLE, ' ').replace(/[ \t]+/g, ' ').trim().slice(0, limit).trim() : '';
const heading = (value: unknown) => text(value, 200).replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N})!?.]+$/u, '').slice(0, 60).trim();
const plain = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const items = (value: unknown): any[] => Array.isArray(value) ? value.filter((item) => item && typeof item === 'object') : [];
const byPosition = (a: any, b: any) => (Number(a.pos) || 0) - (Number(b.pos) || 0);

/** Reads Trello's JSON export. Runs only in the browser: nothing leaves it until the artist confirms. */
export function readTrelloBoard(source: string, queues: string[]): { name: string; lists: BoardList[] } {
  let board: any;
  try { board = JSON.parse(source); } catch { throw new NotABoardError(); }
  if (!board || !Array.isArray(board.lists) || !Array.isArray(board.cards)) throw new NotABoardError();
  const checklists = items(board.checklists).sort(byPosition);
  const lists = items(board.lists).filter((list) => !list.closed).sort(byPosition).map((list, index) => {
    const cards = items(board.cards).filter((card) => card.idList === list.id && !card.closed && !card.isTemplate).sort(byPosition);
    let name = heading(list.name);
    // A list without a visible name usually has its title written on the first card.
    if (!name && cards.length && !isWork(cards[0], checklists)) name = heading(cards.shift().name);
    return { name: name || `Lista ${index + 1}`, cards: cards.map((card) => toCard(card, checklists)).filter((card): card is BoardCard => card !== null) };
  }).filter((list) => list.cards.length);
  const waiting = lists.filter((list) => guess(list.name) === 'QUEUED').length;
  return {
    name: heading(board.name),
    lists: lists.map((list) => {
      const destination = guess(list.name);
      return { ...list, destination, queue: destination === 'QUEUED' && waiting > 1 ? queueFor(list.name, queues) : '' };
    })
  };
}

/** The name without what usually follows it: "Duda 2 (Fullbody)" and "Duda - Ícone" are both from Duda. */
export function clientOf(title: string): string {
  const name = title.replace(/\s*[([][^)\]]*[)\]]\s*$/, '').split(/\s[-–—|]\s/)[0].replace(/\s+#?\d{1,3}$/, '').trim();
  return (/[\p{L}\p{N}]/u.test(name) ? name : title).slice(0, 120).trim();
}

function isWork(card: any, checklists: any[]): boolean {
  return !!card.due || !!text(card.desc, 10) || checklists.some((list) => list.idCard === card.id);
}

function toCard(card: any, checklists: any[]): BoardCard | null {
  const title = text(card.name, 160);
  if (!/[\p{L}\p{N}]/u.test(title) || /^https?:\/\/\S+$/i.test(title)) return null;
  // The first eight characters of a Trello id are the moment it was created.
  const created = /^[0-9a-f]{24}$/i.test(card.id) ? new Date(parseInt(card.id.slice(0, 8), 16) * 1000) : null;
  const due = typeof card.due === 'string' ? new Date(card.due) : null;
  return {
    chosen: true, title, clientName: clientOf(title), description: typeof card.desc === 'string' ? card.desc.trim().slice(0, 8000) || null : null,
    requestedOn: created ? localToday(created) : localToday(), dueOn: due && !Number.isNaN(due.getTime()) ? localToday(due) : null,
    steps: checklists.filter((list) => list.idCard === card.id).flatMap((list) => items(list.checkItems).sort(byPosition))
      .map((item) => ({ name: text(item.name, 100), done: item.state === 'complete' })).filter((step) => step.name).slice(0, MAX_STEPS)
  };
}

function guess(name: string): Destination {
  const value = plain(name);
  if (/finish|finaliz|entreg|deliver|\bdone\b|conclui|complet|pront[oa]s?\b|\binfo|regra|\brules?\b|welcome|bem.?vind|\blinks?\b|contat|contact|\btos\b|preco|price|template|modelo/.test(value)) return 'SKIP';
  if (/paus|hold/.test(value)) return 'PAUSED';
  if (/aprova|approv|feedback|esperando cliente|waiting for client/.test(value)) return 'WAITING';
  if (/working|andamento|produ[cs]|fazendo|doing|progress|trabalhando|agora/.test(value)) return 'IN_PROGRESS';
  return 'QUEUED';
}

/** The artist's own queue if there is one with this name; the general line goes to the main queue. */
function queueFor(name: string, queues: string[]): string {
  const short = name.replace(/\b(commissions?|comms?|comiss(?:ões|ão|oes|ao)|encomendas?|queue|fila|pedidos?)\b/giu, '').replace(/^\s*d[aeo]s?\s+/i, '').replace(/\s+/g, ' ').trim();
  if (!short || /^(public|publica|publicas|publico|principal|main|geral|to do|a fazer|abert[oa]s?)$/.test(plain(short))) return '';
  return queues.find((queue) => [plain(name), plain(short)].includes(plain(queue))) ?? short;
}
