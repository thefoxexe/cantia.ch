import { Platform } from 'react-native';
import { Redirect } from 'expo-router';
import { StartPage } from '../components/site/InnerPages';

// cantia.ch/creer-entreprise (/de/firma-gruenden, /it/aprire-azienda): see
// components/site/InnerPages.tsx and lib/site/startup.ts.
export default function CreerEntrepriseScreen() {
  if (Platform.OS !== 'web') return <Redirect href="/(auth)/login" />;
  return <StartPage />;
}
