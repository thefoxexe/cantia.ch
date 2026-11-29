import { Platform } from 'react-native';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fr } from './fr';
import { de } from './de';
import { it } from './it';
import { workTermPostProcessor } from '../vocabulary';

export type AppLocale = 'fr' | 'de' | 'it';
export const AVAILABLE_LOCALES: AppLocale[] = ['fr', 'de', 'it'];
export const DEFAULT_LOCALE: AppLocale = 'fr';

const LOCALE_CACHE_KEY = 'cantia:locale';

i18next.use(initReactI18next).use(workTermPostProcessor).init({
  resources: {
    fr: { translation: fr },
    de: { translation: de },
    it: { translation: it },
  },
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  interpolation: { escapeValue: false },
  // Missing keys render as the key itself (i18next's own default) rather
  // than blank — makes an unconverted string impossible to miss during
  // development instead of silently showing nothing.
  returnEmptyString: false,
  // "chantier" -> the company's own word (projet, mandat, dossier), see
  // lib/vocabulary.ts. A no-op for the default.
  postProcess: ['workTerm'],
});

// Read once at boot, before the Supabase session/org round-trip resolves,
// so the app renders in the right language immediately on a repeat visit
// instead of flashing French first. lib/auth-context.tsx reconciles this
// against organization_members.locale (the source of truth) once the org
// loads, and updates both if they disagree.
export async function restoreCachedLocale(): Promise<void> {
  // The demo (demo.cantia.ch) takes its language from the address only
  // (lib/demo/fetch.ts), never from a language cached by an earlier visit.
  if (process.env.EXPO_PUBLIC_DEMO === '1') {
    // Required here, not imported at the top: lib/demo/fetch.ts imports this file.
    const { demoLocale } = require('../demo/fetch') as typeof import('../demo/fetch');
    await i18next.changeLanguage(demoLocale());
    return;
  }
  try {
    const cached = await AsyncStorage.getItem(LOCALE_CACHE_KEY);
    if (cached && AVAILABLE_LOCALES.includes(cached as AppLocale)) {
      await i18next.changeLanguage(cached);
    }
  } catch {
    // AsyncStorage unavailable (e.g. private browsing) — default language
    // stands, nothing to recover from here.
  }
}

export async function setAppLocale(locale: AppLocale): Promise<void> {
  await i18next.changeLanguage(locale);
  try {
    await AsyncStorage.setItem(LOCALE_CACHE_KEY, locale);
  } catch {
    // Best-effort cache — the DB value (organization_members.locale) is
    // still the source of truth for the next real login.
  }
}

export function getAppLocale(): AppLocale {
  const current = i18next.language;
  return AVAILABLE_LOCALES.includes(current as AppLocale) ? (current as AppLocale) : DEFAULT_LOCALE;
}

// For the public client-portal pages (devis-client, travaux-supplémentaires-
// client) — there's no signed-in member whose organization_members.locale
// applies, and no account to persist a preference to, so the only signal
// available is the visitor's own browser language. Session-only (no
// AsyncStorage write): switches the in-memory i18next language without
// touching the cached app locale, so a device also used to sign in as an
// org member never has its own preference overwritten by someone else's
// public devis/facture link. Called once at module load in those screens,
// before first render, to avoid a language flash.
export function detectAndApplyBrowserLocale(): void {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return;
  const lang = navigator.language?.slice(0, 2).toLowerCase();
  if (lang === 'de' && i18next.language !== 'de') {
    i18next.changeLanguage('de');
  }
}

// For the crawlable /de/* marketing routes — the URL itself is the source of
// truth for locale there (a German search result should always render in
// German, regardless of a stale cached preference or the visitor's browser
// language), so this is deterministic and session-only like
// detectAndApplyBrowserLocale, just without the browser-language sniffing.
// Called once at module scope in each /de/* route, before first render.
export function forceLocale(locale: AppLocale): void {
  if (i18next.language !== locale) {
    i18next.changeLanguage(locale);
  }
}

// Carries the language a visitor was browsing the marketing site in across
// the cantia.ch -> app.cantia.ch handoff — a real cross-origin navigation
// (see lib/appHost.ts's authHref), so nothing in-memory survives it, only
// the URL does. authHref appends ?locale=de when the marketing page it's
// linked from is German; called once at boot on the app host, before the
// auth screens render, so someone who clicked "S'inscrire"/"Anmelden" from
// a German page lands on a German signup screen, and setAppLocale's
// AsyncStorage write means the choice then survives every redirect through
// onboarding into the app itself — not just this one page load. Takes
// priority over restoreCachedLocale's guess since an explicit link click is
// a stronger signal than a stale cached preference from a previous visit.
export async function applyLocaleFromUrlParam(): Promise<void> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const param = new URLSearchParams(window.location.search).get('locale');
  if (param && AVAILABLE_LOCALES.includes(param as AppLocale) && param !== getAppLocale()) {
    await setAppLocale(param as AppLocale);
  }
}

// Client-portal pages default to the org's own document locale (organizations
// .locale, returned by get_public_devis/get_public_facture/
// list_client_documents once the visitor's email+code gate is passed) rather
// than the visitor's browser language — a German business's client is more
// likely to read German than the reverse. But the visitor must still be able
// to switch away from that default (ClientPortalHeader's language pills), and
// once they do, later data refreshes on the same page must not silently flip
// it back — this in-memory flag (reset on reload, like detectAndApplyBrowser
// Locale, and deliberately never written to AsyncStorage) tracks that.
let clientPortalManualOverride = false;

export function applyClientPortalLocale(orgLocale: string | null | undefined): void {
  if (Platform.OS !== 'web' || clientPortalManualOverride) return;
  if (orgLocale && AVAILABLE_LOCALES.includes(orgLocale as AppLocale) && orgLocale !== i18next.language) {
    i18next.changeLanguage(orgLocale);
  }
}

export function setClientPortalLocale(locale: AppLocale): void {
  clientPortalManualOverride = true;
  i18next.changeLanguage(locale);
}

// Replaces the many scattered `.toLocaleDateString('fr-CH')` calls across
// the app — 'fr-CH'/'de-CH' both format sensibly, the point is picking the
// one matching the app's current language rather than always French.
export function formatDate(date: string | Date, options?: Intl.DateTimeFormatOptions): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.toLocaleDateString(`${getAppLocale()}-CH`, options);
}

export { i18next };
export { useTranslation } from 'react-i18next';
