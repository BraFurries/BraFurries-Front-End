/** Scheduling always uses Brasília time, whatever the time zone of the browser. */
const ZONE = 'America/Sao_Paulo';

export function formatSaoPaulo(iso: string | null | undefined): string {
  return iso
    ? new Date(iso).toLocaleString('pt-BR', { timeZone: ZONE, dateStyle: 'short', timeStyle: 'short' })
    : '';
}

/** "2026-12-24T18:00", the format of date and datetime-local inputs. */
export function saoPauloInput(date: Date): string {
  return date.toLocaleString('sv-SE', { timeZone: ZONE }).slice(0, 16).replace(' ', 'T');
}
