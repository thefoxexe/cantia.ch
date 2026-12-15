// Texts of the remaining public pages of cantia.ch in the November 2026
// identity: trades, custom development, ecosystem, phone & computer,
// resources and contact. Facts follow the product: the mobile access is the
// web app (store versions announced as in development), Accounting is free
// for fiduciaries, Partners commissions are set in the partner space.

import type { SiteLocale } from './copy';
import type { FamilyKey } from './pages';

type Hero = { seoTitle: string; seoDescription: string; crumb: string; eyebrow: string; h1?: string; h1Plain: string; h1Accent: string; lead: string };
export type Sector = { key: string; label: string; eyebrow: string; title: string; desc: string; word: string; items: string[]; link: FamilyKey };

export interface InnerCopy {
  metiers: Hero & {
    sectors: Sector[];
    words: string[];
    sectorLinks: Record<FamilyKey, string>;
    proof: string;
    tradesEyebrow: string;
    tradesTitle: string;
    tradesText: string;
    splitEyebrow: string;
    splitPlain: string;
    splitAccent: string;
    splitText: string;
    splitLink: string;
    calloutStrong: string;
    callout: string;
  };
  surMesure: Hero & {
    cta: string;
    existing: string;
    paper: { tag: string; title: string; sub: string; lines: string[]; caption: string };
    cardsEyebrow: string;
    cardsPlain: string;
    cardsAccent: string;
    cardsNote: string;
    cards: { title: string; text: string }[];
    steps: { title: string; text: string }[];
    faq: { q: string; a: string }[];
    formEyebrow: string;
    formPlain: string;
    formAccent: string;
    formText: string;
  };
  about: Hero & {
    forEyebrow: string;
    forTitle: string;
    forText: string;
    sectors: Record<'batiment' | 'services' | 'etudes' | 'creatifs', string>;
    sectorLink: string;
    howEyebrow: string;
    howTitle: string;
    // One line per product family (lib/site/copy.ts families), in order.
    how: string[];
    storyEyebrow: string;
    storyTitle: string;
    storyText: string;
    story: { when: string; title: string; text: string }[];
    ecoEyebrow: string;
    ecoTitle: string;
    ecoText: string;
    eco: { label: string; title: string; text: string; link: string; href: string }[];
  };
  app: Hero & {
    open: string;
    choose: string;
    tags: string[];
    stepsEyebrow: string;
    stepsPlain: string;
    stepsAccent: string;
    stepsNote: string;
    steps: { title: string; text: string }[];
    beta: {
      eyebrow: string;
      plain: string;
      accent: string;
      text: string;
      points: string[];
      emailLabel: string;
      emailPlaceholder: string;
      nameLabel: string;
      namePlaceholder: string;
      submit: string;
      sending: string;
      invalid: string;
      error: string;
      doneTitle: string;
      doneText: string;
      privacy: string;
    };
    devicesPlain: string;
    devicesAccent: string;
    spacesPlain: string;
    spacesAccent: string;
    mobileEyebrow: string;
    mobilePlain: string;
    mobileAccent: string;
    mobileText: string;
    mobile: { icon: string; title: string; text: string }[];
    faqEyebrow: string;
    faqTitle: string;
    faq: { q: string; a: string }[];
  };
  resources: Hero & { items: { title: string; text: string; link: string; href: string }[] };
  contact: Hero & {
    cards: { title: string; text: string; value: string; href: string }[];
    formEyebrow: string;
    formTitle: string;
    calloutStrong: string;
    callout: string;
    calloutLink: string;
  };
}

