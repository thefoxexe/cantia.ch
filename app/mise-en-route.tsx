import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { MiseEnRoutePage } from '../components/site/InnerPages';

// cantia.ch/mise-en-route (and /de, /it): see components/site/InnerPages.tsx.
export default function MiseEnRouteScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  return <MiseEnRoutePage />;
}
