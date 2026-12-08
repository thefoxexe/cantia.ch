// cantia.ch/mise-en-route (and /de, /it): the two one-time setup services
// (docs/mise-en-route.md). Prices here are display only; the real price is
// computed by the setup-order edge function at payment time.

type Locale = 'fr' | 'de' | 'it';

export interface SetupOfferCopy {
  seoTitle: string;
  seoDescription: string;
  crumb: string;
  eyebrow: string;
  h1Plain: string;
  h1Accent: string;
  lead: string;
  ctaSignup: string;
  ctaLogin: string;
  selfService: string;
  offersEyebrow: string;
  offersPlain: string;
  offersAccent: string;
  offersNote: string;
  oneTime: string;
  offers: { name: string; price: string; priceNote: string; lines: string[] }[];
  excluded: string;
  stepsEyebrow: string;
  stepsTitle: string;
  steps: { title: string; text: string }[];
  faqEyebrow: string;
  faqTitle: string;
  faq: { q: string; a: string }[];
}

const fr: SetupOfferCopy = {
  seoTitle: 'Mise en route : on configure Cantia pour vous | Cantia',
  seoDescription:
    'Envoyez vos fichiers, nous configurons Cantia et importons clients, fournisseurs et catalogue. Dès CHF 149, paiement unique, prêt en 3 à 10 jours ouvrés.',
  crumb: 'Mise en route',
  eyebrow: 'Mise en route',
  h1Plain: 'Vous nous envoyez vos fichiers,',
  h1Accent: 'on s’occupe du reste.',
  lead: 'Clients, catalogue, équipe et modèles de documents prêts en quelques jours, sans rendez-vous. Tout se passe par écrit, depuis votre compte Cantia.',
  ctaSignup: 'Créer mon compte',
  ctaLogin: 'J’ai déjà un compte',
  selfService: 'Cantia se configure aussi seul en une dizaine de minutes : la mise en route n’est jamais obligatoire.',
  offersEyebrow: 'Deux formules',
  offersPlain: 'Une seule fois,',
  offersAccent: 'sans abonnement en plus.',
  offersNote: 'Prix finaux, sans TVA ajoutée. La mise en route se commande depuis votre compte, pendant l’essai ou après.',
  oneTime: 'paiement unique',
  offers: [
    {
      name: 'Démarrage',
      price: 'CHF 149',
      priceNote: 'CHF 99 avec un abonnement annuel',
      lines: ['Configuration de l’entreprise, logo et couleurs', 'Modèles de devis et de factures vérifiés', 'Import de vos clients, jusqu’à 500', 'Prête en 3 jours ouvrés', 'Suivi par écrit pendant 7 jours'],
    },
    {
      name: 'Clé en main',
      price: 'CHF 499',
      priceNote: 'Prix de lancement jusqu’au 31 décembre 2027, ensuite CHF 590',
      lines: ['Tout ce que comprend Démarrage', 'Clients (jusqu’à 2 000), fournisseurs (300) et catalogue (1 000 lignes)', 'Équipe et rôles, jusqu’à 15 personnes', 'Reprise des devis et factures en cours', 'Prête en 10 jours ouvrés, suivi par écrit pendant 30 jours'],
    },
  ],
  excluded:
    'Non compris : les salaires (taux de cotisation, barèmes) et la comptabilité (plan comptable). Vos collaborateurs sont préparés, les taux se règlent avec vous ou votre fiduciaire.',
  stepsEyebrow: 'Comment ça se passe',
  stepsTitle: 'Quatre étapes, aucun rendez-vous.',
  steps: [
    { title: 'Vous choisissez', text: 'Dans votre compte, sous Compte › Mise en route. Paiement unique par carte, Apple Pay ou Google Pay.' },
    { title: 'Vous envoyez vos fichiers', text: 'Un court formulaire et vos fichiers tels quels : Excel, CSV, PDF ou export d’un autre logiciel.' },
    { title: 'Nous configurons', text: 'Réglages, documents et imports. Vous suivez l’avancement depuis votre compte.' },
    { title: 'Votre Cantia est prêt', text: 'Un e-mail vous prévient, avec le récapitulatif de ce qui a été fait.' },
  ],
  faqEyebrow: 'Questions',
  faqTitle: 'Ce qu’on nous demande',
  faq: [
    { q: 'Faut-il d’abord prendre un abonnement ?', a: 'Non. La mise en route se commande pendant l’essai gratuit ou après. Avec un abonnement annuel, Démarrage coûte CHF 99 au lieu de CHF 149.' },
    { q: 'Mes fichiers doivent-ils être propres ?', a: 'Non, envoyez-les tels quels. Un fichier par type de données (clients, fournisseurs, catalogue) dans un format courant suffit. Au-delà des volumes prévus, nous vous proposons un supplément avant de commencer.' },
    { q: 'Allez-vous me demander mes mots de passe ?', a: 'Jamais. Vous déposez vos fichiers dans votre compte Cantia, et nous travaillons depuis notre propre accès.' },
    { q: 'Et si je change d’avis ?', a: 'Remboursement intégral tant que nous n’avons pas commencé, c’est-à-dire avant l’envoi de vos informations. Ensuite, les corrections sont comprises dans le suivi.' },
    { q: 'Les salaires sont-ils configurés ?', a: 'Vos collaborateurs sont créés, mais les taux de cotisation et le plan comptable se règlent avec vous ou votre fiduciaire : une erreur à cet endroit coûte trop cher pour être devinée.' },
  ],
};