const fr: InnerCopy = {
  metiers: {
    seoTitle: 'Votre métier : un logiciel qui parle comme vous | Cantia',
    seoDescription: 'Chantier, projet, mandat ou dossier : Cantia adapte son vocabulaire à votre activité. Bâtiment, services, bureaux d’études, agences : trouvez votre usage.',
    crumb: 'Votre métier',
    eyebrow: 'Né sur les chantiers. Ouvert à vos projets.',
    h1Plain: 'Vous l’appelez',
    h1Accent: 'comme vous travaillez.',
    lead: 'Chantier, projet, mandat ou dossier : Cantia adapte son vocabulaire à votre activité, jusque dans les rapports PDF. Le fil reste le même : un client, une offre, une équipe, un travail à réaliser.',
    sectors: [
      { key: 'batiment', label: 'Bâtiment & artisanat', eyebrow: 'Du devis au terrain', title: 'Chaque chantier garde son histoire.', desc: 'Pour les entreprises de construction, de rénovation et les artisans. Les offres, les plans, les photos et les heures restent rattachés au même chantier.', word: 'Chantier', items: ['Catalogue de prestations et modèles de devis', 'Plans, photos et rapports de chantier', 'Heures et prestations supplémentaires à suivre'], link: 'signer' },
      { key: 'services', label: 'Services & entretien', eyebrow: 'Du client à l’intervention', title: 'Le suivi reste avec chaque intervention.', desc: 'Pour le paysagisme, le nettoyage et les activités de service. Retrouvez les informations utiles au dossier, le travail de l’équipe et la facturation.', word: 'Dossier', items: ['Clients et documents rassemblés par dossier', 'Planning partagé et heures de l’équipe', 'Devis, factures et suivi des versements'], link: 'organiser' },
      { key: 'etudes', label: 'Bureaux d’études', eyebrow: 'Du mandat au suivi', title: 'Un cadre commun pour vos mandats.', desc: 'Pour les bureaux d’études et les architectes qui organisent leur activité par mandat. Rassemblez documents, échanges, temps passé et éléments financiers.', word: 'Mandat', items: ['Documents et échanges dans le même mandat', 'Temps consacré par membre de l’équipe', 'Dépenses et rentabilité à suivre'], link: 'piloter' },
      { key: 'creatifs', label: 'Agences & événementiel', eyebrow: 'De l’offre à la livraison', title: 'Votre projet relie toute l’équipe.', desc: 'Pour les agences, studios créatifs et entreprises d’événementiel. Reliez la proposition commerciale, les ressources mobilisées et la facturation du projet.', word: 'Projet', items: ['Offres personnalisées et signature du client', 'Planning et documents communs à l’équipe', 'Acomptes et suivi de facturation'], link: 'signer' },
    ],
    words: ['Chantier', 'Projet', 'Mandat', 'Dossier'],
    sectorLinks: { signer: 'Découvrir les devis', organiser: 'Découvrir les projets', collaborer: 'Découvrir le travail en équipe', facturer: 'Découvrir la facturation', piloter: 'Découvrir le pilotage' },
    proof: 'Exemples d’organisation avec les modules existants. Les fonctionnalités incluses dépendent de votre formule.',
    tradesEyebrow: 'Les métiers du bâtiment',
    tradesTitle: 'Une page pour votre métier.',
    tradesText: 'Pour chaque corps de métier : les situations du quotidien, l’usage de Cantia et les questions fréquentes.',
    splitEyebrow: 'Votre façon de faire',
    splitPlain: 'Vos prestations.',
    splitAccent: 'Votre identité.',
    splitText: 'Vos prix, vos modèles de documents et les accès de votre équipe accompagnent votre organisation. Et lorsqu’un besoin sort du cadre, nous pouvons étudier un module privé.',
    splitLink: 'Découvrir le sur-mesure',
    calloutStrong: 'Vous travaillez par projets ?',
    callout: 'Commencez par les usages qui vous concernent. Une même entreprise peut avoir besoin des devis et de la facturation, puis ajouter le planning ou le suivi financier selon sa formule.',
  },
  surMesure: {
    seoTitle: 'Développement sur mesure : un module privé dans Cantia | Cantia',
    seoDescription: 'Un calcul métier, un circuit de validation, une connexion à un outil existant : Cantia étudie un développement privé, intégré à votre espace et réservé à votre entreprise.',
    crumb: 'Sur mesure',
    eyebrow: 'Votre organisation a ses particularités',
    h1Plain: 'Votre façon de faire.',
    h1Accent: 'Jusque dans le logiciel.',
    lead: 'Un calcul métier, un circuit de validation, une connexion à un outil existant. Nous pouvons étudier un développement privé, intégré à votre espace Cantia.',
    cta: 'Parler de mon besoin',
    existing: 'Voir les modules existants',
    paper: { tag: 'VOTRE ESPACE CANTIA', title: 'Votre module privé.', sub: 'Un développement réservé à votre entreprise.', lines: ['Vos étapes et validations', 'Vos calculs métier', 'Vos collaborateurs autorisés'], caption: 'EXEMPLE DE PRINCIPE · PÉRIMÈTRE À DÉFINIR ENSEMBLE' },
    cardsEyebrow: 'Des réponses ciblées',
    cardsPlain: 'Le bon outil,',
    cardsAccent: 'dans votre environnement.',
    cardsNote: 'Chaque demande commence par un échange. Un module existant peut parfois suffire.',
    cards: [
      { title: 'Un module métier.', text: 'Un écran, un calcul ou un suivi spécifique à votre activité, activé pour votre entreprise.' },
      { title: 'Un parcours adapté.', text: 'Vos étapes, statuts et validations étudiés pour refléter votre organisation.' },
      { title: 'Une connexion utile.', text: 'Un lien avec un outil existant, après vérification des possibilités techniques et des accès disponibles.' },
    ],
    steps: [
      { title: 'On part du besoin.', text: 'Décrivez votre fonctionnement, les informations utilisées et ce qui vous ralentit.' },
      { title: 'On définit le périmètre.', text: 'La solution, les conditions et le coût sont précisés dans un devis avant tout développement.' },
      { title: 'Le module rejoint Cantia.', text: 'Une fois développé, il est activé dans votre espace pour les personnes autorisées.' },
    ],
    faq: [
      { q: 'Le module est-il visible par les autres entreprises ?', a: 'Non. Le développement privé est réservé à votre organisation et aux collaborateurs autorisés.' },
      { q: 'Combien coûte un développement ?', a: 'Le coût dépend du périmètre. Un échange permet de cadrer la demande, puis un devis est proposé avant tout engagement.' },
      { q: 'Est-ce qu’une intégration est toujours possible ?', a: 'Cela dépend notamment des accès et moyens proposés par le logiciel concerné. La faisabilité est étudiée avant de confirmer le développement.' },
    ],
    formEyebrow: 'Votre demande',
    formPlain: 'Parlons de ce qui',
    formAccent: 'vous manque aujourd’hui.',
    formText: 'Décrivez votre besoin en quelques lignes. Nous revenons vers vous pour définir la prochaine étape.',
  },
  about: {
    seoTitle: 'À propos de Cantia : pour qui, comment, son histoire | Cantia',
    seoDescription: 'Cantia, la suite suisse de gestion des entreprises qui travaillent par projets : pour qui elle est faite, comment elle fonctionne et comment elle est née sur les chantiers.',
    crumb: 'À propos',
    eyebrow: 'À propos',
    h1Plain: 'Chaque projet a son fil.',
    h1Accent: 'Cantia le tient du début à la fin.',
    lead: 'Devis, planning, rapports, heures, factures et finances : ce qui se gérait entre un tableur, des papiers et une messagerie tient dans un seul outil, pensé pour les entreprises suisses qui travaillent par projets.',
    forEyebrow: 'Pour qui',
    forTitle: 'Les entreprises qui travaillent par projets.',
    forText: 'Indépendants et PME en Suisse, du premier devis au paiement. Chaque secteur garde son vocabulaire : chantier, intervention, mandat ou projet.',
    sectors: {
      batiment: 'Artisans, entreprises générales et PME du bâtiment : devis, chantiers, rapports avec photos et factures QR.',
      services: 'Nettoyage, conciergerie, garages, déménagement : interventions planifiées, heures et facturation.',
      etudes: 'Ingénieurs, architectes, géomètres : mandats, heures par projet et honoraires.',
      creatifs: 'Agences, studios et événementiel : projets, équipe et rentabilité de chaque mandat.',
    },
    sectorLink: 'Voir le secteur',
    howEyebrow: 'Comment ça fonctionne',
    howTitle: 'Un seul fil, du devis au paiement.',
    how: [
      'Le devis part avec votre logo et votre catalogue de prix. Le client le signe en ligne.',
      'Le devis accepté devient un projet : planning de l’équipe, documents et tâches au même endroit.',
      'Sur le terrain, chacun saisit ses heures et ses rapports, depuis son téléphone.',
      'La facture QR reprend le devis et les travaux réalisés. Les paiements se suivent sans recopier.',
      'Dépenses, rentabilité de chaque projet et trésorerie à venir, à jour en continu.',
    ],
    storyEyebrow: 'Notre histoire',
    storyTitle: 'D’un outil de chantier à une suite de gestion.',
    storyText: 'Développé depuis avril 2026 et lancé officiellement en septembre, Cantia a commencé par le chantier : un devis, une équipe, un rapport. Chaque étape suivante est venue des entreprises qui l’utilisent.',
    story: [
      { when: 'Avril 2026', title: 'Le début du développement', text: 'Premières versions de Cantia : projets, rapports de chantier, devis et planning d’équipe.' },
      { when: 'Été 2026', title: 'Facturer en Suisse', text: 'QR-facture, trésorerie prévisionnelle, salaires et connexion à Bexio.' },
      { when: 'Septembre 2026', title: 'Le lancement officiel', text: 'Cantia ouvre au public, en français, en allemand et en italien, avec l’assistant à la voix.' },
      { when: 'Fin septembre 2026', title: 'L’écosystème', text: 'Comptabilité générée automatiquement, Cantia Accounting pour les fiduciaires et le programme Cantia Partners.' },
      { when: 'Novembre 2026', title: 'Au-delà du bâtiment', text: 'Cantia s’ouvre aux entreprises de service, aux bureaux d’études et aux agences.' },
    ],
    ecoEyebrow: 'L’écosystème Cantia',
    ecoTitle: 'Autour de votre entreprise.',
    ecoText: 'Votre fiduciaire et ceux qui vous recommandent Cantia ont aussi leur espace.',
    eco: [
      { label: 'Cantia Accounting', title: 'La gestion des fiduciaires.', text: 'Un espace gratuit pour suivre la comptabilité des mandants : pièces, imports, TVA, bouclement et signatures, à partir des données de leur Cantia.', link: 'Découvrir Accounting', href: 'https://accounting.cantia.ch' },
      { label: 'Cantia Partners', title: 'Le programme partenaire.', text: 'Fiduciaires, intégrateurs, agences et associations recommandent Cantia à leurs clients. Une fiduciaire touche 20 % de l’abonnement de chaque client recommandé pendant 12 mois.', link: 'Découvrir le programme', href: 'https://partners.cantia.ch' },
    ],
  },
  app: {
    seoTitle: "Application chantier mobile : Cantia sur téléphone | Cantia",
    seoDescription: "Photos, rapports, heures et signature du client depuis le chantier : Cantia fonctionne sur téléphone, tablette et ordinateur, sans installation obligatoire.",
    crumb: 'Ordinateur & téléphone',
    eyebrow: 'Votre bureau vous suit',
    h1: 'Cantia sur téléphone, tablette et ordinateur : l’application de gestion de chantier',
    h1Plain: 'À votre place.',
    h1Accent: 'Où que vous soyez.',
    lead: 'Consultez un document, ajoutez une photo ou saisissez vos heures depuis le téléphone. Retrouvez le projet dans le même espace lorsque vous revenez au bureau.',
    open: 'Ouvrir Cantia',
    choose: 'Choisir une formule',
    tags: ['Application web', 'Sans installation obligatoire'],
    stepsEyebrow: 'Commencer sur téléphone',
    stepsPlain: 'Votre accès,',
    stepsAccent: 'sur l’écran d’accueil.',
    stepsNote: 'L’application Android est en phase de test sur Google Play et la version App Store est en développement. L’accès complet se fait aujourd’hui dans le navigateur.',
    beta: {
      eyebrow: 'Application Android',
      plain: 'Testez l’application',
      accent: 'avant sa sortie.',
      text: 'L’application Cantia pour Android est en phase de test sur Google Play. Laissez l’adresse e-mail de votre compte Google : nous vous ajoutons à la liste des testeurs et Google Play vous donne accès à l’application.',
      points: [
        'Utilisez l’adresse de votre compte Google, celle de votre téléphone Android.',
        'Nous ajoutons les inscriptions à la main, en général sous quelques jours.',
        'Vos retours nous aident à préparer la sortie publique de l’application.',
      ],
      emailLabel: 'Adresse e-mail du compte Google',
      emailPlaceholder: 'prenom.nom@gmail.com',
      nameLabel: 'Prénom et nom (facultatif)',
      namePlaceholder: 'Marie Rochat',
      submit: 'M’inscrire au test',
      sending: 'Envoi…',
      invalid: 'Saisissez une adresse e-mail valide.',
      error: 'L’inscription n’a pas abouti. Réessayez dans un instant ou écrivez-nous à info@cantia.ch.',
      doneTitle: 'Merci, votre inscription est enregistrée.',
      doneText: 'Nous vous ajoutons à la liste des testeurs. Vous pourrez ensuite installer l’application depuis Google Play avec ce compte Google.',
      privacy: 'Votre adresse sert uniquement à vous donner accès au test Android. Elle n’est ni publiée ni transmise à des tiers, à part Google pour l’accès au test.',
    },
    devicesPlain: 'Sur chaque appareil.', devicesAccent: 'En trois gestes.', spacesPlain: 'Trois espaces.', spacesAccent: 'Un seul écosystème.',
    steps: [
      { title: 'Ouvrez Cantia.', text: 'Accédez à app.cantia.ch depuis le navigateur de votre téléphone et connectez-vous à votre compte.' },
      { title: 'Ajoutez un raccourci.', text: 'Sur Android, utilisez le menu du navigateur. Sur iPhone, ouvrez le menu de partage de Safari, puis « Sur l’écran d’accueil ».' },
      { title: 'Retrouvez vos projets.', text: 'Utilisez le raccourci pour accéder à Cantia et aux modules autorisés pour votre compte.' },
    ],
    mobileEyebrow: "Sur le chantier",
    mobilePlain: "Ce que l’équipe fait",
    mobileAccent: "depuis le téléphone.",
    mobileText: "Les mêmes données qu’au bureau, avec des écrans pensés pour une main et un écran de téléphone.",
    mobile: [
      { icon: "camera", title: "Rapport de chantier", text: "Dictez vos notes ou prenez des photos : Cantia les met en forme en rapport PDF prêt à envoyer au client." },
      { icon: "edit-3", title: "Travaux en plus signés", text: "Chiffrez le travail imprévu et faites signer le client sur le téléphone, avant de le faire." },
      { icon: "clock", title: "Heures et dépenses", text: "Chaque personne saisit ses heures et ses dépenses sur le chantier concerné, sans feuille papier." },
      { icon: "calendar", title: "Planning de l’équipe", text: "Chacun voit ses rendez-vous et ses chantiers de la semaine." },
      { icon: "file-text", title: "Devis et factures", text: "Consultez un devis, vérifiez une facture ou envoyez une relance entre deux rendez-vous." },
      { icon: "folder", title: "Documents du chantier", text: "Plans, photos et documents restent rattachés au chantier, accessibles depuis le téléphone." },
    ],
    faqEyebrow: "Questions fréquentes",
    faqTitle: "Cantia sur téléphone.",
    faq: [
      { q: "Faut-il télécharger une application pour utiliser Cantia sur téléphone ?", a: "Non. Cantia s’ouvre dans le navigateur du téléphone (Safari, Chrome). Vous pouvez l’ajouter à l’écran d’accueil pour l’ouvrir comme une application, en trois étapes." },
      { q: "Cantia fonctionne-t-il sur iPhone et sur Android ?", a: "Oui, sur iPhone, Android, tablette et ordinateur, avec le même compte et les mêmes données." },
      { q: "Les employés ont-ils accès à tout depuis leur téléphone ?", a: "Non. Chaque membre de l’équipe a un rôle : l’administrateur choisit qui peut voir les finances, créer des chantiers, gérer les devis ou le planning." },
      { q: "Le client peut-il signer sur mon téléphone ?", a: "Oui. Un devis ou des travaux en plus peuvent être signés directement à l’écran, sur le chantier. La date et l’heure de la signature figurent sur le PDF." },
      { q: "Existe-t-il une application dans l’App Store ou Google Play ?", a: "L’application Android est en phase de test sur Google Play : vous pouvez vous inscrire comme testeur sur cette page. La version App Store est en développement. Aujourd’hui, l’accès par le navigateur offre toutes les fonctions." },
    ],
  },
  resources: {
    seoTitle: 'Découvrir Cantia : aide, guides et ressources | Cantia',
    seoDescription: 'Centre d’aide, accès mobile, espaces Cantia, blog, outils gratuits et contact direct : toutes les ressources pour prendre Cantia en main.',
    crumb: 'Ressources',
    eyebrow: 'Les bons repères',
    h1Plain: 'Découvrir.',
    h1Accent: 'Comprendre. Avancer.',
    lead: 'Explorez les usages, retrouvez l’aide et échangez directement avec Cantia pour préparer votre prise en main.',
    items: [
      { title: 'Centre d’aide.', text: 'Les guides et explications pour les devis, les projets, la facturation et le travail en équipe.', link: 'Consulter l’aide', href: 'aide' },
      { title: 'Votre accès mobile.', text: 'Comprendre l’application web et ajouter Cantia à l’écran d’accueil de votre téléphone.', link: 'Utiliser Cantia sur téléphone', href: 'telechargement' },
      { title: 'À propos de Cantia.', text: 'Pour qui, comment ça fonctionne, l’histoire de Cantia et son écosystème.', link: 'Lire la page', href: 'a-propos' },
      { title: 'Le blog Cantia.', text: 'Les articles publiés par Cantia autour de la gestion et de l’organisation des entreprises.', link: 'Lire les articles', href: 'blog' },
      { title: 'Les outils gratuits.', text: 'Calculateurs de salaire, de taux horaire, de TVA et de marge, proposés gratuitement.', link: 'Voir les outils', href: 'outils' },
      { title: 'Créer son entreprise.', text: 'Les étapes pour se lancer en Suisse, tous métiers : statut, AVS, TVA, assurances, premiers devis et factures.', link: 'Voir les étapes', href: 'creer-entreprise' },
      { title: 'Un contact direct.', text: 'Une question sur un usage, une formule ou un besoin particulier ? Contactez l’équipe.', link: 'Contacter Cantia', href: 'contact' },
    ],
  },
  contact: {
    seoTitle: 'Contact : parlons de votre quotidien | Cantia',
    seoDescription: 'Une question sur Cantia, un besoin métier ou un développement spécifique ? Écrivez à info@cantia.ch ou appelez le +41 78 450 14 57.',
    crumb: 'Contact',
    eyebrow: 'Un contact direct',
    h1Plain: 'Parlons de',
    h1Accent: 'votre quotidien.',
    lead: 'Une question sur Cantia, un besoin métier ou un projet de développement spécifique ? Expliquez votre fonctionnement et ce que vous cherchez à simplifier.',
    cards: [
      { title: 'Par e-mail.', text: 'Présentez votre entreprise, votre besoin et les outils que vous utilisez déjà. Cela permettra de préparer une réponse adaptée.', value: 'info@cantia.ch', href: 'mailto:info@cantia.ch' },
      { title: 'Par téléphone.', text: 'Un échange pour comprendre votre organisation, les modules qui vous concernent et les prochaines étapes.', value: '+41 78 450 14 57', href: 'tel:+41784501457' },
    ],
    formEyebrow: 'Écrire depuis le site',
    formTitle: 'Votre message.',
    calloutStrong: 'Vous avez déjà un compte ?',
    callout: 'Le centre d’aide contient les guides d’utilisation.',
    calloutLink: 'Accéder à l’aide',
  },
};

