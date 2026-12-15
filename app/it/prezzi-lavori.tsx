import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { WorkPrices } from '../../components/site/WorkPrices';
import { forceLocale } from '../../lib/translations';

forceLocale('it');

// cantia.ch/it/prezzi-lavori: prices of the works, trade by trade, in this language.
export default function WorkPricesScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  return <WorkPrices locale="it" />;
}
