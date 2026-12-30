import { DOCUMENT } from '@angular/common';
import { afterNextRender, Component, DestroyRef, inject, NgZone, signal } from '@angular/core';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationSkipped, NavigationStart, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ANALYTICS_ID, AnalyticsConsent, analyticsConsentCookie, analyticsReferrer,
  publicAnalyticsPage, PublicAnalyticsPage, readAnalyticsConsent
} from './public-analytics-policy';

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  [key: string]: unknown;
};

/** Shared by the three root shells. No Google script on SSR or before opt-in. */
@Component({
  selector: 'brf-public-analytics',
  standalone: true,
  template: `
    @if (page()) {
      @if (consent() === null || editing()) {
        <section aria-label="Preferências de estatísticas" role="region" class="analytics-panel">
          <p class="analytics-title">Estatísticas de visita</p>
          <p>Podemos usar cookies do Google Analytics para entender como as páginas públicas são encontradas e melhorá-las. É opcional, sem publicidade.
            <a href="https://brafurries.com.br/privacidade">Política de privacidade</a>.</p>
          <div class="analytics-actions">
            <button type="button" (click)="choose('denied')">Não permitir</button>
            <button type="button" (click)="choose('granted')">Permitir estatísticas</button>
          </div>
        </section>
      } @else {
        <button type="button" class="analytics-preferences" (click)="editing.set(true)">Preferências de cookies</button>
      }
    }
  `,
  styles: [`
    .analytics-panel, .analytics-preferences { position: fixed; bottom: 1rem; left: 1rem; z-index: 1000; font: 400 14px/1.45 Archivo, sans-serif; color: #282534; background: #fff; border: 1px solid #ddd; border-radius: 14px; box-shadow: 0 4px 24px #0002; }
    .analytics-panel { width: min(420px, calc(100vw - 2rem)); padding: 1rem; }
    .analytics-title { font-weight: 700; font-size: 16px; margin: 0 0 .4rem; }
    .analytics-panel a { color: #6645c2; text-decoration: underline; }
    .analytics-actions { display: flex; flex-wrap: wrap; gap: .5rem; margin-top: .8rem; }
    .analytics-actions button, .analytics-preferences { cursor: pointer; padding: .5rem .75rem; }
    .analytics-actions button { flex: 1; border: 1px solid #6645c2; color: #4d2f9c; border-radius: 8px; font-weight: 600; background: #fff; }
    .analytics-actions button:hover { background: #f2edff; }
    .analytics-preferences { font-size: 12px; }
    button:focus-visible, a:focus-visible { outline: 2px solid #6645c2; outline-offset: 3px; }
  `]
})
export class PublicAnalyticsComponent {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly zone = inject(NgZone);
  readonly page = signal<PublicAnalyticsPage | null>(null);
  readonly consent = signal<AnalyticsConsent>(null);
  readonly editing = signal(false);
  private browser: AnalyticsWindow | null = null;
  private script: HTMLScriptElement | null = null;
  private configured = false;
  private tagReady = false;
  private tagFailed = false;
  private navigating = false;
  private lastLocation = '';
  private lastRoute = '';
  private previousLocation = '';

  constructor() {
    afterNextRender(() => {
      this.browser = this.document.defaultView as AnalyticsWindow | null;
      if (!this.browser) return;
      this.disable();
      this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(event => {
        if (event instanceof NavigationStart) {
          this.navigating = true;
          this.disable();
          this.page.set(null);
        } else if (event instanceof NavigationEnd || event instanceof NavigationCancel ||
                   event instanceof NavigationError || event instanceof NavigationSkipped) {
          this.navigating = false;
          this.refresh();
        }
      });
      const refresh = () => this.refresh();
      this.browser.addEventListener('focus', refresh);
      this.document.addEventListener('visibilitychange', refresh);
      // Cross-subdomain preferences are shared by cookie; periodically recheck
      // in open tabs, even without a navigation or a focus change.
      const interval = this.zone.runOutsideAngular(() => window.setInterval(() => {
        if (readAnalyticsConsent(this.document.cookie) !== this.consent()) this.zone.run(refresh);
      }, 5000));
      this.destroyRef.onDestroy(() => {
        this.browser?.removeEventListener('focus', refresh);
        this.document.removeEventListener('visibilitychange', refresh);
        this.browser?.clearInterval(interval);
        if (this.script) { this.script.onload = null; this.script.onerror = null; }
        this.disable();
        this.script?.remove();
      });
      if (this.router.navigated) this.refresh();
    });
  }