const de: InnerCopy = {
  metiers: {
    seoTitle: 'Ihre Branche: eine Software, die Ihre Sprache spricht | Cantia',
    seoDescription: 'Baustelle, Projekt, Mandat oder Dossier: Cantia passt sein Vokabular an Ihre Tätigkeit an. Bau, Dienstleistungen, Ingenieurbüros, Agenturen: finden Sie Ihren Einsatz.',
    crumb: 'Ihre Branche',
    eyebrow: 'Auf Baustellen entstanden. Offen für Ihre Projekte.',
    h1Plain: 'Sie nennen es so,',
    h1Accent: 'wie Sie arbeiten.',
    lead: 'Baustelle, Projekt, Mandat oder Dossier: Cantia passt sein Vokabular an Ihre Tätigkeit an, bis in die PDF-Rapporte. Der Faden bleibt gleich: ein Kunde, eine Offerte, ein Team, eine Arbeit.',
    sectors: [
      { key: 'batiment', label: 'Bau & Handwerk', eyebrow: 'Von der Offerte zur Baustelle', title: 'Jede Baustelle behält ihre Geschichte.', desc: 'Für Bau- und Renovationsunternehmen und Handwerker. Offerten, Pläne, Fotos und Stunden bleiben bei derselben Baustelle.', word: 'Baustelle', items: ['Leistungskatalog und Offertvorlagen', 'Pläne, Fotos und Baustellenrapporte', 'Stunden und Zusatzleistungen im Blick'], link: 'signer' },
      { key: 'services', label: 'Dienstleistungen & Unterhalt', eyebrow: 'Vom Kunden zum Einsatz', title: 'Die Nachverfolgung bleibt bei jedem Einsatz.', desc: 'Für Gartenbau, Reinigung und Dienstleistungen. Finden Sie die Angaben zum Dossier, die Arbeit des Teams und die Rechnungen.', word: 'Dossier', items: ['Kunden und Dokumente pro Dossier', 'Geteilte Planung und Stunden des Teams', 'Offerten, Rechnungen und Zahlungen'], link: 'organiser' },
      { key: 'etudes', label: 'Ingenieurbüros', eyebrow: 'Vom Mandat zur Nachverfolgung', title: 'Ein gemeinsamer Rahmen für Ihre Mandate.', desc: 'Für Ingenieurbüros und Architekten, die nach Mandaten arbeiten. Bündeln Sie Dokumente, Austausch, Zeitaufwand und Finanzen.', word: 'Mandat', items: ['Dokumente und Austausch im selben Mandat', 'Zeitaufwand pro Teammitglied', 'Ausgaben und Rentabilität im Blick'], link: 'piloter' },
      { key: 'creatifs', label: 'Agenturen & Events', eyebrow: 'Von der Offerte zur Lieferung', title: 'Ihr Projekt verbindet das ganze Team.', desc: 'Für Agenturen, Kreativstudios und Eventfirmen. Verbinden Sie Angebot, eingesetzte Ressourcen und Rechnung des Projekts.', word: 'Projekt', items: ['Persönliche Offerten und Unterschrift des Kunden', 'Gemeinsame Planung und Dokumente', 'Anzahlungen und Rechnungsverfolgung'], link: 'signer' },
    ],
    words: ['Baustelle', 'Projekt', 'Mandat', 'Dossier'],
    sectorLinks: { signer: 'Die Offerten entdecken', organiser: 'Die Projekte entdecken', collaborer: 'Die Teamarbeit entdecken', facturer: 'Die Rechnungen entdecken', piloter: 'Die Steuerung entdecken' },
    proof: 'Beispiele mit den bestehenden Modulen. Die enthaltenen Funktionen hängen von Ihrem Abo ab.',
    tradesEyebrow: 'Die Baubranchen',
    tradesTitle: 'Eine Seite für Ihre Branche.',
    tradesText: 'Für jedes Gewerk: die Situationen im Alltag, der Einsatz von Cantia und häufige Fragen.',
    splitEyebrow: 'Ihre Arbeitsweise',
    splitPlain: 'Ihre Leistungen.',
    splitAccent: 'Ihre Identität.',
    splitText: 'Ihre Preise, Dokumentvorlagen und die Zugriffe Ihres Teams begleiten Ihre Organisation. Und wenn ein Bedarf aus dem Rahmen fällt, prüfen wir ein privates Modul.',
    splitLink: 'Massgeschneidertes entdecken',
    calloutStrong: 'Sie arbeiten nach Projekten?',
    callout: 'Beginnen Sie mit den Einsätzen, die Sie betreffen. Ein Unternehmen braucht vielleicht zuerst Offerten und Rechnungen und ergänzt später Planung oder Finanzen, je nach Abo.',
  },
  surMesure: {
    seoTitle: 'Massgeschneiderte Entwicklung: ein privates Modul in Cantia | Cantia',
    seoDescription: 'Eine Branchenberechnung, ein Freigabeprozess, eine Verbindung zu einem bestehenden Tool: Cantia prüft eine private Entwicklung, integriert in Ihren Bereich und nur für Ihr Unternehmen.',
    crumb: 'Massgeschneidert',
    eyebrow: 'Ihre Organisation hat ihre Eigenheiten',
    h1Plain: 'Ihre Arbeitsweise.',
    h1Accent: 'Bis in die Software.',
    lead: 'Eine Branchenberechnung, ein Freigabeprozess, eine Verbindung zu einem bestehenden Tool. Wir prüfen eine private Entwicklung, integriert in Ihren Cantia-Bereich.',
    cta: 'Über meinen Bedarf sprechen',
    existing: 'Bestehende Module ansehen',
    paper: { tag: 'IHR CANTIA-BEREICH', title: 'Ihr privates Modul.', sub: 'Eine Entwicklung nur für Ihr Unternehmen.', lines: ['Ihre Schritte und Freigaben', 'Ihre Branchenberechnungen', 'Ihre berechtigten Mitarbeitenden'], caption: 'PRINZIPBEISPIEL · UMFANG GEMEINSAM ZU DEFINIEREN' },
    cardsEyebrow: 'Gezielte Antworten',
    cardsPlain: 'Das richtige Werkzeug,',
    cardsAccent: 'in Ihrer Umgebung.',
    cardsNote: 'Jede Anfrage beginnt mit einem Gespräch. Manchmal genügt ein bestehendes Modul.',
    cards: [
      { title: 'Ein Branchenmodul.', text: 'Eine Ansicht, eine Berechnung oder eine Nachverfolgung für Ihre Tätigkeit, für Ihr Unternehmen aktiviert.' },
      { title: 'Ein angepasster Ablauf.', text: 'Ihre Schritte, Status und Freigaben, so geprüft, dass sie Ihre Organisation abbilden.' },
      { title: 'Eine nützliche Verbindung.', text: 'Eine Verknüpfung mit einem bestehenden Tool, nach Prüfung der technischen Möglichkeiten und Zugänge.' },
    ],
    steps: [
      { title: 'Wir starten beim Bedarf.', text: 'Beschreiben Sie Ihre Abläufe, die genutzten Informationen und was Sie bremst.' },
      { title: 'Wir definieren den Umfang.', text: 'Lösung, Bedingungen und Kosten stehen in einer Offerte, bevor entwickelt wird.' },
      { title: 'Das Modul kommt in Cantia.', text: 'Nach der Entwicklung wird es in Ihrem Bereich für berechtigte Personen aktiviert.' },
    ],
    faq: [
      { q: 'Ist das Modul für andere Unternehmen sichtbar?', a: 'Nein. Die private Entwicklung ist Ihrer Organisation und den berechtigten Mitarbeitenden vorbehalten.' },
      { q: 'Was kostet eine Entwicklung?', a: 'Die Kosten hängen vom Umfang ab. Ein Gespräch klärt die Anfrage, danach erhalten Sie eine Offerte vor jeder Verpflichtung.' },
      { q: 'Ist eine Integration immer möglich?', a: 'Das hängt insbesondere von den Zugängen und Möglichkeiten der betroffenen Software ab. Die Machbarkeit wird vor der Bestätigung geprüft.' },
    ],
    formEyebrow: 'Ihre Anfrage',
    formPlain: 'Sprechen wir darüber,',
    formAccent: 'was Ihnen heute fehlt.',
    formText: 'Beschreiben Sie Ihren Bedarf in wenigen Zeilen. Wir melden uns, um den nächsten Schritt festzulegen.',
  },
  about: {
    seoTitle: 'Über Cantia: für wen, wie es funktioniert, Geschichte | Cantia',
    seoDescription: 'Cantia, die Schweizer Verwaltungssoftware für Unternehmen, die in Projekten arbeiten: für wen sie gemacht ist, wie sie funktioniert und wie sie auf der Baustelle entstand.',
    crumb: 'Über uns',
    eyebrow: 'Über uns',
    h1Plain: 'Jedes Projekt hat seinen roten Faden.',
    h1Accent: 'Cantia hält ihn von Anfang bis Ende.',
    lead: 'Offerten, Planung, Rapporte, Stunden, Rechnungen und Finanzen: Was zwischen Tabelle, Papier und Messenger verwaltet wurde, steckt in einem einzigen Werkzeug, gemacht für Schweizer Unternehmen, die in Projekten arbeiten.',
    forEyebrow: 'Für wen',
    forTitle: 'Unternehmen, die in Projekten arbeiten.',
    forText: 'Selbständige und KMU in der Schweiz, von der ersten Offerte bis zur Zahlung. Jede Branche behält ihre Begriffe: Baustelle, Einsatz, Mandat oder Projekt.',
    sectors: {
      batiment: 'Handwerker, Generalunternehmen und Bau-KMU: Offerten, Baustellen, Rapporte mit Fotos und QR-Rechnungen.',
      services: 'Reinigung, Hauswartung, Garagen, Umzüge: geplante Einsätze, Stunden und Fakturierung.',
      etudes: 'Ingenieure, Architekten, Geometer: Mandate, Stunden pro Projekt und Honorare.',
      creatifs: 'Agenturen, Studios und Events: Projekte, Team und Rentabilität jedes Mandats.',
    },
    sectorLink: 'Zur Branche',
    howEyebrow: 'So funktioniert es',
    howTitle: 'Ein roter Faden, von der Offerte bis zur Zahlung.',
    how: [
      'Die Offerte geht mit Ihrem Logo und Ihrem Preiskatalog raus. Der Kunde unterschreibt online.',
      'Die angenommene Offerte wird zum Projekt: Teamplanung, Dokumente und Aufgaben an einem Ort.',
      'Vor Ort erfasst jede Person Stunden und Rapporte auf dem Smartphone.',
      'Die QR-Rechnung übernimmt Offerte und ausgeführte Arbeiten. Zahlungen verfolgen Sie ohne Abschreiben.',
      'Ausgaben, Rentabilität jedes Projekts und kommende Liquidität, laufend aktuell.',
    ],
    storyEyebrow: 'Unsere Geschichte',
    storyTitle: 'Vom Baustellen-Tool zur Verwaltungssoftware.',
    storyText: 'Seit April 2026 entwickelt und im September offiziell gestartet, begann Cantia auf der Baustelle: eine Offerte, ein Team, ein Rapport. Jeder weitere Schritt kam von den Unternehmen, die Cantia nutzen.',
    story: [
      { when: 'April 2026', title: 'Der Beginn der Entwicklung', text: 'Erste Versionen von Cantia: Projekte, Baustellenrapporte, Offerten und Teamplanung.' },
      { when: 'Sommer 2026', title: 'Fakturieren in der Schweiz', text: 'QR-Rechnung, Liquiditätsplanung, Löhne und Verbindung zu Bexio.' },
      { when: 'September 2026', title: 'Der offizielle Start', text: 'Cantia ist öffentlich verfügbar, auf Französisch, Deutsch und Italienisch, mit dem Sprachassistenten.' },
      { when: 'Ende September 2026', title: 'Das Ökosystem', text: 'Automatisch erstellte Buchhaltung, Cantia Accounting für Treuhänder und das Programm Cantia Partners.' },
      { when: 'November 2026', title: 'Über den Bau hinaus', text: 'Cantia öffnet sich für Serviceunternehmen, Planungsbüros und Agenturen.' },
    ],
    ecoEyebrow: 'Das Cantia-Ökosystem',
    ecoTitle: 'Rund um Ihr Unternehmen.',
    ecoText: 'Ihre Treuhand und wer Cantia empfiehlt, haben ebenfalls ihren Bereich.',
    eco: [
      { label: 'Cantia Accounting', title: 'Die Verwaltung für Treuhänder.', text: 'Ein kostenloser Bereich, um die Buchhaltung der Mandanten zu begleiten: Belege, Importe, MWST, Abschluss und Unterschriften, aus den Daten ihres Cantia.', link: 'Accounting entdecken', href: 'https://accounting.cantia.ch/de' },
      { label: 'Cantia Partners', title: 'Das Partnerprogramm.', text: 'Treuhänder, Integratoren, Agenturen und Verbände empfehlen Cantia ihren Kunden. Eine Treuhand erhält während 12 Monaten 20 % des Abos jedes empfohlenen Kunden.', link: 'Das Programm entdecken', href: 'https://partners.cantia.ch/de' },
    ],
  },
  app: {
    seoTitle: "Baustellen-App: Cantia auf dem Handy | Cantia",
    seoDescription: "Fotos, Berichte, Stunden und Unterschrift des Kunden direkt von der Baustelle: Cantia läuft auf Handy, Tablet und Computer, ohne Installationspflicht.",
    crumb: 'Computer & Smartphone',
    eyebrow: 'Ihr Büro begleitet Sie',
    h1: 'Cantia auf Smartphone, Tablet und Computer: die App für die Baustellenverwaltung',
    h1Plain: 'Am richtigen Ort.',
    h1Accent: 'Wo auch immer Sie sind.',
    lead: 'Sehen Sie ein Dokument an, fügen Sie ein Foto hinzu oder erfassen Sie Ihre Stunden auf dem Smartphone. Zurück im Büro finden Sie das Projekt im selben Bereich.',
    open: 'Cantia öffnen',
    choose: 'Ein Abo wählen',
    tags: ['Web-App', 'Keine Installation nötig'],
    stepsEyebrow: 'Auf dem Smartphone starten',
    stepsPlain: 'Ihr Zugang,',
    stepsAccent: 'auf dem Startbildschirm.',
    stepsNote: 'Die Android-App befindet sich bei Google Play in der Testphase, die Version für den App Store ist in Entwicklung. Der vollständige Zugang erfolgt heute im Browser.',
    beta: {
      eyebrow: 'Android-App',
      plain: 'Testen Sie die App',
      accent: 'vor dem Start.',
      text: 'Die Cantia-App für Android befindet sich bei Google Play in der Testphase. Hinterlassen Sie die E-Mail-Adresse Ihres Google-Kontos: Wir nehmen Sie in die Liste der Testpersonen auf, und Google Play gibt Ihnen Zugang zur App.',
      points: [
        'Verwenden Sie die Adresse Ihres Google-Kontos, also jene Ihres Android-Handys.',
        'Wir nehmen die Anmeldungen von Hand auf, in der Regel innert weniger Tage.',
        'Ihre Rückmeldungen helfen uns, die öffentliche Version vorzubereiten.',
      ],
      emailLabel: 'E-Mail-Adresse des Google-Kontos',
      emailPlaceholder: 'vorname.name@gmail.com',
      nameLabel: 'Vor- und Nachname (freiwillig)',
      namePlaceholder: 'Anna Meier',
      submit: 'Für den Test anmelden',
      sending: 'Wird gesendet…',
      invalid: 'Geben Sie eine gültige E-Mail-Adresse ein.',
      error: 'Die Anmeldung hat nicht geklappt. Versuchen Sie es gleich nochmals oder schreiben Sie uns an info@cantia.ch.',
      doneTitle: 'Danke, Ihre Anmeldung ist gespeichert.',
      doneText: 'Wir nehmen Sie in die Liste der Testpersonen auf. Danach können Sie die App mit diesem Google-Konto über Google Play installieren.',
      privacy: 'Ihre Adresse dient nur dazu, Ihnen Zugang zum Android-Test zu geben. Sie wird weder veröffentlicht noch an Dritte weitergegeben, ausser an Google für den Testzugang.',
    },
    devicesPlain: 'Auf jedem Gerät.', devicesAccent: 'In drei Schritten.', spacesPlain: 'Drei Bereiche.', spacesAccent: 'Ein Ökosystem.',
    steps: [
      { title: 'Cantia öffnen.', text: 'Öffnen Sie app.cantia.ch im Browser Ihres Smartphones und melden Sie sich an.' },
      { title: 'Verknüpfung hinzufügen.', text: 'Auf Android über das Menü des Browsers. Auf dem iPhone über das Teilen-Menü von Safari und «Zum Home-Bildschirm».' },
      { title: 'Projekte wiederfinden.', text: 'Über die Verknüpfung erreichen Sie Cantia und die für Ihr Konto freigegebenen Module.' },
    ],
    mobileEyebrow: "Auf der Baustelle",
    mobilePlain: "Was das Team",
    mobileAccent: "auf dem Handy erledigt.",
    mobileText: "Dieselben Daten wie im Büro, mit Ansichten für eine Hand und einen Handybildschirm.",
    mobile: [
      { icon: "camera", title: "Baustellenbericht", text: "Notizen diktieren oder Fotos machen: Cantia macht daraus einen PDF-Bericht für den Kunden." },
      { icon: "edit-3", title: "Unterzeichnete Zusatzarbeiten", text: "Unvorhergesehene Arbeit beziffern und den Kunden auf dem Handy unterschreiben lassen, bevor sie ausgeführt wird." },
      { icon: "clock", title: "Stunden und Spesen", text: "Jede Person erfasst Stunden und Spesen auf der richtigen Baustelle, ohne Papierzettel." },
      { icon: "calendar", title: "Teamplanung", text: "Alle sehen ihre Termine und Baustellen der Woche." },
      { icon: "file-text", title: "Offerten und Rechnungen", text: "Eine Offerte ansehen, eine Rechnung prüfen oder eine Mahnung senden, zwischen zwei Terminen." },
      { icon: "folder", title: "Baustellendokumente", text: "Pläne, Fotos und Dokumente bleiben bei der Baustelle, auch auf dem Handy." },
    ],
    faqEyebrow: "Häufige Fragen",
    faqTitle: "Cantia auf dem Handy.",
    faq: [
      { q: "Muss man eine App herunterladen, um Cantia auf dem Handy zu nutzen?", a: "Nein. Cantia öffnet sich im Browser des Handys (Safari, Chrome). Sie können Cantia in drei Schritten zum Startbildschirm hinzufügen und wie eine App öffnen." },
      { q: "Funktioniert Cantia auf iPhone und Android?", a: "Ja, auf iPhone, Android, Tablet und Computer, mit demselben Konto und denselben Daten." },
      { q: "Haben Mitarbeitende auf dem Handy Zugriff auf alles?", a: "Nein. Jedes Teammitglied hat eine Rolle: Der Administrator legt fest, wer die Finanzen sieht, Baustellen erstellt, Offerten oder die Planung verwaltet." },
      { q: "Kann der Kunde auf meinem Handy unterschreiben?", a: "Ja. Eine Offerte oder Zusatzarbeiten können direkt auf dem Bildschirm unterschrieben werden, auf der Baustelle. Datum und Uhrzeit der Unterschrift stehen auf dem PDF." },
      { q: "Gibt es eine App im App Store oder bei Google Play?", a: "Die Android-App befindet sich bei Google Play in der Testphase: Sie können sich auf dieser Seite als Testperson anmelden. Die Version für den App Store ist in Entwicklung. Heute bietet der Zugang über den Browser alle Funktionen." },
    ],
  },
  resources: {
    seoTitle: 'Cantia entdecken: Hilfe, Anleitungen und Ressourcen | Cantia',
    seoDescription: 'Hilfecenter, mobiler Zugang, Cantia-Bereiche, Blog, kostenlose Rechner und direkter Kontakt: alle Ressourcen für den Einstieg in Cantia.',
    crumb: 'Ressourcen',
    eyebrow: 'Die richtigen Anhaltspunkte',
    h1Plain: 'Entdecken.',
    h1Accent: 'Verstehen. Vorankommen.',
    lead: 'Entdecken Sie die Einsätze, finden Sie Hilfe und tauschen Sie sich direkt mit Cantia aus, um Ihren Start vorzubereiten.',
    items: [
      { title: 'Hilfecenter.', text: 'Anleitungen und Erklärungen zu Offerten, Projekten, Rechnungen und Teamarbeit.', link: 'Hilfe ansehen', href: 'aide' },
      { title: 'Ihr mobiler Zugang.', text: 'Die Web-App verstehen und Cantia zum Startbildschirm Ihres Smartphones hinzufügen.', link: 'Cantia auf dem Smartphone', href: 'telechargement' },
      { title: 'Über Cantia.', text: 'Für wen, wie es funktioniert, die Geschichte von Cantia und sein Ökosystem.', link: 'Seite lesen', href: 'a-propos' },
      { title: 'Der Cantia-Blog.', text: 'Artikel von Cantia rund um Führung und Organisation von Unternehmen.', link: 'Artikel lesen', href: 'blog' },
      { title: 'Kostenlose Rechner.', text: 'Rechner für Lohn, Stundensatz, MWST und Marge, kostenlos.', link: 'Rechner öffnen', href: 'outils' },
      { title: 'Firma gründen.', text: 'Die Schritte für den Start in der Schweiz, alle Branchen: Rechtsform, AHV, MWST, Versicherungen, erste Offerten und Rechnungen.', link: 'Die Schritte ansehen', href: 'creer-entreprise' },
      { title: 'Direkter Kontakt.', text: 'Eine Frage zu einem Einsatz, einem Abo oder einem besonderen Bedarf? Kontaktieren Sie das Team.', link: 'Cantia kontaktieren', href: 'contact' },
    ],
  },
  contact: {
    seoTitle: 'Kontakt: sprechen wir über Ihren Alltag | Cantia',
    seoDescription: 'Eine Frage zu Cantia, ein Branchenbedarf oder eine spezifische Entwicklung? Schreiben Sie an info@cantia.ch oder rufen Sie +41 78 450 14 57 an.',
    crumb: 'Kontakt',
    eyebrow: 'Ein direkter Kontakt',
    h1Plain: 'Sprechen wir über',
    h1Accent: 'Ihren Alltag.',
    lead: 'Eine Frage zu Cantia, ein Branchenbedarf oder ein spezifisches Entwicklungsprojekt? Erklären Sie Ihre Abläufe und was Sie vereinfachen möchten.',
    cards: [
      { title: 'Per E-Mail.', text: 'Stellen Sie Ihr Unternehmen, Ihren Bedarf und Ihre bestehenden Tools vor. So können wir eine passende Antwort vorbereiten.', value: 'info@cantia.ch', href: 'mailto:info@cantia.ch' },
      { title: 'Per Telefon.', text: 'Ein Gespräch, um Ihre Organisation, die passenden Module und die nächsten Schritte zu klären.', value: '+41 78 450 14 57', href: 'tel:+41784501457' },
    ],
    formEyebrow: 'Über die Website schreiben',
    formTitle: 'Ihre Nachricht.',
    calloutStrong: 'Sie haben bereits ein Konto?',
    callout: 'Das Hilfecenter enthält die Anleitungen.',
    calloutLink: 'Zur Hilfe',
  },
};

