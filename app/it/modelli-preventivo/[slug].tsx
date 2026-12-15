import { Platform } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { QuoteModelPage } from '../../../components/site/QuoteModelPage';
import { QUOTE_BASE, quoteLocalSlug, quoteModelByLocalSlug, quoteModelsFor } from '../../../lib/site/quoteModels';
import { forceLocale } from '../../../lib/translations';

forceLocale('it');

// cantia.ch/it/modelli-preventivo/<slug>: see components/site/QuoteModelPage.tsx.
export function generateStaticParams() {
  return quoteModelsFor('it').map((m) => ({ slug: quoteLocalSlug(m.slug, 'it') }));
}

export default function QuoteModelScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const model = quoteModelByLocalSlug(typeof slug === 'string' ? slug : '', 'it');
  if (Platform.OS !== 'web' || !model) return <Redirect href={Platform.OS === 'web' ? QUOTE_BASE.it : '/(auth)/login'} />;
  return <QuoteModelPage model={model} locale="it" />;
}