  choose(value: Exclude<AnalyticsConsent, null>): void {
    if (!this.browser || !this.page()) return;
    this.document.cookie = analyticsConsentCookie(value);
    this.editing.set(false);
    this.refresh();
  }

  private refresh(): void {
    const browser = this.browser;
    if (!browser || this.navigating || !this.router.navigated) return;
    const consent = readAnalyticsConsent(this.document.cookie);
    this.consent.set(consent);
    const actualRoute = browser.location.pathname + browser.location.search + browser.location.hash;
    const actualPage = publicAnalyticsPage(browser.location.origin, actualRoute);
    const routerPage = publicAnalyticsPage(browser.location.origin, this.router.url);
    const page = actualPage && routerPage && actualPage.location === routerPage.location ? actualPage : null;
    this.page.set(page);
    if (consent !== 'granted') {
      this.disable();
      if (this.configured || (consent === 'denied' && page)) this.clearAnalyticsCookies();
      this.lastLocation = '';
      this.lastRoute = '';
      this.previousLocation = '';
      return;
    }
    if (!page) {
      this.disable();
      this.lastLocation = '';
      this.lastRoute = '';
      this.previousLocation = '';
      this.editing.set(false);
      return;
    }

    if (!this.script) {
      if (!this.tagFailed) this.loadTag();
      return;
    }
    if (!this.tagReady) return;
    if (!this.configured) this.configureTag();
    browser['ga-disable-' + ANALYTICS_ID] = false;
    if (page.location === this.lastLocation && actualRoute === this.lastRoute) return;
    const pageFields = {
      page_location: page.location,
      page_title: page.title,
      page_referrer: this.previousLocation || analyticsReferrer(this.document.referrer)
    };
    browser.gtag?.('set', pageFields);
    browser.gtag?.('event', 'page_view', { ...pageFields, send_to: ANALYTICS_ID });
    this.lastLocation = page.location;
    this.lastRoute = actualRoute;
    this.previousLocation = page.location;
  }

  private loadTag(): void {
    const browser = this.browser;
    if (!browser) return;
    const script = this.document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + ANALYTICS_ID;
    script.referrerPolicy = 'strict-origin';
    const layer = browser.dataLayer ?? (browser.dataLayer = []);
    browser.gtag = function (..._args: unknown[]) { layer.push(arguments); };
    // Queue only initialization; no page URL is queued while the script loads.
    browser.gtag('js', new Date());
    browser.gtag('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied'
    });
    script.onload = () => {
      // Consent and path may have changed while the request was in flight.
      this.tagReady = true;
      this.refresh();
    };
    script.onerror = () => { script.remove(); this.script = null; this.tagFailed = true; };
    this.script = script;
    this.document.head.appendChild(script);
  }

  private configureTag(): void {
    const browser = this.browser;
    const page = this.page();
    if (!browser || !page) return;
    browser['ga-disable-' + ANALYTICS_ID] = false;
    browser.gtag?.('consent', 'update', { analytics_storage: 'granted' });
    browser.gtag?.('config', ANALYTICS_ID, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: 'brafurries.com.br',
      cookie_expires: 15552000,
      cookie_update: false,
      page_location: page.location,
      page_title: page.title,
      page_referrer: analyticsReferrer(this.document.referrer)
    });
    this.configured = true;
  }

  private disable(): void {
    if (this.browser) this.browser['ga-disable-' + ANALYTICS_ID] = true;
  }

  private clearAnalyticsCookies(): void {
    for (const name of ['_ga', '_ga_' + ANALYTICS_ID.slice(2)]) {
      this.document.cookie = name + '=; Path=/; Max-Age=0; Secure; SameSite=Lax';
      this.document.cookie = name + '=; Domain=brafurries.com.br; Path=/; Max-Age=0; Secure; SameSite=Lax';
    }
  }
}