const it: InnerCopy = {
  metiers: {
    seoTitle: 'Il vostro mestiere: un software che parla come voi | Cantia',
    seoDescription: 'Cantiere, progetto, mandato o dossier: Cantia adatta il vocabolario alla vostra attività. Edilizia, servizi, studi tecnici, agenzie: trovate il vostro uso.',
    crumb: 'Il vostro mestiere',
    eyebrow: 'Nato nei cantieri. Aperto ai vostri progetti.',
    h1Plain: 'Lo chiamate',
    h1Accent: 'come lavorate.',
    lead: 'Cantiere, progetto, mandato o dossier: Cantia adatta il vocabolario alla vostra attività, fino ai rapporti PDF. Il filo resta lo stesso: un cliente, un’offerta, un team, un lavoro da svolgere.',
    sectors: [
      { key: 'batiment', label: 'Edilizia e artigianato', eyebrow: 'Dal preventivo al cantiere', title: 'Ogni cantiere conserva la sua storia.', desc: 'Per le imprese di costruzione, di ristrutturazione e gli artigiani. Offerte, piani, foto e ore restano legati allo stesso cantiere.', word: 'Cantiere', items: ['Catalogo delle prestazioni e modelli di preventivo', 'Piani, foto e rapporti di cantiere', 'Ore e prestazioni supplementari da seguire'], link: 'signer' },
      { key: 'services', label: 'Servizi e manutenzione', eyebrow: 'Dal cliente all’intervento', title: 'Il seguito resta con ogni intervento.', desc: 'Per giardinaggio, pulizie e attività di servizio. Ritrovate le informazioni del dossier, il lavoro del team e la fatturazione.', word: 'Dossier', items: ['Clienti e documenti raccolti per dossier', 'Pianificazione condivisa e ore del team', 'Preventivi, fatture e seguito dei versamenti'], link: 'organiser' },
      { key: 'etudes', label: 'Studi tecnici', eyebrow: 'Dal mandato al seguito', title: 'Un quadro comune per i vostri mandati.', desc: 'Per studi tecnici e architetti che organizzano l’attività per mandato. Riunite documenti, scambi, tempo impiegato ed elementi finanziari.', word: 'Mandato', items: ['Documenti e scambi nello stesso mandato', 'Tempo dedicato da ogni membro del team', 'Spese e redditività da seguire'], link: 'piloter' },
      { key: 'creatifs', label: 'Agenzie ed eventi', eyebrow: 'Dall’offerta alla consegna', title: 'Il progetto collega tutto il team.', desc: 'Per agenzie, studi creativi e aziende di eventi. Collegate proposta commerciale, risorse impiegate e fatturazione del progetto.', word: 'Progetto', items: ['Offerte personalizzate e firma del cliente', 'Pianificazione e documenti comuni al team', 'Acconti e seguito della fatturazione'], link: 'signer' },
    ],
    words: ['Cantiere', 'Progetto', 'Mandato', 'Dossier'],
    sectorLinks: { signer: 'Scoprire i preventivi', organiser: 'Scoprire i progetti', collaborer: 'Scoprire il lavoro in team', facturer: 'Scoprire la fatturazione', piloter: 'Scoprire la gestione' },
    proof: 'Esempi di organizzazione con i moduli esistenti. Le funzionalità incluse dipendono dal piano.',
    tradesEyebrow: 'I mestieri dell’edilizia',
    tradesTitle: 'Una pagina per il vostro mestiere.',
    tradesText: 'Per ogni mestiere: le situazioni quotidiane, l’uso di Cantia e le domande frequenti.',
    splitEyebrow: 'Il vostro modo di lavorare',
    splitPlain: 'Le vostre prestazioni.',
    splitAccent: 'La vostra identità.',
    splitText: 'I vostri prezzi, i modelli di documento e gli accessi del team accompagnano la vostra organizzazione. E quando un’esigenza esce dal quadro, possiamo studiare un modulo privato.',
    splitLink: 'Scoprire il su misura',
    calloutStrong: 'Lavorate per progetti?',
    callout: 'Iniziate dagli usi che vi riguardano. Un’azienda può aver bisogno di preventivi e fatture, poi aggiungere la pianificazione o il seguito finanziario secondo il piano.',
  },
  surMesure: {
    seoTitle: 'Sviluppo su misura: un modulo privato in Cantia | Cantia',
    seoDescription: 'Un calcolo di mestiere, un circuito di convalida, un collegamento a uno strumento esistente: Cantia studia uno sviluppo privato, integrato nel vostro spazio e riservato alla vostra azienda.',
    crumb: 'Su misura',
    eyebrow: 'La vostra organizzazione ha le sue particolarità',
    h1Plain: 'Il vostro modo di fare.',
    h1Accent: 'Fino nel software.',
    lead: 'Un calcolo di mestiere, un circuito di convalida, un collegamento a uno strumento esistente. Possiamo studiare uno sviluppo privato, integrato nel vostro spazio Cantia.',
    cta: 'Parlare della mia esigenza',
    existing: 'Vedere i moduli esistenti',
    paper: { tag: 'IL VOSTRO SPAZIO CANTIA', title: 'Il vostro modulo privato.', sub: 'Uno sviluppo riservato alla vostra azienda.', lines: ['Le vostre fasi e convalide', 'I vostri calcoli di mestiere', 'I collaboratori autorizzati'], caption: 'ESEMPIO DI PRINCIPIO · PERIMETRO DA DEFINIRE INSIEME' },
    cardsEyebrow: 'Risposte mirate',
    cardsPlain: 'Lo strumento giusto,',
    cardsAccent: 'nel vostro ambiente.',
    cardsNote: 'Ogni richiesta inizia con uno scambio. A volte basta un modulo esistente.',
    cards: [
      { title: 'Un modulo di mestiere.', text: 'Una schermata, un calcolo o un seguito specifico per la vostra attività, attivato per la vostra azienda.' },
      { title: 'Un percorso adattato.', text: 'Le vostre fasi, gli stati e le convalide studiati per riflettere la vostra organizzazione.' },
      { title: 'Un collegamento utile.', text: 'Un legame con uno strumento esistente, dopo la verifica delle possibilità tecniche e degli accessi.' },
    ],
    steps: [
      { title: 'Partiamo dall’esigenza.', text: 'Descrivete il vostro funzionamento, le informazioni usate e ciò che vi rallenta.' },
      { title: 'Definiamo il perimetro.', text: 'Soluzione, condizioni e costo sono precisati in un preventivo prima di ogni sviluppo.' },
      { title: 'Il modulo entra in Cantia.', text: 'Una volta sviluppato, è attivato nel vostro spazio per le persone autorizzate.' },
    ],
    faq: [
      { q: 'Il modulo è visibile alle altre aziende?', a: 'No. Lo sviluppo privato è riservato alla vostra organizzazione e ai collaboratori autorizzati.' },
      { q: 'Quanto costa uno sviluppo?', a: 'Il costo dipende dal perimetro. Uno scambio permette di inquadrare la richiesta, poi viene proposto un preventivo prima di ogni impegno.' },
      { q: 'Un’integrazione è sempre possibile?', a: 'Dipende in particolare dagli accessi e dai mezzi offerti dal software in questione. La fattibilità è studiata prima di confermare lo sviluppo.' },
    ],
    formEyebrow: 'La vostra richiesta',
    formPlain: 'Parliamo di ciò che',
    formAccent: 'vi manca oggi.',
    formText: 'Descrivete la vostra esigenza in poche righe. Vi ricontattiamo per definire il passo successivo.',
  },
  about: {
    seoTitle: 'Chi siamo: per chi è Cantia, come funziona, la storia | Cantia',
    seoDescription: 'Cantia, il software svizzero di gestione per le aziende che lavorano per progetti: per chi è fatto, come funziona e come è nato sui cantieri.',
    crumb: 'Chi siamo',
    eyebrow: 'Chi siamo',
    h1Plain: 'Ogni progetto ha il suo filo.',
    h1Accent: 'Cantia lo tiene dall’inizio alla fine.',
    lead: 'Preventivi, pianificazione, rapporti, ore, fatture e finanze: ciò che si gestiva tra un foglio di calcolo, carte e una chat sta in un solo strumento, pensato per le aziende svizzere che lavorano per progetti.',
    forEyebrow: 'Per chi',
    forTitle: 'Le aziende che lavorano per progetti.',
    forText: 'Indipendenti e PMI in Svizzera, dal primo preventivo al pagamento. Ogni settore mantiene il suo vocabolario: cantiere, intervento, mandato o progetto.',
    sectors: {
      batiment: 'Artigiani, imprese generali e PMI edili: preventivi, cantieri, rapporti con foto e fatture QR.',
      services: 'Pulizie, portineria, garage, traslochi: interventi pianificati, ore e fatturazione.',
      etudes: 'Ingegneri, architetti, geometri: mandati, ore per progetto e onorari.',
      creatifs: 'Agenzie, studi ed eventi: progetti, team e redditività di ogni mandato.',
    },
    sectorLink: 'Vedere il settore',
    howEyebrow: 'Come funziona',
    howTitle: 'Un solo filo, dal preventivo al pagamento.',
    how: [
      'Il preventivo parte con il vostro logo e il vostro catalogo prezzi. Il cliente lo firma online.',
      'Il preventivo accettato diventa un progetto: pianificazione del team, documenti e compiti nello stesso posto.',
      'Sul posto, ognuno registra ore e rapporti dal telefono.',
      'La fattura QR riprende il preventivo e i lavori svolti. I pagamenti si seguono senza ricopiare.',
      'Spese, redditività di ogni progetto e liquidità futura, sempre aggiornate.',
    ],
    storyEyebrow: 'La nostra storia',
    storyTitle: 'Da strumento di cantiere a software di gestione.',
    storyText: 'Sviluppato da aprile 2026 e lanciato ufficialmente a settembre, Cantia è iniziato dal cantiere: un preventivo, un team, un rapporto. Ogni passo successivo è venuto dalle aziende che lo usano.',
    story: [
      { when: 'Aprile 2026', title: 'L’inizio dello sviluppo', text: 'Prime versioni di Cantia: progetti, rapporti di cantiere, preventivi e pianificazione del team.' },
      { when: 'Estate 2026', title: 'Fatturare in Svizzera', text: 'Fattura QR, liquidità prevista, salari e collegamento a Bexio.' },
      { when: 'Settembre 2026', title: 'Il lancio ufficiale', text: 'Cantia apre al pubblico, in francese, tedesco e italiano, con l’assistente vocale.' },
      { when: 'Fine settembre 2026', title: 'L’ecosistema', text: 'Contabilità generata automaticamente, Cantia Accounting per le fiduciarie e il programma Cantia Partners.' },
      { when: 'Novembre 2026', title: 'Oltre l’edilizia', text: 'Cantia si apre alle aziende di servizi, agli studi tecnici e alle agenzie.' },
    ],
    ecoEyebrow: 'L’ecosistema Cantia',
    ecoTitle: 'Attorno alla vostra azienda.',
    ecoText: 'La vostra fiduciaria e chi vi raccomanda Cantia hanno anch’essi il loro spazio.',
    eco: [
      { label: 'Cantia Accounting', title: 'La gestione delle fiduciarie.', text: 'Uno spazio gratuito per seguire la contabilità dei mandanti: giustificativi, importazioni, IVA, chiusura e firme, a partire dai dati del loro Cantia.', link: 'Scoprire Accounting', href: 'https://accounting.cantia.ch/it' },
      { label: 'Cantia Partners', title: 'Il programma partner.', text: 'Fiduciarie, integratori, agenzie e associazioni raccomandano Cantia ai loro clienti. Una fiduciaria riceve il 20 % dell’abbonamento di ogni cliente raccomandato per 12 mesi.', link: 'Scoprire il programma', href: 'https://partners.cantia.ch/it' },
    ],
  },
  app: {
    seoTitle: "App per il cantiere: Cantia sul telefono | Cantia",
    seoDescription: "Foto, rapporti, ore e firma del cliente direttamente dal cantiere: Cantia funziona su telefono, tablet e computer, senza installazione obbligatoria.",
    crumb: 'Computer e telefono',
    eyebrow: 'Il vostro ufficio vi segue',
    h1: 'Cantia su telefono, tablet e computer: l’app per la gestione dei cantieri',
    h1Plain: 'Al vostro posto.',
    h1Accent: 'Ovunque siate.',
    lead: 'Consultate un documento, aggiungete una foto o registrate le ore dal telefono. Ritrovate il progetto nello stesso spazio quando tornate in ufficio.',
    open: 'Aprire Cantia',
    choose: 'Scegliere un piano',
    tags: ['Applicazione web', 'Senza installazione obbligatoria'],
    stepsEyebrow: 'Iniziare dal telefono',
    stepsPlain: 'Il vostro accesso,',
    stepsAccent: 'sulla schermata iniziale.',
    stepsNote: 'L’app Android è in fase di test su Google Play e la versione App Store è in sviluppo. Oggi l’accesso completo avviene dal browser.',
    beta: {
      eyebrow: 'App Android',
      plain: 'Provi l’app',
      accent: 'prima del lancio.',
      text: 'L’app Cantia per Android è in fase di test su Google Play. Lasci l’indirizzo e-mail del suo account Google: la aggiungiamo all’elenco dei tester e Google Play le dà accesso all’app.',
      points: [
        'Usi l’indirizzo del suo account Google, quello del suo telefono Android.',
        'Aggiungiamo le iscrizioni a mano, di solito entro pochi giorni.',
        'I suoi riscontri ci aiutano a preparare l’uscita pubblica dell’app.',
      ],
      emailLabel: 'Indirizzo e-mail dell’account Google',
      emailPlaceholder: 'nome.cognome@gmail.com',
      nameLabel: 'Nome e cognome (facoltativo)',
      namePlaceholder: 'Giulia Bernasconi',
      submit: 'Iscrivermi al test',
      sending: 'Invio…',
      invalid: 'Inserisca un indirizzo e-mail valido.',
      error: 'L’iscrizione non è andata a buon fine. Riprovi tra un momento o ci scriva a info@cantia.ch.',
      doneTitle: 'Grazie, la sua iscrizione è registrata.',
      doneText: 'La aggiungiamo all’elenco dei tester. Potrà poi installare l’app da Google Play con questo account Google.',
      privacy: 'Il suo indirizzo serve solo a darle accesso al test Android. Non viene pubblicato né trasmesso a terzi, salvo a Google per l’accesso al test.',
    },
    devicesPlain: 'Su ogni dispositivo.', devicesAccent: 'In tre gesti.', spacesPlain: 'Tre spazi.', spacesAccent: 'Un solo ecosistema.',
    steps: [
      { title: 'Aprite Cantia.', text: 'Andate su app.cantia.ch dal browser del telefono e accedete al vostro account.' },
      { title: 'Aggiungete una scorciatoia.', text: 'Su Android, dal menu del browser. Su iPhone, dal menu di condivisione di Safari, poi «Aggiungi alla schermata Home».' },
      { title: 'Ritrovate i progetti.', text: 'Usate la scorciatoia per accedere a Cantia e ai moduli autorizzati per il vostro account.' },
    ],
    mobileEyebrow: "In cantiere",
    mobilePlain: "Ciò che la squadra fa",
    mobileAccent: "dal telefono.",
    mobileText: "Gli stessi dati dell’ufficio, con schermate pensate per una mano e lo schermo di un telefono.",
    mobile: [
      { icon: "camera", title: "Rapporto di cantiere", text: "Detti le note o scatti delle foto: Cantia le impagina in un rapporto PDF pronto da inviare al cliente." },
      { icon: "edit-3", title: "Lavori in più firmati", text: "Quantifichi il lavoro imprevisto e lo faccia firmare al cliente sul telefono, prima di eseguirlo." },
      { icon: "clock", title: "Ore e spese", text: "Ogni persona registra ore e spese sul cantiere giusto, senza fogli di carta." },
      { icon: "calendar", title: "Pianificazione della squadra", text: "Ognuno vede i propri appuntamenti e cantieri della settimana." },
      { icon: "file-text", title: "Preventivi e fatture", text: "Consulti un preventivo, controlli una fattura o invii un sollecito tra due appuntamenti." },
      { icon: "folder", title: "Documenti del cantiere", text: "Piani, foto e documenti restano collegati al cantiere, accessibili dal telefono." },
    ],
    faqEyebrow: "Domande frequenti",
    faqTitle: "Cantia sul telefono.",
    faq: [
      { q: "Bisogna scaricare un’app per usare Cantia sul telefono?", a: "No. Cantia si apre nel browser del telefono (Safari, Chrome). Può aggiungerla alla schermata Home e aprirla come un’app, in tre passaggi." },
      { q: "Cantia funziona su iPhone e Android?", a: "Sì, su iPhone, Android, tablet e computer, con lo stesso account e gli stessi dati." },
      { q: "I dipendenti hanno accesso a tutto dal telefono?", a: "No. Ogni membro della squadra ha un ruolo: l’amministratore sceglie chi può vedere le finanze, creare cantieri, gestire preventivi o la pianificazione." },
      { q: "Il cliente può firmare sul mio telefono?", a: "Sì. Un preventivo o dei lavori in più possono essere firmati direttamente sullo schermo, in cantiere. Data e ora della firma figurano sul PDF." },
      { q: "Esiste un’app nell’App Store o su Google Play?", a: "L’app Android è in fase di test su Google Play: può iscriversi come tester in questa pagina. La versione App Store è in sviluppo. Oggi l’accesso dal browser offre tutte le funzioni." },
    ],
  },
  resources: {
    seoTitle: 'Scoprire Cantia: aiuto, guide e risorse | Cantia',
    seoDescription: 'Centro assistenza, accesso mobile, spazi Cantia, blog, calcolatori gratuiti e contatto diretto: tutte le risorse per iniziare con Cantia.',
    crumb: 'Risorse',
    eyebrow: 'I punti di riferimento',
    h1Plain: 'Scoprire.',
    h1Accent: 'Capire. Avanzare.',
    lead: 'Esplorate gli usi, ritrovate l’aiuto e parlate direttamente con Cantia per preparare l’avvio.',
    items: [
      { title: 'Centro assistenza.', text: 'Guide e spiegazioni per preventivi, progetti, fatturazione e lavoro in team.', link: 'Consultare l’aiuto', href: 'aide' },
      { title: 'Il vostro accesso mobile.', text: 'Capire l’applicazione web e aggiungere Cantia alla schermata iniziale del telefono.', link: 'Usare Cantia sul telefono', href: 'telechargement' },
      { title: 'Chi siamo.', text: 'Per chi, come funziona, la storia di Cantia e il suo ecosistema.', link: 'Leggere la pagina', href: 'a-propos' },
      { title: 'Il blog Cantia.', text: 'Gli articoli di Cantia sulla gestione e l’organizzazione delle aziende.', link: 'Leggere gli articoli', href: 'blog' },
      { title: 'Calcolatori gratuiti.', text: 'Calcolatori di salario, tariffa oraria, IVA e margine, gratuiti.', link: 'Aprire i calcolatori', href: 'outils' },
      { title: 'Aprire un’azienda.', text: 'I passi per iniziare in Svizzera, in ogni settore: forma giuridica, AVS, IVA, assicurazioni, primi preventivi e fatture.', link: 'Vedere i passi', href: 'creer-entreprise' },
      { title: 'Un contatto diretto.', text: 'Una domanda su un uso, un piano o un’esigenza particolare? Contattate il team.', link: 'Contattare Cantia', href: 'contact' },
    ],
  },
  contact: {
    seoTitle: 'Contatto: parliamo del vostro quotidiano | Cantia',
    seoDescription: 'Una domanda su Cantia, un’esigenza di mestiere o uno sviluppo specifico? Scrivete a info@cantia.ch o chiamate il +41 78 450 14 57.',
    crumb: 'Contatto',
    eyebrow: 'Un contatto diretto',
    h1Plain: 'Parliamo del',
    h1Accent: 'vostro quotidiano.',
    lead: 'Una domanda su Cantia, un’esigenza di mestiere o un progetto di sviluppo specifico? Spiegate il vostro funzionamento e ciò che volete semplificare.',
    cards: [
      { title: 'Per e-mail.', text: 'Presentate la vostra azienda, l’esigenza e gli strumenti che usate già. Così potremo preparare una risposta adatta.', value: 'info@cantia.ch', href: 'mailto:info@cantia.ch' },
      { title: 'Per telefono.', text: 'Uno scambio per capire la vostra organizzazione, i moduli che vi riguardano e i prossimi passi.', value: '+41 78 450 14 57', href: 'tel:+41784501457' },
    ],
    formEyebrow: 'Scrivere dal sito',
    formTitle: 'Il vostro messaggio.',
    calloutStrong: 'Avete già un account?',
    callout: 'Il centro assistenza contiene le guide d’uso.',
    calloutLink: 'Accedere all’aiuto',
  },
};

export const INNER_COPY: Record<SiteLocale, InnerCopy> = { fr, de, it };