const de: SetupOfferCopy = {
  seoTitle: 'Einrichtung: Wir richten Cantia für Sie ein | Cantia',
  seoDescription:
    'Sie senden Ihre Dateien, wir richten Cantia ein und importieren Kunden, Lieferanten und Katalog. Ab CHF 149 einmalig, bereit in 3 bis 10 Arbeitstagen.',
  crumb: 'Einrichtung',
  eyebrow: 'Einrichtung',
  h1Plain: 'Sie senden uns Ihre Dateien,',
  h1Accent: 'wir erledigen den Rest.',
  lead: 'Kunden, Katalog, Team und Dokumentvorlagen in wenigen Tagen bereit, ohne Termin. Alles läuft schriftlich, aus Ihrem Cantia-Konto.',
  ctaSignup: 'Konto erstellen',
  ctaLogin: 'Ich habe schon ein Konto',
  selfService: 'Cantia lässt sich auch selbst in rund zehn Minuten einrichten: Die Einrichtung ist nie Pflicht.',
  offersEyebrow: 'Zwei Angebote',
  offersPlain: 'Einmalig,',
  offersAccent: 'ohne zusätzliches Abo.',
  offersNote: 'Endpreise, ohne zusätzliche MWST. Die Einrichtung bestellen Sie in Ihrem Konto, während der Testphase oder danach.',
  oneTime: 'einmalige Zahlung',
  offers: [
    {
      name: 'Start',
      price: 'CHF 149',
      priceNote: 'CHF 99 mit einem Jahresabo',
      lines: ['Einrichtung des Unternehmens, Logo und Farben', 'Geprüfte Offert- und Rechnungsvorlagen', 'Import Ihrer Kunden, bis 500', 'Bereit in 3 Arbeitstagen', 'Schriftliche Begleitung während 7 Tagen'],
    },
    {
      name: 'Rundum',
      price: 'CHF 499',
      priceNote: 'Einführungspreis bis 31. Dezember 2027, danach CHF 590',
      lines: ['Alles aus Start', 'Kunden (bis 2000), Lieferanten (300) und Katalog (1000 Zeilen)', 'Team und Rollen, bis 15 Personen', 'Übernahme laufender Offerten und Rechnungen', 'Bereit in 10 Arbeitstagen, schriftliche Begleitung während 30 Tagen'],
    },
  ],
  excluded:
    'Nicht inbegriffen: Löhne (Beitragssätze, Tarife) und Buchhaltung (Kontenplan). Ihre Mitarbeitenden werden vorbereitet, die Sätze legen Sie oder Ihr Treuhänder fest.',
  stepsEyebrow: 'So läuft es',
  stepsTitle: 'Vier Schritte, kein Termin.',
  steps: [
    { title: 'Sie wählen', text: 'In Ihrem Konto unter Konto › Einrichtung. Einmalige Zahlung per Karte, Apple Pay oder Google Pay.' },
    { title: 'Sie senden Ihre Dateien', text: 'Ein kurzes Formular und Ihre Dateien, so wie sie sind: Excel, CSV, PDF oder Export aus einer anderen Software.' },
    { title: 'Wir richten ein', text: 'Einstellungen, Dokumente und Importe. Den Fortschritt sehen Sie in Ihrem Konto.' },
    { title: 'Ihr Cantia ist bereit', text: 'Eine E-Mail informiert Sie, mit der Übersicht über das Erledigte.' },
  ],
  faqEyebrow: 'Fragen',
  faqTitle: 'Was uns gefragt wird',
  faq: [
    { q: 'Muss ich zuerst ein Abo abschliessen?', a: 'Nein. Die Einrichtung können Sie während der Gratis-Testphase oder danach bestellen. Mit einem Jahresabo kostet Start CHF 99 statt CHF 149.' },
    { q: 'Müssen meine Dateien sauber sein?', a: 'Nein, senden Sie sie so, wie sie sind. Eine Datei pro Datenart (Kunden, Lieferanten, Katalog) in einem gängigen Format genügt. Über den vorgesehenen Mengen schlagen wir Ihnen vor Beginn einen Zuschlag vor.' },
    { q: 'Fragen Sie nach meinen Passwörtern?', a: 'Nie. Sie laden Ihre Dateien in Ihr Cantia-Konto hoch, und wir arbeiten mit unserem eigenen Zugang.' },
    { q: 'Und wenn ich es mir anders überlege?', a: 'Volle Rückerstattung, solange wir nicht begonnen haben, also bevor Sie Ihre Angaben senden. Danach sind Korrekturen in der Begleitung inbegriffen.' },
    { q: 'Werden die Löhne eingerichtet?', a: 'Ihre Mitarbeitenden werden erfasst, aber Beitragssätze und Kontenplan legen Sie oder Ihr Treuhänder fest: Ein Fehler an dieser Stelle ist zu teuer, um ihn zu erraten.' },
  ],
};

