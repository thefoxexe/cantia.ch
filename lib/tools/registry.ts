import COPY from './copy.json';

// The free tools of cantia.ch/outils (lead magnets), in display order.
export const TOOLS: { slug: string; href: string; icon: string; title: string; text: string }[] = [
  { slug: 'calculateur-salaire', href: '/calculateur-salaire', icon: 'users', title: 'Calculateur de salaire', text: 'Du brut au net et au coût employeur : AVS, LPP selon l’âge, LAA, allocations, impôt à la source.' },
  { slug: 'calcul-taux-horaire', href: '/outils/calcul-taux-horaire', icon: 'clock', title: 'Taux horaire de l’artisan', text: 'Le prix de revient d’une heure et le taux à facturer pour couvrir salaires, charges, frais et marge.' },
  { slug: 'generateur-devis', href: '/outils/generateur-devis', icon: 'file-text', title: 'Générateur de devis', text: 'Un devis PDF propre avec TVA suisse et total arrondi aux 5 centimes, sans inscription.' },
  { slug: 'qr-facture', href: '/outils/qr-facture', icon: 'maximize', title: 'Générateur de QR code de paiement', text: 'Le QR code de paiement suisse en image (PNG ou SVG) à partir de votre IBAN, sans facture ni inscription.' },
  { slug: 'cotisations-avs-independant', href: '/outils/cotisations-avs-independant', icon: 'shield', title: 'Cotisations AVS indépendant', text: 'Les cotisations AVS/AI/APG 2026 d’un indépendant selon le barème officiel, avec l’acompte par trimestre.' },
  { slug: 'calcul-tva', href: '/outils/calcul-tva', icon: 'percent', title: 'Calcul de TVA', text: 'HT ↔ TTC aux taux suisses 8,1 %, 2,6 % et 3,8 %, arrondi aux 5 centimes.' },
  { slug: 'calcul-marge', href: '/outils/calcul-marge', icon: 'trending-up', title: 'Marge et coefficient', text: 'Prix de vente à partir du coût, différence entre marge et majoration, coefficient multiplicateur.' },
  { slug: 'interets-de-retard', href: '/outils/interets-de-retard', icon: 'alert-circle', title: 'Intérêts de retard', text: 'Les intérêts moratoires d’une facture impayée selon le Code des obligations (5 %).' },
  { slug: 'indemnite-vacances', href: '/outils/indemnite-vacances', icon: 'sun', title: 'Indemnité de vacances', text: 'Le supplément vacances d’un salaire horaire : 8,33 %, 10,64 % ou 13,04 % selon les semaines.' },
];

// The same list in a language: localized names, addresses under /de or /it.
export function toolsFor(locale: 'fr' | 'de' | 'it'): typeof TOOLS {
  const names = COPY.registry[locale] as unknown as Record<string, [string, string]>;
  const prefix = locale === 'fr' ? '' : `/${locale}`;
  return TOOLS.map((t) => ({ ...t, href: `${prefix}${t.href}`, title: names[t.slug]?.[0] ?? t.title, text: names[t.slug]?.[1] ?? t.text }));
}
