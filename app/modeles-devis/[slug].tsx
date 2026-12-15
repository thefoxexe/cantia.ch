import { Platform } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { QuoteModelPage } from '../../components/site/QuoteModelPage';
import { QUOTE_MODELS, quoteModel } from '../../lib/site/quoteModels';

// cantia.ch/modeles-devis/<métier>: see components/site/QuoteModelPage.tsx.
export function generateStaticParams() {
  return QUOTE_MODELS.map((m) => ({ slug: m.slug }));
}

export default function QuoteModelScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const model = quoteModel(typeof slug === 'string' ? slug : '');
  if (Platform.OS !== 'web' || !model) return <Redirect href={Platform.OS === 'web' ? '/modeles-devis' : '/(auth)/login'} />;
  return <QuoteModelPage model={model} />;
}
