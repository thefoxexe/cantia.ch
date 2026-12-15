import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { QuoteModelsHub } from '../../components/site/QuoteModelsHub';

// cantia.ch/modeles-devis: every quote template, by trade.
export default function QuoteModelsHubScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  return <QuoteModelsHub />;
}
