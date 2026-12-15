import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { createTrame } from './api/trames';
import { quoteModel } from './site/quoteModels';
import { getAppLocale } from './translations';

// « Utiliser ce modèle dans Cantia » on cantia.ch/modeles-devis/<slug>: the
// signup (or login) link carries ?template=<slug>. The slug waits in this
// browser until the company exists and its onboarding is done, then the
// model becomes a trame of the company and a new quote opens with it.
const KEY = 'cantia.quoteTemplate';

export function saveQuoteTemplateIntent(template: unknown) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  if (typeof template !== 'string' || !quoteModel(template)) return;
  try {
    window.localStorage.setItem(KEY, template);
  } catch {
    /* private mode: the account simply starts without the model */
  }
}

function takeQuoteTemplateIntent(): string | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  try {
    const v = window.localStorage.getItem(KEY);
    window.localStorage.removeItem(KEY);
    return v;
  } catch {
    return null;
  }
}

export function useApplyQuoteTemplateIntent(organizationId: string | undefined, ready: boolean, canManageDevis: boolean) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !organizationId || !ready || !canManageDevis) return;
    done.current = true;
    const slug = takeQuoteTemplateIntent();
    // The model in the account's language when it exists, else the French one.
    const model = slug ? quoteModel(slug, getAppLocale()) ?? quoteModel(slug) : undefined;
    if (!model) return;
    const items = model.chapters.flatMap((c) =>
      c.lines.map((l) => ({
        description: l.detail ? `${l.label} (${l.detail})` : l.label,
        unit: l.unit,
        unitPrice: l.price,
      })),
    );
    createTrame(organizationId, `${{ fr: 'Modèle Cantia', de: 'Cantia-Vorlage', it: 'Modello Cantia' }[getAppLocale()] ?? 'Modèle Cantia'} · ${model.trade}`, items).then(({ id }) => {
      if (id) router.push(`/(app)/devis/new?trameId=${id}` as any);
    });
  }, [organizationId, ready, canManageDevis]);
}

// Read once at app start (root layout): the ?template= of the first address,
// whichever screen it lands on (signup, login, or straight into the app when
// already signed in).
export function captureQuoteTemplateFromUrl() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    saveQuoteTemplateIntent(new URLSearchParams(window.location.search).get('template'));
  } catch {
    /* no URL API: nothing to capture */
  }
}
