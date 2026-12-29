import { registerLocaleData } from '@angular/common';
import localePt from '@angular/common/locales/pt';
import { PublicEvent } from '../../../../core/services/public-events.service';
import {
  buildCalendarFile, dayLabel, eventIdFromSlug, eventPath, priceLabel, safeExternalUrl, ticketStatus, timeLabel
} from './public-event.format';

registerLocaleData(localePt);

export function publicEvent(changes: Partial<PublicEvent> = {}): PublicEvent {
  return {
    id: 7, eventName: 'Boliche das Patinhas', city: 'Curitiba', localeAbbrev: 'PR', localeName: 'Paraná', pointName: 'Boliche',
    startingDatetime: '2027-01-23T15:00:00', endingDatetime: '2027-01-23T20:30:00', price: 45, maxPrice: null,
    priceConfirmed: true, outOfTickets: false, salesEnded: false, eventLogoUrl: null, ...changes
  };
}

describe('public event format', () => {
  it('builds links that survive a rename and rejects anything else', () => {
    expect(eventPath({ id: 7, eventName: 'Convenção: São João!' })).toBe('/eventos/7-convencao-sao-joao');
    expect(eventPath({ id: 7, eventName: '🐾' })).toBe('/eventos/7');
    expect(eventIdFromSlug('7-nome-antigo')).toBe(7);
    expect(eventIdFromSlug('7')).toBe(7);
    expect(['', 'abc', '7abc', '0-x', '-7'].map(eventIdFromSlug)).toEqual([null, null, null, null, null]);
  });

  it('describes dates and prices', () => {
    expect(dayLabel(publicEvent())).toBe('Sábado, 23 de janeiro de 2027');
    expect(timeLabel(publicEvent())).toBe('Das 15h às 20h30');
    expect(dayLabel(publicEvent({ endingDatetime: '2027-01-25T10:00:00' }))).toBe('De 23 a 25 de janeiro de 2027');
    expect(dayLabel(publicEvent({ endingDatetime: '2027-02-01T10:00:00' }))).toBe('De 23 de janeiro a 1 de fevereiro de 2027');
    expect(priceLabel(publicEvent({ price: 0 }))).toBe('Grátis');
    expect(priceLabel(publicEvent({ price: 45.5 }))).toBe('R$ 45,50');
    expect(priceLabel(publicEvent({ maxPrice: 90 }))).toBe('A partir de R$ 45');
    expect(priceLabel(publicEvent({ maxPrice: 90 }), 'full')).toBe('De R$ 45 a R$ 90');
    expect(ticketStatus(publicEvent({ outOfTickets: true }))).toBe('Ingressos esgotados');
  });

  it('only links to web addresses', () => {
    expect(safeExternalUrl('https://exemplo.com/a')).toBe('https://exemplo.com/a');
    expect(safeExternalUrl('exemplo.com.br/ingresso')).toBe('https://exemplo.com.br/ingresso');
    expect(['javascript:alert(1)', 'em breve', 'None', '', null].map(safeExternalUrl)).toEqual([null, null, null, null, null]);
  });

  it('writes a calendar file at the local time of the event', () => {
    const file = buildCalendarFile(publicEvent({ eventName: 'Jogos, pizza; e mais' }), 'https://x/eventos/7', new Date('2026-12-29T22:00:00Z'));
    expect(file).toContain('DTSTART:20270123T150000\r\nDTEND:20270123T203000\r\n');
    expect(file).toContain('DTSTAMP:20261229T220000Z');
    expect(file).toContain('SUMMARY:Jogos\\, pizza\\; e mais');
  });
});
