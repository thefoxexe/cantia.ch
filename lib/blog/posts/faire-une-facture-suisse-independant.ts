import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'faire-une-facture-suisse-independant',
  question: 'Comment faire une facture en Suisse quand on se met à son compte ?',
  title: 'Faire une facture en Suisse quand on se lance : le guide pratique',
  description:
    'Mentions obligatoires, numérotation, TVA ou non, QR-facture, délai de paiement et relances : comment faire une facture correcte en Suisse dès votre premier client.',
  excerpt:
    'Votre première facture fixe vos habitudes pour des années. Voici ce qu’elle doit contenir, ce qu’il ne faut surtout pas y mettre, et comment être payé à temps.',
  category: 'Devis & facturation',
  keywords: ['faire une facture suisse', 'première facture indépendant', 'modèle facture suisse', 'mentions obligatoires facture', 'qr-facture', 'facture sans tva'],
  publishedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Que vous soyez consultant, artisan, photographe ou entreprise de nettoyage, la facture est le document qui transforme votre travail en argent. En Suisse, aucune loi ne prescrit un modèle unique, mais certaines informations sont indispensables, surtout dès que vous êtes assujetti à la TVA, et la QR-facture est devenue le standard de paiement.',
    },
    { type: 'h2', text: 'Ce que toute facture doit contenir' },
    {
      type: 'list',
      items: [
        'Votre nom ou raison de commerce et votre adresse',
        'Le nom et l’adresse de votre client',
        'Un numéro de facture unique, qui se suit sans trou',
        'La date de la facture et la date ou la période de la prestation',
        'La description précise de ce qui est facturé : prestations, quantités, prix unitaires',
        'Le montant total et la monnaie',
        'Les conditions de paiement : délai et coordonnées bancaires, idéalement sous forme de QR-facture',
      ],
    },
    {
      type: 'callout',
      title: 'Si vous êtes assujetti à la TVA',
      text: 'Ajoutez votre numéro IDE suivi de la mention TVA (CHE-123.456.789 TVA), le taux appliqué et le montant de la TVA. Si vous n’êtes pas assujetti, n’affichez aucune TVA : un montant de TVA indiqué sur une facture est dû à l’AFC, même sans inscription.',
    },
    { type: 'h2', text: 'La numérotation : simple, mais sans exception' },
    {
      type: 'p',
      text: 'Choisissez un format dès le départ, par exemple 2026-001, 2026-002, et ne le cassez plus. Une facture annulée ne disparaît pas : on la corrige par une note de crédit. Une numérotation continue montre à votre fiduciaire et à l’AFC qu’aucune facture ne manque.',
    },
    { type: 'h2', text: 'La QR-facture, pour être payé plus vite' },
    {
      type: 'p',
      text: 'Depuis le 1er octobre 2022, la QR-facture remplace les anciens bulletins de versement. Votre client scanne le code avec son application bancaire : montant, compte et référence sont remplis sans erreur. Pour vous, la référence permet de savoir immédiatement quelle facture a été payée. Il vous faut simplement un IBAN, idéalement un QR-IBAN fourni par votre banque.',
    },
    { type: 'h2', text: 'Délai de paiement et retards' },
    {
      type: 'p',
      text: 'Le délai de 30 jours est un usage, pas une obligation : sans accord, une facture est en principe exigible immédiatement. Indiquez donc toujours un délai clair. Si le client ne paie pas, une relance courtoise suffit souvent ; ensuite viennent le rappel, la mise en demeure, puis la poursuite. Après mise en demeure, un intérêt moratoire de 5 % par an peut être réclamé.',
    },
    { type: 'h2', text: 'Les erreurs qui coûtent cher au démarrage' },
    {
      type: 'list',
      items: [
        'Facturer tard : chaque semaine d’attente repousse d’autant votre encaissement',
        'Des descriptions vagues (« travaux divers ») qui ouvrent la porte aux contestations',
        'Afficher une TVA alors qu’on n’est pas assujetti',
        'Faire ses factures dans un traitement de texte, sans numérotation fiable ni suivi des paiements',
        'Ne pas garder de copie : les factures se conservent dix ans',
      ],
    },
    {
      type: 'linklist',
      title: 'Pour aller plus loin',
      items: [
        { label: 'Mentions obligatoires d’une facture suisse avec TVA', slug: 'mentions-obligatoires-facture-suisse-tva' },
        { label: 'QR-facture : ce qu’il faut savoir', slug: 'qr-facture-obligatoire-2026' },
        { label: 'Relancer une facture impayée sans perdre le client', slug: 'relancer-client-facture-impayee-sans-perdre-client' },
        { label: 'TVA : quand une nouvelle entreprise doit-elle s’inscrire ?', slug: 'tva-nouvelle-entreprise-assujettissement' },
      ],
    },
    {
      type: 'cta',
      title: 'Votre première facture en deux minutes',
      text: 'Cantia crée des factures conformes avec QR-facture, numérotation automatique et TVA juste, envoie les relances et vous montre ce qui reste à encaisser. 14 jours d’essai gratuit, sans engagement.',
      buttonLabel: 'Essayer Cantia gratuitement',
    },
  ],
  faq: [
    {
      question: 'Faut-il un numéro de TVA pour faire une facture en Suisse ?',
      answer:
        'Non. Une entreprise non assujettie facture sans TVA et sans numéro TVA. Le numéro IDE avec la mention TVA n’est obligatoire que pour les entreprises assujetties.',
    },
    {
      question: 'La QR-facture est-elle obligatoire ?',
      answer:
        'Elle est le seul bulletin de paiement suisse depuis le 1er octobre 2022. Vous pouvez être payé par simple virement, mais la QR-facture évite les erreurs et accélère les paiements.',
    },
    {
      question: 'Combien de temps faut-il garder ses factures ?',
      answer: 'Dix ans, comme les autres pièces comptables. Une conservation électronique est admise.',
    },
  ],
  relatedSlugs: ['mentions-obligatoires-facture-suisse-tva', 'qr-facture-obligatoire-2026', 'tva-nouvelle-entreprise-assujettissement'],
};
