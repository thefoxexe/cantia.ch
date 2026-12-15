// Structured client address helpers. Clients store street / postal_code /
// locality separately, plus `address`, the composed one-line text that
// devis and factures copy as their snapshot ("Rue du Lac 12, 1000 Lausanne").
export interface AddressParts {
  street: string;
  postalCode: string;
  locality: string;
}

export const EMPTY_ADDRESS: AddressParts = { street: '', postalCode: '', locality: '' };

const SPLIT = /^(.*?)\s*[,\n]\s*(?:CH-)?(\d{4})\s+(.+)$/s;
// Same without the comma: "Rue du Lac 12 1000 Lausanne".
const SPLIT_NO_COMMA = /^(.*\S)\s+(?:CH-)?(\d{4})\s+([^\d,\n]+)$/;

// "Rue du Lac 12, 1000 Lausanne" → parts. Returns null when the text does
// not follow the usual Swiss pattern, so the caller can keep it as is.
export function parseAddress(address: string | null | undefined): AddressParts | null {
  const text = address?.trim();
  if (!text) return null;
  const m = text.match(SPLIT) ?? text.match(SPLIT_NO_COMMA);
  if (!m) return null;
  return { street: m[1].trim(), postalCode: m[2], locality: m[3].replace(/\s+/g, ' ').trim() };
}

export function composeAddress(parts: AddressParts): string | null {
  const street = parts.street.trim();
  const city = [parts.postalCode.trim(), parts.locality.trim()].filter(Boolean).join(' ');
  return [street, city].filter(Boolean).join(', ') || null;
}

// Parts for a stored client: the structured columns when filled, else a
// best-effort split of the legacy free text (street keeps the whole text
// when it cannot be split, so nothing is lost on the next save).
export function clientAddressParts(client: {
  street?: string | null;
  postal_code?: string | null;
  locality?: string | null;
  address?: string | null;
}): AddressParts {
  if (client.street || client.postal_code || client.locality) {
    return { street: client.street ?? '', postalCode: client.postal_code ?? '', locality: client.locality ?? '' };
  }
  return parseAddress(client.address) ?? { ...EMPTY_ADDRESS, street: client.address ?? '' };
}

// The columns to write for a client from the form's parts.
export function addressColumns(parts: AddressParts): {
  street: string | null;
  postal_code: string | null;
  locality: string | null;
  address: string | null;
} {
  return {
    street: parts.street.trim() || null,
    postal_code: parts.postalCode.trim() || null,
    locality: parts.locality.trim() || null,
    address: composeAddress(parts),
  };
}
