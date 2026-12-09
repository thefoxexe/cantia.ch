import { BlogPost } from '../types';

// Tous métiers (December 2026): the building version stays at
// raison-individuelle-sarl-sa-quel-statut-batiment.
export const post: BlogPost = {
  slug: 'raison-individuelle-ou-sarl-suisse',
  question: 'Raison individuelle ou Sàrl : quel statut choisir pour créer son entreprise en Suisse ?',
  title: 'Raison individuelle ou Sàrl : quel statut choisir en Suisse',
  description:
    'Responsabilité, capital, impôts, AVS, comptabilité et coûts : la comparaison concrète entre raison individuelle et Sàrl pour lancer son entreprise en Suisse.',
  excerpt:
    'La raison individuelle se crée en une journée, la Sàrl protège votre patrimoine privé. Le bon choix dépend surtout de votre risque et de votre bénéfice, pas de l’image.',
  category: 'Juridique & normes',
  keywords: ['raison individuelle ou sàrl', 'statut juridique suisse', 'créer une sàrl', 'entreprise individuelle suisse', 'se mettre à son compte', 'forme juridique entreprise'],
  publishedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'C’est la première vraie décision quand on se met à son compte en Suisse, quel que soit le métier : consultant, graphiste, entreprise de nettoyage, artisan ou commerce. Les deux formes les plus choisies au démarrage sont la raison individuelle (entreprise individuelle) et la Sàrl. La SA existe aussi, mais elle demande un capital plus élevé et convient rarement à une entreprise qui démarre seule.',
    },
    { type: 'h2', text: 'La différence qui compte vraiment : la responsabilité' },
    {
      type: 'p',
      text: 'En raison individuelle, vous et l’entreprise ne faites qu’un. Si un client ne paie pas, si un litige tourne mal ou si l’activité accumule des dettes, vos biens privés répondent : épargne, voiture, part d’un logement. En Sàrl, l’entreprise est une personne morale distincte : en principe, seul le patrimoine de la société répond de ses dettes. C’est la raison principale de passer en Sàrl, bien avant l’image ou la fiscalité.',
    },
    {
      type: 'callout',
      title: 'La bonne question à se poser',
      text: 'Que se passe-t-il dans le pire scénario réaliste de votre métier ? Un conseil mal donné, un dégât chez un client, un gros fournisseur impayé. Si ce scénario peut coûter plus que ce que vous êtes prêt à perdre personnellement, la Sàrl, ou au minimum une bonne assurance responsabilité civile professionnelle, devient prioritaire.',
    },
    { type: 'h2', text: 'Comparaison point par point' },
    {
      type: 'table',
      headers: ['', 'Raison individuelle', 'Sàrl'],
      rows: [
        ['Capital minimum', 'Aucun', 'CHF 20’000, entièrement libéré'],
        ['Création', 'Simple, sans notaire', 'Acte authentique chez un notaire, statuts, inscription'],
        ['Registre du commerce', 'Obligatoire dès CHF 100’000 de chiffre d’affaires annuel, facultative avant', 'Toujours obligatoire'],
        ['Responsabilité', 'Illimitée, sur vos biens privés', 'Limitée au patrimoine de la société'],
        ['Impôts', 'Le bénéfice s’ajoute à votre revenu privé', 'Impôt sur le bénéfice de la société, plus impôt sur votre salaire et vos dividendes'],
        ['AVS', 'Cotisations d’indépendant sur le revenu net', 'Vous êtes salarié de votre Sàrl : cotisations sur le salaire, part employeur comprise'],
        ['Comptabilité', 'Simplifiée sous CHF 500’000 de chiffre d’affaires (recettes, dépenses, patrimoine)', 'Comptabilité complète avec bilan et compte de résultat'],
        ['Coût de fonctionnement', 'Faible', 'Plus élevé : comptabilité, bouclement, parfois fiduciaire'],
      ],
    },
    { type: 'h2', text: 'Quand la raison individuelle suffit' },
    {
      type: 'list',
      items: [
        'Vous démarrez seul, avec peu d’investissement et peu de risques financiers',
        'Votre bénéfice des premières années reste modeste : l’imposition sur le revenu privé est alors souvent la plus avantageuse',
        'Vous voulez tester votre activité avant d’engager CHF 20’000 de capital et des frais de notaire',
        'Votre métier présente peu de risques de responsabilité, ou ils sont bien couverts par une assurance',
      ],
    },
    { type: 'h2', text: 'Quand la Sàrl devient le meilleur choix' },
    {
      type: 'list',
      items: [
        'Votre activité expose à des montants élevés : gros chantiers, achats de marchandises, contrats importants',
        'Vous vous associez : la Sàrl règle clairement les parts de chacun',
        'Votre bénéfice augmente : la société permet de garder une partie du bénéfice dans l’entreprise, imposée au taux de la société',
        'Vos clients, souvent des entreprises ou des collectivités, préfèrent traiter avec une société inscrite',
      ],
    },
    {
      type: 'p',
      text: 'Passer de la raison individuelle à la Sàrl plus tard est possible et courant : beaucoup d’entrepreneurs démarrent seuls, puis transforment leur entreprise quand le chiffre d’affaires et les risques augmentent. Faites-vous conseiller par une fiduciaire au moment du passage, car il a des conséquences fiscales.',
    },
    { type: 'h2', text: 'Ce qui ne change pas selon le statut' },
    {
      type: 'p',
      text: 'Quelle que soit la forme choisie, vous devrez faire des devis et des factures conformes, envoyer des QR-factures, suivre vos paiements et garder vos pièces dix ans. La TVA dépend du chiffre d’affaires, pas du statut : l’assujettissement devient obligatoire dès CHF 100’000 de chiffre d’affaires annuel.',
    },
    {
      type: 'linklist',
      title: 'Pour aller plus loin',
      items: [
        { label: 'TVA : quand une nouvelle entreprise doit-elle s’inscrire ?', slug: 'tva-nouvelle-entreprise-assujettissement' },
        { label: 'Faire une facture en Suisse quand on se lance', slug: 'faire-une-facture-suisse-independant' },
        { label: 'AVS/AI pour un indépendant : comment ça marche', slug: 'avs-ai-independant-batiment' },
        { label: 'Assurance RC professionnelle : est-elle obligatoire ?', slug: 'assurance-rc-professionnelle-batiment-obligatoire' },
      ],
    },
    {
      type: 'cta',
      title: 'Démarrez avec les bons outils dès le premier client',
      text: 'Raison individuelle ou Sàrl, Cantia vous donne des devis et factures conformes, la QR-facture et le suivi des paiements dès le premier jour. 14 jours d’essai gratuit.',
      buttonLabel: 'Essayer Cantia gratuitement',
    },
  ],
  faq: [
    {
      question: 'Combien faut-il pour créer une Sàrl en Suisse ?',
      answer:
        'Un capital social d’au moins CHF 20’000, entièrement libéré, auquel s’ajoutent les frais de notaire et d’inscription au registre du commerce. La raison individuelle ne demande aucun capital minimum.',
    },
    {
      question: 'Une raison individuelle doit-elle être inscrite au registre du commerce ?',
      answer:
        'Oui, dès CHF 100’000 de chiffre d’affaires annuel. En dessous, l’inscription est facultative, mais elle peut rassurer certains clients et protège votre raison de commerce.',
    },
    {
      question: 'Peut-on passer de la raison individuelle à la Sàrl plus tard ?',
      answer:
        'Oui, c’est fréquent. L’entreprise peut être transformée quand l’activité grandit. Le passage a des conséquences fiscales et sociales : faites-le avec une fiduciaire.',
    },
  ],
  relatedSlugs: ['tva-nouvelle-entreprise-assujettissement', 'faire-une-facture-suisse-independant', 'raison-individuelle-sarl-sa-quel-statut-batiment'],
};
