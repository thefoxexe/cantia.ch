import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'avs-ai-independant-batiment',
  question: 'Comment fonctionnent les cotisations AVS/AI pour un indépendant du bâtiment ?',
  title: 'AVS/AI pour un indépendant du bâtiment : comment ça marche',
  description:
    'Cotisations AVS/AI/APG d’un indépendant en 2026 : 10 % dès CHF 60’500 de revenu, barème dégressif de 5,371 % à 9,321 % en dessous, minimum CHF 530. Le guide et le barème officiel.',
  excerpt:
    'L’AVS/AI n’est pas une option pour un indépendant, contrairement au 2e pilier. Et le taux qu’on vous applique dépend d’un seuil que presque personne ne connaît.',
  category: 'Juridique & normes',
  keywords: ['avs', 'ai', 'indépendant', 'cotisations', 'caisse de compensation', 'revenu net'],
  publishedAt: '2026-08-19',
  updatedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Se mettre à son compte dans le bâtiment déclenche une affiliation obligatoire à l’AVS, à l’AI et aux APG. L’obligation de cotiser commence le 1er janvier qui suit le 17e anniversaire et vaut quel que soit le chiffre d’affaires. C’est l’un des rares points qui ne sont jamais optionnels pour un indépendant suisse.',
    },
    { type: 'h2', text: 'Sur quelle base se calcule vraiment la cotisation' },
    {
      type: 'p',
      text: 'Un salarié cotise sur son salaire brut, et son employeur paie la moitié. Un indépendant paie seul la totalité, sur le revenu effectif de son activité de l’année : le bénéfice net, avant impôts. La caisse de compensation part du revenu net de la taxation fiscale, y rajoute les cotisations AVS personnelles déjà déduites et retire un intérêt sur le capital propre investi dans l’entreprise.',
    },
    {
      type: 'p',
      text: 'En cours d’année, la caisse facture des acomptes provisoires fondés sur votre revenu estimé. Les cotisations définitives sont fixées plus tard, d’après la taxation fiscale, souvent un à deux ans après : la caisse facture alors la différence ou la rembourse.',
    },
    { type: 'h2', text: 'Le barème 2026 des indépendants' },
    {
      type: 'p',
      text: 'Le taux plein est de 10 % : 8,1 % pour l’AVS, 1,4 % pour l’AI et 0,5 % pour les APG. Il s’applique dès CHF 60’500 de revenu annuel. En dessous, un barème dégressif réduit le taux par paliers, jusqu’à 5,371 % entre CHF 10’100 et 17’600.',
    },
    {
      type: 'table',
      headers: ['Revenu annuel de l’activité', 'Taux AVS/AI/APG'],
      rows: [
        ['Moins de CHF 10’100', 'Cotisation minimale CHF 530 par an'],
        ['CHF 10’100 à 17’600', '5,371 %'],
        ['CHF 17’600 à 23’000', '5,494 %'],
        ['CHF 23’000 à 25’500', '5,617 %'],
        ['CHF 25’500 à 28’000', '5,741 %'],
        ['CHF 28’000 à 30’500', '5,864 %'],
        ['CHF 30’500 à 33’000', '5,987 %'],
        ['CHF 33’000 à 35’500', '6,235 %'],
        ['CHF 35’500 à 38’000', '6,481 %'],
        ['CHF 38’000 à 40’500', '6,728 %'],
        ['CHF 40’500 à 43’000', '6,976 %'],
        ['CHF 43’000 à 45’500', '7,222 %'],
        ['CHF 45’500 à 48’000', '7,469 %'],
        ['CHF 48’000 à 50’500', '7,840 %'],
        ['CHF 50’500 à 53’000', '8,209 %'],
        ['CHF 53’000 à 55’500', '8,580 %'],
        ['CHF 55’500 à 58’000', '8,951 %'],
        ['CHF 58’000 à 60’500', '9,321 %'],
        ['Dès CHF 60’500', '10 % (AVS 8,1 %, AI 1,4 %, APG 0,5 %)'],
      ],
    },
    {
      type: 'callout',
      title: 'Un exemple chiffré',
      text: 'Avec un revenu de CHF 40’000, le taux est de 6,728 % : CHF 2’691.20 de cotisations par an, soit environ CHF 673 par trimestre. Avec CHF 80’000, le taux plein de 10 % donne CHF 8’000. S’y ajoutent les frais d’administration de la caisse, au maximum 5 % des cotisations.',
    },
    { type: 'h2', text: 'Une cotisation minimale, même à faible revenu' },
    {
      type: 'p',
      text: 'Sous CHF 10’100 de revenu, la cotisation minimale de CHF 530 par an est due. Elle préserve vos droits à la rente et évite des lacunes de cotisation qui rognent une future rente de vieillesse. Si l’activité indépendante est accessoire et ne dépasse pas CHF 2’500 par an, les cotisations ne sont perçues qu’à votre demande.',
    },
    { type: 'h2', text: 'S’affilier et payer, sans tarder' },
    {
      type: 'list',
      items: [
        'S’annoncer à la caisse de compensation cantonale ou à la caisse professionnelle de votre branche dès le début de l’activité',
        'Donner une estimation réaliste du revenu de la première année : les acomptes se basent dessus',
        'Payer chaque acompte dans les 10 jours qui suivent la fin du trimestre, par exemple au plus tard le 10 avril pour le premier',
        'Signaler à la caisse toute variation importante du revenu : si les acomptes n’atteignent pas 75 % des cotisations définitives, des intérêts moratoires de 5 % sont dus',
      ],
    },
    { type: 'h2', text: 'Après l’âge de référence' },
    {
      type: 'p',
      text: 'Un indépendant qui continue de travailler après l’âge de référence cotise toujours, mais seulement sur la part du revenu qui dépasse la franchise de CHF 16’800 par an. Il peut renoncer à cette franchise pour améliorer sa rente.',
    },
    { type: 'h2', text: 'AVS/AI n’est pas la LPP' },
    {
      type: 'p',
      text: 'L’AVS/AI/APG (1er pilier) est obligatoire pour tout indépendant. Le 2e pilier (LPP), lui, ne l’est pas : un indépendant peut s’y affilier volontairement, mais n’y est pas tenu. Un indépendant n’est pas non plus assuré contre le chômage, ni obligatoirement contre les accidents. C’est la confusion la plus fréquente, et elle mérite son propre article.',
    },
    {
      type: 'cta',
      title: 'Vos revenus réels, sans approximation',
      text: 'Cantia suit vos devis, vos factures, vos encaissements et vos dépenses au même endroit : une base bien plus fiable pour estimer le revenu sur lequel la caisse calculera vos acomptes.',
      buttonLabel: 'Essayer Cantia 14 jours',
    },
  ],
  faq: [
    {
      question: 'À partir de quand un indépendant doit-il cotiser à l’AVS/AI ?',
      answer:
        'Dès le 1er janvier qui suit son 17e anniversaire, s’il exerce une activité lucrative. L’obligation prend fin lorsqu’il cesse toute activité lucrative ; après l’âge de référence, une franchise de CHF 16’800 par an s’applique.',
    },
    {
      question: 'Quel est le taux de cotisation AVS d’un indépendant en 2026 ?',
      answer:
        '10 % dès CHF 60’500 de revenu annuel (AVS 8,1 %, AI 1,4 %, APG 0,5 %). Entre CHF 10’100 et 60’500, le barème dégressif va de 5,371 % à 9,321 %. S’y ajoutent les frais d’administration de la caisse, au maximum 5 % des cotisations.',
    },
    {
      question: 'Faut-il cotiser même avec un revenu très faible ?',
      answer:
        'Oui. Sous CHF 10’100 de revenu, la cotisation minimale de CHF 530 par an est due. Seule une activité accessoire qui rapporte au plus CHF 2’500 par an n’est soumise aux cotisations que sur demande.',
    },
  ],
  relatedSlugs: [
    'lpp-deuxieme-pilier-independant-batiment',
    'calculer-heures-travail-ouvrier-minutes-decimales',
    'sous-traitant-batiment-suisse-contrat-facturation',
  ],
};
