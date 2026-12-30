import type { ToolSiteId } from '../tool-site/tool-site';

/**
 * Shared session between brafurries.com.br and its tool sites (coddy. and
 * creators.brafurries.com.br).
 *
 * The tool site keeps a PKCE verifier in sessionStorage and sends only its
 * S256 challenge to the BraFurries site. The BraFurries site, if signed in,
 * asks the API for a one-time code bound to that site's origin and that
 * challenge, and returns it in the URL fragment (never sent to servers or in
 * Referer). The tool site exchanges code + verifier for its own session.
 */

export const sessionHandoffPath = (site: ToolSiteId): string => `/auth/${site}`;
export const SESSION_HANDOFF_RETURN_PATH = '/auth/retorno';

const CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isValidChallenge(value: unknown): value is string {
  return typeof value === 'string' && CHALLENGE_PATTERN.test(value);
}

/** Only same-site absolute paths; never protocol-relative or backslash tricks. */
export function safeReturnPath(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return fallback;
  }
  return value.length > 512 ? fallback : value;
}

export function base64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function createVerifier(): string {
  return base64Url(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

export async function challengeFor(verifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}

/** Reads `a=b&c=d` from a URL fragment. */
export function fragmentParams(fragment: string | null | undefined): URLSearchParams {
  return new URLSearchParams((fragment ?? '').replace(/^#/, ''));
}