const it: SetupOfferCopy = {
  seoTitle: 'Avvio: configuriamo Cantia per voi | Cantia',
  seoDescription:
    'Ci inviate i file, configuriamo Cantia e importiamo clienti, fornitori e catalogo. Da CHF 149, pagamento unico, pronto in 3-10 giorni lavorativi.',
  crumb: 'Avvio',
  eyebrow: 'Avvio',
  h1Plain: 'Ci inviate i vostri file,',
  h1Accent: 'al resto pensiamo noi.',
  lead: 'Clienti, catalogo, squadra e modelli di documenti pronti in pochi giorni, senza appuntamento. Tutto si svolge per iscritto, dal vostro account Cantia.',
  ctaSignup: 'Creare il mio account',
  ctaLogin: 'Ho già un account',
  selfService: 'Cantia si configura anche da soli in una decina di minuti: l’avvio non è mai obbligatorio.',
  offersEyebrow: 'Due formule',
  offersPlain: 'Una sola volta,',
  offersAccent: 'senza abbonamento in più.',
  offersNote: 'Prezzi finali, senza IVA aggiunta. L’avvio si ordina dal vostro account, durante la prova o dopo.',
  oneTime: 'pagamento unico',
  offers: [
    {
      name: 'Base',
      price: 'CHF 149',
      priceNote: 'CHF 99 con un abbonamento annuale',
      lines: ['Configurazione dell’impresa, logo e colori', 'Modelli di preventivo e fattura verificati', 'Importazione dei clienti, fino a 500', 'Pronto in 3 giorni lavorativi', 'Accompagnamento per iscritto per 7 giorni'],
    },
    {
      name: 'Chiavi in mano',
      price: 'CHF 499',
      priceNote: 'Prezzo di lancio fino al 31 dicembre 2027, poi CHF 590',
      lines: ['Tutto quanto compreso in Base', 'Clienti (fino a 2000), fornitori (300) e catalogo (1000 righe)', 'Squadra e ruoli, fino a 15 persone', 'Ripresa di preventivi e fatture in corso', 'Pronto in 10 giorni lavorativi, accompagnamento per iscritto per 30 giorni'],
    },
  ],
  excluded:
    'Non compresi: i salari (aliquote dei contributi, tabelle) e la contabilità (piano dei conti). I collaboratori vengono preparati, le aliquote le stabilite voi o la vostra fiduciaria.',
  stepsEyebrow: 'Come funziona',
  stepsTitle: 'Quattro tappe, nessun appuntamento.',
  steps: [
    { title: 'Scegliete', text: 'Nel vostro account, sotto Account › Avvio. Pagamento unico con carta, Apple Pay o Google Pay.' },
    { title: 'Inviate i vostri file', text: 'Un breve modulo e i vostri file così come sono: Excel, CSV, PDF o esportazione da un altro software.' },
    { title: 'Configuriamo', text: 'Impostazioni, documenti e importazioni. Seguite l’avanzamento dal vostro account.' },
    { title: 'Il vostro Cantia è pronto', text: 'Un’e-mail vi avvisa, con il riepilogo di quanto fatto.' },
  ],
  faqEyebrow: 'Domande',
  faqTitle: 'Cosa ci chiedono',
  faq: [
    { q: 'Bisogna prima sottoscrivere un abbonamento?', a: 'No. L’avvio si ordina durante la prova gratuita o dopo. Con un abbonamento annuale, Base costa CHF 99 invece di CHF 149.' },
    { q: 'I miei file devono essere ordinati?', a: 'No, inviateli così come sono. Basta un file per tipo di dati (clienti, fornitori, catalogo) in un formato corrente. Oltre i volumi previsti, vi proponiamo un supplemento prima di iniziare.' },
    { q: 'Mi chiederete le password?', a: 'Mai. Caricate i vostri file nel vostro account Cantia, e lavoriamo con il nostro accesso.' },
    { q: 'E se cambio idea?', a: 'Rimborso integrale finché non abbiamo iniziato, cioè prima dell’invio delle vostre informazioni. In seguito, le correzioni sono comprese nell’accompagnamento.' },
    { q: 'I salari vengono configurati?', a: 'I collaboratori vengono creati, ma le aliquote dei contributi e il piano dei conti li stabilite voi o la vostra fiduciaria: un errore in questo punto costa troppo per essere indovinato.' },
  ],
};

export const SETUP_OFFER_COPY: Record<Locale, SetupOfferCopy> = { fr, de, it };
