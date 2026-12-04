import { Platform } from 'react-native';
import { analytics } from '@heycatch/sdk';
import { IS_DEMO } from './demo';
import { isAppHost } from './appHost';
import { isPrivatePath } from './sessionReplay';

// HeyCatch product analytics (https://heycatch.ai), web only: cantia.ch and
// app.cantia.ch are one build and one HeyCatch project.
//  - Nothing is captured or stored before « Accepter » in the cookie banner
//    (optOutCapturingByDefault, then optInCapturing from lib/siteAnalytics).
//  - The pages clients open from an e-mail (devis, factures, documents…)
//    are never sent.
//  - On app.cantia.ch the text of clicked elements is masked: it carries
//    the companies' own clients, amounts and addresses.
// The project key is publishable (hck_pk_…), safe in the bundle.
const PROJECT_KEY = 'hck_pk_s8u7qCniGpd7xNyi7VpYUYMe21Tvq_Fh';

let started = false;

function enabled(): boolean {
  return Platform.OS === 'web' && typeof window !== 'undefined' && !IS_DEMO;
}

export function initHeyCatch(consented: boolean): void {
  if (!enabled() || started) return;
  started = true;
  analytics.init({
    projectKey: PROJECT_KEY,
    install: { framework: 'react', frameworkVersion: '19', agent: 'claude-code' },
    optOutCapturingByDefault: true,
    maskAllText: isAppHost(),
    beforeSend: (event) => (isPrivatePath(window.location.pathname) ? null : event),
  });
  if (consented) analytics.optInCapturing();
}

// Cookie banner answer (lib/siteAnalytics.ts setCookieConsent).
export function setHeyCatchConsent(accepted: boolean): void {
  if (!enabled()) return;
  if (!started) initHeyCatch(accepted);
  else if (accepted) analytics.optInCapturing();
  else analytics.optOutCapturing();
}

// Signed in: the Supabase user id is the stable id.
export function identifyHeyCatch(user: { id: string; email?: string | null; created_at?: string; user_metadata?: Record<string, unknown> }): void {
  if (!enabled()) return;
  const name = (user.user_metadata?.full_name ?? user.user_metadata?.name) as string | undefined;
  analytics.setIdentity(
    user.id,
    { ...(user.email ? { email: user.email } : {}), ...(name ? { name } : {}) },
    user.created_at ? { signup_date: user.created_at } : undefined,
  );
}

export function resetHeyCatch(): void {
  if (!enabled()) return;
  analytics.resetIdentity();
}

export function trackHeyCatch(name: string, properties?: Record<string, string | number | boolean | null>): void {
  if (!enabled()) return;
  analytics.trackEvent(name, properties);
}
