import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { QuoteModelsHub } from '../../../components/site/QuoteModelsHub';
import { forceLocale } from '../../../lib/translations';
import { quoteModelsFor } from '../../../lib/site/quoteModels';

forceLocale('it');

// cantia.ch/it/modelli-preventivo: the quote templates in this language.
export default function QuoteModelsHubScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  // Until the Italian texts are written, the section leads to the Italian home.
  if (!quoteModelsFor('it').length) return <Redirect href="/it" />;
  return <QuoteModelsHub locale="it" />;
}
