// Sender address for business documents (devis, factures, relances,
// travaux supplémentaires, fiches de salaire, envois à la fiduciaire).
// They go out from a dedicated subdomain so their reputation stays apart
// from account and newsletter e-mails. The address is read from the
// DOCUMENTS_FROM_ADDRESS secret; until that is set (domain verified in
// Resend), the historical noreply@cantia.ch is used.
export const DOCUMENTS_FROM_ADDRESS =
  (Deno.env.get('DOCUMENTS_FROM_ADDRESS') ?? '').trim() || 'noreply@cantia.ch';

export function documentsFrom(displayName: string): string {
  const name = displayName.replace(/[<>"\r\n]/g, '').trim() || 'Cantia';
  return `${name} <${DOCUMENTS_FROM_ADDRESS}>`;
}
