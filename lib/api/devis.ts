import { invokeFunction } from './functions';

// includeLink: « Inclure le lien de consultation en ligne » (on by default
// for a devis: the client reads, accepts and signs it online).
export async function sendDevisEmail(devisId: string, customMessage?: string, includeLink = true): Promise<{ sent: boolean; error: string | null }> {
  const { data, error } = await invokeFunction<{ sent: boolean }>('send-devis-email', {
    devis_id: devisId,
    custom_message: customMessage?.trim() || undefined,
    include_link: includeLink,
  });
  return { sent: !!data?.sent, error };
}
