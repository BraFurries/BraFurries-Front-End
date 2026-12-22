import { challengeFor, createVerifier, fragmentParams, isValidChallenge, safeReturnPath } from './session-handoff';

describe('session handoff helpers', () => {
  it('derives the RFC 7636 S256 challenge', async () => {
    expect(await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'))
      .toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('creates 43-char base64url verifiers whose challenge is valid', async () => {
    const verifier = createVerifier();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(isValidChallenge(await challengeFor(verifier))).toBeTrue();
    expect(createVerifier()).not.toBe(verifier);
  });

  it('accepts only same-site absolute return paths', () => {
    expect(safeReturnPath('/servidores/1/2/overview', '/x')).toBe('/servidores/1/2/overview');
    expect(safeReturnPath('//evil.example', '/x')).toBe('/x');
    expect(safeReturnPath('https://evil.example', '/x')).toBe('/x');
    expect(safeReturnPath('/\\evil.example', '/x')).toBe('/x');
    expect(safeReturnPath(null, '/x')).toBe('/x');
    expect(safeReturnPath('/' + 'a'.repeat(600), '/x')).toBe('/x');
  });

  it('rejects malformed challenges', () => {
    expect(isValidChallenge('short')).toBeFalse();
    expect(isValidChallenge('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-c+')).toBeFalse();
    expect(isValidChallenge(undefined)).toBeFalse();
  });

  it('reads fragment parameters', () => {
    const params = fragmentParams('#code=abc&return=%2Fservidores');
    expect(params.get('code')).toBe('abc');
    expect(params.get('return')).toBe('/servidores');
  });
});
