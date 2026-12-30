import { analyticsConsentCookie, analyticsReferrer, publicAnalyticsPage, readAnalyticsConsent } from './public-analytics-policy';

describe('public analytics policy', () => {
  const main = 'https://brafurries.com.br';
  const coddy = 'https://coddy.brafurries.com.br';
  const creators = 'https://creators.brafurries.com.br';

  it('measures public pages across all three canonical hosts', () => {
    expect(publicAnalyticsPage(main, '/sobre')?.location).toBe(main + '/sobre');
    expect(publicAnalyticsPage(coddy, '/docs')?.location).toBe(coddy + '/docs');
    expect(publicAnalyticsPage(creators, '/')?.location).toBe(creators + '/');
  });

  it('normalizes event details without leaking their slug', () => {
    expect(publicAnalyticsPage(main, '/eventos/qualquer-slug')).toEqual({
      location: main + '/eventos/detalhe', title: 'Detalhes de evento'
    });
  });

  it('denies private, unknown, token and parameterized routes', () => {
    for (const path of ['/painel', '/convite/transferir-evento/token', '/artist-invite/abc',
      '/social-login', '/contestacao', '/eventos/?token=abc', '/sobre#secret', '/sobre;x=1', '/constructor']) {
      expect(publicAnalyticsPage(main, path)).withContext(path).toBeNull();
    }
    expect(publicAnalyticsPage(coddy, '/servidores/123')).toBeNull();
    expect(publicAnalyticsPage(creators, '/estudio/clientes')).toBeNull();
    expect(publicAnalyticsPage(creators, '/auth/retorno')).toBeNull();
  });

  it('denies non-production or insecure origins', () => {
    for (const origin of ['http://brafurries.com.br', 'http://localhost:4200',
      'https://brafurries.web.app', 'https://evil.brafurries.com.br',
      'https://brafurries.com.br.evil.test', 'https://brafurries.com.br:8443']) {
      expect(publicAnalyticsPage(origin, '/')).withContext(origin).toBeNull();
    }
  });

  it('removes sensitive information from referrers', () => {
    expect(analyticsReferrer('https://user:pass@example.com/account?token=x#secret')).toBe('https://example.com/');
    expect(analyticsReferrer('file:///secret')).toBe('');
    expect(analyticsReferrer('')).toBe('');
  });

  it('requires explicit and unambiguous consent', () => {
    expect(readAnalyticsConsent('other=granted')).toBeNull();
    expect(readAnalyticsConsent('brf_analytics_consent=granted; foo=bar')).toBe('granted');
    expect(readAnalyticsConsent('brf_analytics_consent=granted; brf_analytics_consent=denied')).toBe('denied');
    expect(readAnalyticsConsent('brf_analytics_consent=unknown')).toBeNull();
    expect(analyticsConsentCookie('granted')).toContain('Domain=brafurries.com.br; Path=/; Secure; SameSite=Lax');
  });
});
