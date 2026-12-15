import { invokeFunction } from './functions';
import { stepUpText, withStepUp } from '../../components/security/StepUp';

export async function deleteMyAccount(): Promise<{ error: string | null }> {
  const { error } = await withStepUp(() => invokeFunction('delete-account', { action: 'account' }));
  return { error: stepUpText(error) };
}

// Efface le contenu de l'entreprise (clients, chantiers, documents,
// salaires, comptabilité…) en gardant l'entreprise, ses membres et son
// abonnement ; l'onboarding des modules s'affiche ensuite à nouveau.
export async function resetOrganizationData(organizationId: string): Promise<{ error: string | null }> {
  const { error } = await withStepUp(() => invokeFunction('delete-account', { action: 'reset', organizationId }));
  return { error: stepUpText(error) };
}

export async function deleteOrganization(organizationId: string): Promise<{ error: string | null }> {
  const { error } = await withStepUp(() => invokeFunction('delete-account', { action: 'organization', organizationId }));
  return { error: stepUpText(error) };
}
