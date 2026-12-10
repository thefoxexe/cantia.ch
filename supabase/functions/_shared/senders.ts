// Sender address for business documents (devis, factures, relances,
// travaux supplémentaires, fiches de salaire, envois à la fiduciaire).
// They go out from a dedicated subdomain so their reputation stays apart
// from account and newsletter e-mails (documents.cantia.ch, verified in
// Resend, no open tracking). DOCUMENTS_FROM_ADDRESS can override it.
export const DOCUMENTS_FROM_ADDRESS =
  (Deno.env.get('DOCUMENTS_FROM_ADDRESS') ?? '').trim() || 'documents@documents.cantia.ch';

export function documentsFrom(displayName: string): string {
  const name = displayName.replace(/[<>"\r\n]/g, '').trim() || 'Cantia';
  return `${name} <${DOCUMENTS_FROM_ADDRESS}>`;
}
