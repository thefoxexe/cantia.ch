import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'tva-nouvelle-entreprise-assujettissement',
  question: 'Quand une nouvelle entreprise doit-elle s’inscrire à la TVA en Suisse ?',
  title: 'TVA : quand une nouvelle entreprise doit-elle s’inscrire en Suisse',
  description:
    'Seuil de CHF 100’000, estimation de la première année, inscription volontaire, factures avec ou sans TVA : ce que toute nouvelle entreprise suisse doit savoir sur la TVA.',
  excerpt:
    'La TVA ne dépend pas de votre statut mais de votre chiffre d’affaires. Et pour une entreprise qui démarre, c’est l’estimation de la première année qui décide.',
  category: 'Juridique & normes',
  keywords: ['tva nouvelle entreprise', 'assujettissement tva suisse', 'seuil tva 100000', 'inscription tva afc', 'facture sans tva', 'non assujetti tva'],
  publishedAt: '2026-12-09',
  readMinutes: 6,
  blocks: [
    {
      type: 'p',
      text: 'En Suisse, une entreprise devient assujettie à la TVA quand son chiffre d’affaires provenant de prestations imposables atteint CHF 100’000 par an. C’est vrai pour une raison individuelle comme pour une Sàrl ou une SA, et pour tous les métiers. Le statut juridique ne change rien : seul le chiffre d’affaires compte.',
    },
    { type: 'stat', value: 'CHF 100’000', label: 'de chiffre d’affaires annuel : le seuil à partir duquel la TVA devient obligatoire' },
    { type: 'h2', text: 'La première année : on raisonne sur une estimation' },
    {
      type: 'p',
      text: 'Une entreprise qui démarre n’a pas encore de chiffre d’affaires annuel. Il faut donc estimer : si vous prévoyez de dépasser CHF 100’000 sur vos douze premiers mois d’activité, vous êtes assujetti dès le début. Si vous restez en dessous, vous êtes libéré de la TVA, et vous vérifiez à la fin de chaque année si le seuil a été atteint. Dès qu’il l’est, vous devez vous annoncer à l’Administration fédérale des contributions (AFC).',
    },
    {
      type: 'callout',
      title: 'L’erreur classique',
      text: 'Ne pas surveiller son chiffre d’affaires pendant l’année de croissance. Quand le seuil est dépassé sans annonce, l’AFC peut réclamer la TVA rétroactivement, et elle se calcule alors sur des montants que vous avez déjà encaissés sans TVA, donc sur votre marge.',
    },
    { type: 'h2', text: 'S’inscrire volontairement : intéressant ou pas ?' },
    {
      type: 'p',
      text: 'Une entreprise sous le seuil peut renoncer à la libération et s’inscrire volontairement. L’avantage : vous récupérez la TVA payée sur vos achats et investissements (impôt préalable), ce qui compte si vous démarrez avec du matériel, un véhicule ou des marchandises. L’inconvénient : vos prix augmentent de la TVA pour vos clients privés, et vous devez faire des décomptes réguliers.',
    },
    {
      type: 'list',
      items: [
        'Clients surtout des entreprises assujetties : l’inscription volontaire est souvent neutre pour eux, car ils récupèrent la TVA',
        'Clients surtout des particuliers : rester non assujetti vous garde un prix plus bas tant que vous êtes sous le seuil',
        'Gros investissements au démarrage : l’inscription volontaire permet de récupérer la TVA payée dessus',
      ],
    },
    { type: 'h2', text: 'Ce qui change sur vos factures' },
    {
      type: 'table',
      headers: ['', 'Non assujetti', 'Assujetti'],
      rows: [
        ['TVA sur la facture', 'Aucune : ne jamais afficher de TVA', 'Taux et montant de TVA obligatoires'],
        ['Numéro', 'Aucun numéro TVA', 'Numéro IDE suivi de la mention TVA (CHE-…TVA)'],
        ['Taux en 2026', '—', '8,1 % (normal), 2,6 % (réduit), 3,8 % (hébergement)'],
        ['Décomptes', 'Aucun', 'En règle générale trimestriels (méthode effective) ou semestriels (taux de la dette fiscale nette)'],
      ],
    },
    {
      type: 'p',
      text: 'Un point important : une entreprise non assujettie ne doit jamais faire figurer de TVA sur ses factures. Si elle le fait, elle doit verser à l’AFC le montant indiqué, même sans être inscrite.',
    },
    { type: 'h2', text: 'Méthode effective ou taux de la dette fiscale nette' },
    {
      type: 'p',
      text: 'Une fois assujetti, vous choisissez votre méthode de décompte. La méthode effective déduit la TVA réellement payée sur les achats. La méthode des taux de la dette fiscale nette (TDFN) applique un taux forfaitaire par branche sur le chiffre d’affaires, avec un décompte semestriel : c’est souvent plus simple pour une petite entreprise qui achète peu.',
    },
    {
      type: 'linklist',
      title: 'Pour aller plus loin',
      items: [
        { label: 'Méthode effective ou TDFN : laquelle choisir', slug: 'tva-methode-effective-ou-tdfn-batiment' },
        { label: 'Délais de décompte TVA : le calendrier', slug: 'delai-declaration-tva-suisse-calendrier' },
        { label: 'Mentions obligatoires sur une facture suisse', slug: 'mentions-obligatoires-facture-suisse-tva' },
        { label: 'Raison individuelle ou Sàrl : quel statut choisir', slug: 'raison-individuelle-ou-sarl-suisse' },
      ],
    },
    {
      type: 'cta',
      title: 'Avec ou sans TVA, des factures justes',
      text: 'Dans Cantia, vous indiquez une fois si votre entreprise est assujettie. Les devis et factures affichent alors la TVA et votre numéro, ou n’en affichent aucune, sans risque d’erreur. Votre chiffre d’affaires est suivi en continu pour voir venir le seuil.',
      buttonLabel: 'Essayer Cantia gratuitement',
    },
  ],
  faq: [
    {
      question: 'À partir de quel chiffre d’affaires faut-il payer la TVA en Suisse ?',
      answer:
        'Dès CHF 100’000 de chiffre d’affaires annuel provenant de prestations imposables. Une nouvelle entreprise qui prévoit de dépasser ce montant sur ses douze premiers mois est assujettie dès le début.',
    },
    {
      question: 'Une entreprise non assujettie peut-elle facturer la TVA ?',
      answer:
        'Non. Si elle fait figurer de la TVA sur une facture, elle doit la verser à l’AFC, même sans être inscrite. Une entreprise non assujettie facture ses prix sans TVA.',
    },
    {
      question: 'Peut-on s’inscrire à la TVA sous le seuil de CHF 100’000 ?',
      answer:
        'Oui, en renonçant à la libération. C’est intéressant surtout pour récupérer la TVA sur des investissements importants ou quand les clients sont des entreprises assujetties.',
    },
  ],
  relatedSlugs: ['raison-individuelle-ou-sarl-suisse', 'faire-une-facture-suisse-independant', 'tva-methode-effective-ou-tdfn-batiment'],
};
