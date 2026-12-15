import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { WorkPrices } from '../components/site/WorkPrices';

// cantia.ch/prix-travaux: prices of the works, trade by trade.
export default function WorkPricesScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  return <WorkPrices />;
}
