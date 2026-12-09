import { Redirect, Stack, useSegments } from 'expo-router';
import { useAuth } from '../../../lib/auth-context';

// A plain member only has their own account here (profil, application,
// notifications, deleting their account) and the pages their role was
// granted. The company's settings belong to the owner and admins: a member
// who opens one by its address is sent back to the list (compte/index.tsx
// shows them the same set).
const OWN = new Set(['compte', 'index', 'profil', 'securite', 'application', 'notifications', 'danger']);

export default function CompteLayout() {
  const { role, canManagePayroll, canViewFinances } = useAuth();
  const segments = useSegments() as string[];
  const page = segments[segments.length - 1] ?? 'compte';
  if (role === 'member') {
    const granted = OWN.has(page) || (page === 'rh' && canManagePayroll) || ((page === 'fiduciaire' || page === 'automatisations') && canViewFinances);
    if (!granted) return <Redirect href="/(app)/compte" />;
  }
  return <Stack screenOptions={{ headerShown: false }} />;
}
