import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { QuoteModelsHub } from '../../../components/site/QuoteModelsHub';
import { forceLocale } from '../../../lib/translations';

forceLocale('de');

// cantia.ch/de/offertvorlagen: the quote templates in this language.
export default function QuoteModelsHubScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  return <QuoteModelsHub locale="de" />;
}
