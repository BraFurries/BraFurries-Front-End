import { formatDate, formatNumber } from '@angular/common';
import { PublicEvent } from '../../../../core/services/public-events.service';

const LOCALE = 'pt-BR';

export function normalizeText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

/** The id finds the event, so renaming it never breaks a shared link. */
export function eventPath(event: Pick<PublicEvent, 'id' | 'eventName'>): string {
  const slug = normalizeText(event.eventName).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `/eventos/${event.id}${slug ? '-' + slug : ''}`;
}

export function eventIdFromSlug(slug: string | null): number | null {
  const match = /^([1-9]\d{0,9})(?:-|$)/.exec(slug ?? '');
  return match ? Number(match[1]) : null;
}

export function isFree(event: PublicEvent): boolean {
  return (event.price ?? 0) <= 0;
}

export function priceLabel(event: PublicEvent, style: 'short' | 'full' = 'short'): string {
  if (isFree(event)) return 'Grátis';
  const price = money(event.price!);
  if ((event.maxPrice ?? 0) <= event.price!) return price;
  return style === 'short' ? `A partir de ${price}` : `De ${price} a ${money(event.maxPrice!)}`;
}

export function ticketStatus(event: PublicEvent): string | null {
  if (event.outOfTickets) return 'Ingressos esgotados';
  return event.salesEnded ? 'Vendas encerradas' : null;
}

export function isSingleDay(event: PublicEvent): boolean {
  return !event.endingDatetime || event.startingDatetime?.slice(0, 10) === event.endingDatetime.slice(0, 10);
}

export function dayLabel(event: PublicEvent): string {
  if (!event.startingDatetime) return 'Data a confirmar';
  if (isSingleDay(event)) return capitalize(date(event.startingDatetime, "EEEE, d 'de' MMMM 'de' y"));
  const sameMonth = event.startingDatetime.slice(0, 7) === event.endingDatetime!.slice(0, 7);
  return `De ${date(event.startingDatetime, sameMonth ? 'd' : "d 'de' MMMM")} a ${date(event.endingDatetime!, "d 'de' MMMM 'de' y")}`;
}

export function timeLabel(event: PublicEvent): string {
  if (!event.startingDatetime) return '';
  const start = time(event.startingDatetime);
  if (!event.endingDatetime) return `A partir das ${start}`;
  return isSingleDay(event)
    ? `Das ${start} às ${time(event.endingDatetime)}`
    : `Começa às ${start} e termina às ${time(event.endingDatetime)}`;
}

export function monthLabel(event: PublicEvent): string {
  return event.startingDatetime ? capitalize(date(event.startingDatetime, "MMMM 'de' y")) : 'Data a confirmar';
}

export function dayNumber(event: PublicEvent): string {
  return event.startingDatetime ? date(event.startingDatetime, 'd') : '?';
}

export function weekday(event: PublicEvent): string {
  return event.startingDatetime ? date(event.startingDatetime, 'EEEE').replace('-feira', '') : '';
}

/** Organizers often type addresses without the scheme; other schemes are never linked. */
export function safeExternalUrl(url: string | null): string | null {
  const value = url?.trim();
  if (!value || value === 'None') return null;
  if (/^https?:\/\//i.test(value)) return value;
  return /^[\w-]+(\.[\w-]+)+([/?#]|$)/.test(value) ? `https://${value}` : null;
}

/** Times stay "floating": the event happens at local time, wherever the file is opened. */
export function buildCalendarFile(event: PublicEvent, url: string, now = new Date()): string {
  const stamp = (value: string) => value.slice(0, 19).replace(/[-:]/g, '').padEnd(15, '0');
  const text = (value: string) => value.replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const place = [event.pointName, event.city, event.localeAbbrev].filter(Boolean).join(', ');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BraFurries//Agenda//PT-BR', 'BEGIN:VEVENT',
    `UID:evento-${event.id}@brafurries.com.br`,
    `DTSTAMP:${now.toISOString().slice(0, 19).replace(/[-:]/g, '')}Z`,
    `DTSTART:${stamp(event.startingDatetime!)}`,
    ...(event.endingDatetime ? [`DTEND:${stamp(event.endingDatetime)}`] : []),
    `SUMMARY:${text(event.eventName)}`, `LOCATION:${text(place)}`, `URL:${url}`,
    'END:VEVENT', 'END:VCALENDAR', ''
  ].join('\r\n');
}

function date(value: string, format: string): string { return formatDate(value, format, LOCALE); }

function time(value: string): string {
  return date(value, 'mm') === '00' ? date(value, "H'h'") : date(value, "H'h'mm");
}

function money(value: number): string {
  return `R$ ${formatNumber(value, LOCALE, Number.isInteger(value) ? '1.0-0' : '1.2-2')}`;
}

function capitalize(text: string): string { return text.charAt(0).toUpperCase() + text.slice(1); }
