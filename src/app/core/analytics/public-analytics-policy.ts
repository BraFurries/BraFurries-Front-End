/**
 * Default-deny policy: never measure authenticated, token-bearing or unknown
 * routes. Only the canonical production HTTPS origins are eligible.
 */
export const ANALYTICS_ID = 'G-CZ3HJVJWSK';
export const CONSENT_COOKIE = 'brf_analytics_consent';
export const CONSENT_MAX_AGE = 60 * 60 * 24 * 180;
export type AnalyticsConsent = 'granted' | 'denied' | null;
export interface PublicAnalyticsPage {
  location: string;
  title: string;
}

const publicPages: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'brafurries.com.br': {
    '/': 'BraFurries', '/sobre': 'Sobre a BraFurries', '/comunidade': 'Comunidade',
    '/eventos': 'Eventos', '/coddy': 'Coddy', '/coddy/docs': 'Documentação do Coddy',
    '/tos': 'Termos de uso', '/privacidade': 'Privacidade', '/regras': 'Regras'
  },
  'coddy.brafurries.com.br': {
    '/': 'Coddy', '/docs': 'Documentação do Coddy',
    '/privacidade': 'Privacidade do Coddy', '/termos': 'Termos do Coddy'
  },
  'creators.brafurries.com.br': { '/': 'BraFurries Creators' }
};

export function publicAnalyticsPage(origin: string, route: string): PublicAnalyticsPage | null {
  let url: URL;
  try { url = new URL(origin); } catch { return null; }
  if (url.protocol !== 'https:' || url.origin !== origin || url.port ||
      !Object.hasOwn(publicPages, url.hostname) || !route.startsWith('/') ||
      route.startsWith('//') || /[?#;\\]/.test(route)) return null;

  // Do not send dynamic event slugs, titles, or arbitrary URL parameters.
  const path = route.replace(/\/+$/, '') || '/';
  if (url.hostname === 'brafurries.com.br' && /^\/eventos\/[^/]+$/.test(path)) {
    return { location: origin + '/eventos/detalhe', title: 'Detalhes de evento' };
  }
  const pages = publicPages[url.hostname];
  return Object.hasOwn(pages, path) ? { location: origin + path, title: pages[path] } : null;
}

/** Only an origin, never a referrer's path, username, query or fragment. */
export function analyticsReferrer(referrer: string): string {
  try {
    const url = new URL(referrer);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin + '/' : '';
  } catch { return ''; }
}

export function readAnalyticsConsent(cookies: string): AnalyticsConsent {
  const values = cookies.split(';').map(item => item.trim())
    .filter(item => item.startsWith(CONSENT_COOKIE + '='))
    .map(item => item.slice(CONSENT_COOKIE.length + 1));
  // Ambiguous or malformed cookies fail closed.
  if (values.includes('denied')) return 'denied';
  return values.length === 1 && values[0] === 'granted' ? 'granted' : null;
}

export function analyticsConsentCookie(consent: Exclude<AnalyticsConsent, null>): string {
  return CONSENT_COOKIE + '=' + consent + '; Domain=brafurries.com.br; Path=/; Secure; SameSite=Lax; Max-Age=' + CONSENT_MAX_AGE;
}
