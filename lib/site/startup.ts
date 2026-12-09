// cantia.ch/creer-entreprise (/de/firma-gruenden, /it/aprire-azienda): the
// page for people starting a business in Switzerland, every trade. Steps in
// order, each one with the article that explains it when it exists in that
// language (components/site/InnerPages.tsx StartPage checks it), then what
// Cantia does from the first client. Figures here are the ones stated in the
// articles; do not add a rate or a threshold that isn't checked there.

type Locale = 'fr' | 'de' | 'it';

export interface StartStep {
  icon: 'briefcase' | 'file-text' | 'shield' | 'percent' | 'umbrella' | 'credit-card' | 'edit-3' | 'send' | 'archive';
  title: string;
  text: string;
  // Base slug of the article (lib/blog/posts/<slug>.ts), or a site page.
  article?: string;
  page?: string;
  link: string;
}

export interface StartCopy {
  seoTitle: string;
  seoDescription: string;
  crumb: string;
  eyebrow: string;
  h1Plain: string;
  h1Accent: string;
  lead: string;
  ctaSignup: string;
  ctaSetup: string;
  stepsEyebrow: string;
  stepsPlain: string;
  stepsText: string;
  steps: StartStep[];
  cantiaEyebrow: string;
  cantiaPlain: string;
  cantiaText: string;
  cantia: { title: string; text: string }[];
  toolsEyebrow: string;
  toolsPlain: string;
  tools: { title: string; text: string; href: string; link: string }[];
  fiduciaryStrong: string;
  fiduciaryText: string;
  fiduciaryLink: string;
  faqEyebrow: string;
  faqTitle: string;
  faq: { q: string; a: string }[];
}

const fr: StartCopy = {
  seoTitle: 'Créer son entreprise en Suisse : les étapes et les outils | Cantia',
  seoDescription:
    'Statut, registre du commerce, AVS, TVA, assurances, premiers devis et factures : les étapes pour créer son entreprise en Suisse, tous métiers, et les outils dès le premier client.',
  crumb: 'Créer son entreprise',
  eyebrow: 'Créer son entreprise en Suisse',
  h1Plain: 'Créer son entreprise',
  h1Accent: 'en Suisse.',
  lead: 'Consultant, artisan, graphiste, entreprise de nettoyage ou de services : les étapes dans l’ordre, ce qu’il faut vraiment savoir à chacune, et des devis et factures conformes dès votre premier client.',
  ctaSignup: 'Essayer 14 jours',
  ctaSetup: 'On configure tout pour vous',
  stepsEyebrow: 'Les étapes',
  stepsPlain: 'Les étapes, dans l’ordre.',
  stepsText: 'Valables pour tous les métiers. Chaque étape renvoie au guide détaillé.',
  steps: [
    { icon: 'briefcase', title: 'Choisir son statut', text: 'Raison individuelle pour démarrer simplement, Sàrl pour protéger votre patrimoine privé. Le choix dépend surtout du risque de votre métier et de votre bénéfice.', article: 'raison-individuelle-ou-sarl-suisse', link: 'Raison individuelle ou Sàrl' },
    { icon: 'file-text', title: 'S’inscrire au registre du commerce', text: 'Obligatoire pour une Sàrl et pour une raison individuelle dès CHF 100’000 de chiffre d’affaires annuel. Vous recevez un numéro IDE (CHE-…).', article: 'immatriculer-entreprise-construction-registre-commerce', link: 'L’inscription pas à pas' },
    { icon: 'shield', title: 'S’affilier à l’AVS', text: 'Un indépendant s’annonce à la caisse de compensation dès le début de l’activité. En 2026, il verse 10 % de son revenu dès CHF 60’500, moins en dessous, au minimum CHF 530 par an.', page: 'outils/cotisations-avs-independant', link: 'Calculer mes cotisations AVS' },
    { icon: 'percent', title: 'Vérifier la TVA', text: 'Obligatoire dès CHF 100’000 de chiffre d’affaires annuel. La première année, c’est votre estimation qui décide. Sous le seuil, aucune TVA sur vos factures.', article: 'tva-nouvelle-entreprise-assujettissement', link: 'TVA et nouvelle entreprise' },
    { icon: 'umbrella', title: 'Vous assurer', text: 'La responsabilité civile professionnelle protège contre les dommages causés à vos clients. Vos employés doivent être assurés contre les accidents dès le premier.', article: 'assurance-rc-professionnelle-batiment-obligatoire', link: 'L’assurance RC professionnelle' },
    { icon: 'credit-card', title: 'Ouvrir un compte professionnel', text: 'Séparez vos finances privées et professionnelles. Demandez un QR-IBAN à votre banque : vos QR-factures seront rapprochées automatiquement.', page: 'outils/qr-facture', link: 'Créer une QR-facture gratuite' },
    { icon: 'edit-3', title: 'Faire vos premiers devis', text: 'Un devis clair, avec des prix détaillés et une durée de validité, évite la plupart des discussions. Signé, il engage les deux parties.', page: 'solutions/devis', link: 'Faire un devis avec Cantia' },
    { icon: 'send', title: 'Facturer et être payé', text: 'Mentions obligatoires, numérotation continue, QR-facture, délai de paiement clair et relances : les bonnes habitudes se prennent dès la première facture.', article: 'faire-une-facture-suisse-independant', link: 'Faire une facture en Suisse' },
    { icon: 'archive', title: 'Garder ses pièces', text: 'Factures, devis et justificatifs se conservent dix ans. Sous CHF 500’000 de chiffre d’affaires, une raison individuelle peut tenir une comptabilité simplifiée.', article: 'duree-conservation-devis-factures-suisse', link: 'Durées de conservation' },
  ],
  cantiaEyebrow: 'Avec Cantia',
  cantiaPlain: 'Tout ce qu’il faut dès le premier client.',
  cantiaText: 'Cantia est fait pour les entreprises suisses qui démarrent comme pour celles qui grandissent. Vous commencez par les devis et les factures, le reste suit quand vous en avez besoin.',
  cantia: [
    { title: 'Devis et factures conformes', text: 'Mentions obligatoires, numérotation automatique, QR-facture et TVA juste selon que vous êtes assujetti ou non.' },
    { title: 'Être payé sans courir après', text: 'Signature des devis en ligne, relances automatiques et vue claire de ce qui reste à encaisser.' },
    { title: 'Votre métier, votre vocabulaire', text: 'Chantier, projet, mandat ou dossier : Cantia s’adapte à votre activité, en français, en allemand et en italien.' },
    { title: 'Prêt en quelques jours', text: 'Envoyez vos fichiers tels quels : nous configurons Cantia et importons vos clients et votre catalogue pour vous.' },
    { title: 'Une équipe quand vous embauchez', text: 'Planning, heures et salaires sont déjà là le jour où votre premier collaborateur arrive.' },
    { title: 'Un prix de départ', text: 'Dès CHF 39 par mois, avec 14 jours d’essai pour tout tester avant de payer.' },
  ],
  toolsEyebrow: 'Outils gratuits',
  toolsPlain: 'Des outils gratuits pour démarrer.',
  tools: [
    { title: 'Générateur de QR-facture', text: 'Créez une QR-facture conforme en ligne, sans compte.', href: 'outils/qr-facture', link: 'Créer une QR-facture' },
    { title: 'Calcul du taux horaire', text: 'Trouvez le prix horaire qui couvre vos charges et votre salaire.', href: 'outils/calcul-taux-horaire', link: 'Calculer mon taux' },
    { title: 'Calcul de la TVA', text: 'Passez d’un prix hors TVA à TTC, et inversement, aux taux 2026.', href: 'outils/calcul-tva', link: 'Calculer la TVA' },
  ],
  fiduciaryStrong: 'Vous travaillez avec une fiduciaire ?',
  fiduciaryText: 'Elle peut suivre votre comptabilité gratuitement avec Cantia Accounting, à partir des factures et des dépenses que vous saisissez dans Cantia.',
  fiduciaryLink: 'Découvrir Cantia Accounting',
  faqEyebrow: 'Questions fréquentes',
  faqTitle: 'Ce qu’on nous demande avant de se lancer.',
  faq: [
    { q: 'Quel statut choisir pour créer son entreprise en Suisse ?', a: 'La raison individuelle est la plus simple pour démarrer seul, sans capital minimum. La Sàrl demande CHF 20’000 de capital mais limite votre responsabilité au patrimoine de la société. Le choix dépend surtout du risque de votre activité et de votre bénéfice.' },
    { q: 'Faut-il s’inscrire au registre du commerce ?', a: 'Une Sàrl ou une SA s’inscrit toujours. Une raison individuelle doit s’inscrire dès CHF 100’000 de chiffre d’affaires annuel ; en dessous, c’est facultatif.' },
    { q: 'Quand faut-il s’inscrire à la TVA ?', a: 'Dès CHF 100’000 de chiffre d’affaires annuel provenant de prestations imposables. Une nouvelle entreprise qui prévoit de dépasser ce montant sur ses douze premiers mois est assujettie dès le début.' },
    { q: 'Quel logiciel utiliser quand on crée son entreprise ?', a: 'Un outil qui fait des devis et des factures conformes avec QR-facture dès le premier jour, sans configuration lourde. Cantia démarre avec l’essentiel et grandit avec vous : équipe, planning, salaires et comptabilité avec votre fiduciaire.' },
    { q: 'Cantia convient-il à une entreprise qui n’est pas du bâtiment ?', a: 'Oui. Cantia est né sur les chantiers, mais il sert aussi les entreprises de services, de nettoyage, les bureaux d’études, les agences et les indépendants. Son vocabulaire s’adapte à votre métier.' },
  ],
};

const de: StartCopy = {
  seoTitle: 'Firma gründen in der Schweiz: die Schritte und die Werkzeuge | Cantia',
  seoDescription:
    'Rechtsform, Handelsregister, AHV, MWST, Versicherungen, erste Offerten und Rechnungen: die Schritte zur Firmengründung in der Schweiz, für alle Branchen, und die Werkzeuge ab dem ersten Kunden.',
  crumb: 'Firma gründen',
  eyebrow: 'Firma gründen in der Schweiz',
  h1Plain: 'Eine Firma gründen',
  h1Accent: 'in der Schweiz.',
  lead: 'Berater, Handwerker, Grafikerin, Reinigungs- oder Dienstleistungsfirma: die Schritte in der richtigen Reihenfolge, was Sie bei jedem wirklich wissen müssen, und korrekte Offerten und Rechnungen ab dem ersten Kunden.',
  ctaSignup: '14 Tage testen',
  ctaSetup: 'Wir richten alles für Sie ein',
  stepsEyebrow: 'Die Schritte',
  stepsPlain: 'Die Schritte, der Reihe nach.',
  stepsText: 'Gültig für alle Branchen. Jeder Schritt führt zum ausführlichen Ratgeber.',
  steps: [
    { icon: 'briefcase', title: 'Die Rechtsform wählen', text: 'Einzelfirma für einen einfachen Start, GmbH zum Schutz Ihres Privatvermögens. Die Wahl hängt vor allem vom Risiko Ihres Berufs und von Ihrem Gewinn ab.', article: 'raison-individuelle-ou-sarl-suisse', link: 'Einzelfirma oder GmbH' },
    { icon: 'file-text', title: 'Ins Handelsregister eintragen', text: 'Pflicht für eine GmbH und für eine Einzelfirma ab CHF 100’000 Jahresumsatz. Sie erhalten eine UID-Nummer (CHE-…).', article: 'immatriculer-entreprise-construction-registre-commerce', link: 'Der Eintrag Schritt für Schritt' },
    { icon: 'shield', title: 'Bei der AHV anmelden', text: 'Selbständige melden sich ab Beginn der Tätigkeit bei der Ausgleichskasse. 2026 zahlen sie 10 % des Einkommens ab CHF 60’500, darunter weniger, mindestens CHF 530 pro Jahr.', page: 'outils/cotisations-avs-independant', link: 'Meine AHV-Beiträge berechnen' },
    { icon: 'percent', title: 'Die MWST prüfen', text: 'Pflicht ab CHF 100’000 Jahresumsatz. Im ersten Jahr entscheidet Ihre Schätzung. Unter der Schwelle steht keine MWST auf Ihren Rechnungen.', article: 'tva-nouvelle-entreprise-assujettissement', link: 'MWST und neue Firma' },
    { icon: 'umbrella', title: 'Sich versichern', text: 'Die Berufshaftpflicht schützt vor Schäden bei Ihren Kunden. Ihre Mitarbeitenden müssen ab dem ersten gegen Unfall versichert sein.', article: 'assurance-rc-professionnelle-batiment-obligatoire', link: 'Die Berufshaftpflicht' },
    { icon: 'credit-card', title: 'Ein Geschäftskonto eröffnen', text: 'Trennen Sie private und geschäftliche Finanzen. Verlangen Sie bei Ihrer Bank eine QR-IBAN: Ihre QR-Rechnungen werden automatisch zugeordnet.', page: 'outils/qr-facture', link: 'Kostenlose QR-Rechnung erstellen' },
    { icon: 'edit-3', title: 'Die ersten Offerten schreiben', text: 'Eine klare Offerte mit detaillierten Preisen und Gültigkeitsdauer vermeidet die meisten Diskussionen. Unterschrieben bindet sie beide Seiten.', page: 'solutions/devis', link: 'Offerten mit Cantia' },
    { icon: 'send', title: 'Verrechnen und bezahlt werden', text: 'Pflichtangaben, lückenlose Nummerierung, QR-Rechnung, klare Zahlungsfrist und Mahnungen: Die guten Gewohnheiten beginnen mit der ersten Rechnung.', article: 'faire-une-facture-suisse-independant', link: 'Eine Rechnung schreiben' },
    { icon: 'archive', title: 'Belege aufbewahren', text: 'Rechnungen, Offerten und Belege werden zehn Jahre aufbewahrt. Unter CHF 500’000 Umsatz darf eine Einzelfirma eine vereinfachte Buchhaltung führen.', article: 'duree-conservation-devis-factures-suisse', link: 'Aufbewahrungsfristen' },
  ],
  cantiaEyebrow: 'Mit Cantia',
  cantiaPlain: 'Alles, was es ab dem ersten Kunden braucht.',
  cantiaText: 'Cantia ist für Schweizer Firmen gemacht, die starten, wie für solche, die wachsen. Sie beginnen mit Offerten und Rechnungen, der Rest folgt, wenn Sie ihn brauchen.',
  cantia: [
    { title: 'Korrekte Offerten und Rechnungen', text: 'Pflichtangaben, automatische Nummerierung, QR-Rechnung und richtige MWST, je nachdem ob Sie steuerpflichtig sind oder nicht.' },
    { title: 'Bezahlt werden, ohne nachzulaufen', text: 'Offerten online unterschreiben, automatische Mahnungen und klare Übersicht über offene Beträge.' },
    { title: 'Ihr Beruf, Ihre Begriffe', text: 'Baustelle, Projekt, Mandat oder Dossier: Cantia passt sich Ihrer Tätigkeit an, auf Deutsch, Französisch und Italienisch.' },
    { title: 'In wenigen Tagen bereit', text: 'Schicken Sie Ihre Dateien, wie sie sind: Wir richten Cantia ein und importieren Kunden und Katalog für Sie.' },
    { title: 'Ein Team, wenn Sie einstellen', text: 'Planung, Stunden und Löhne sind schon da, wenn Ihr erster Mitarbeiter kommt.' },
    { title: 'Ein Einstiegspreis', text: 'Ab CHF 39 pro Monat, mit 14 Tagen Test, um alles vor dem Bezahlen auszuprobieren.' },
  ],
  toolsEyebrow: 'Kostenlose Werkzeuge',
  toolsPlain: 'Kostenlose Werkzeuge für den Start.',
  tools: [
    { title: 'QR-Rechnungsgenerator', text: 'Erstellen Sie online eine korrekte QR-Rechnung, ohne Konto.', href: 'outils/qr-facture', link: 'QR-Rechnung erstellen' },
    { title: 'Stundensatz berechnen', text: 'Finden Sie den Stundensatz, der Ihre Kosten und Ihren Lohn deckt.', href: 'outils/calcul-taux-horaire', link: 'Meinen Satz berechnen' },
    { title: 'MWST berechnen', text: 'Von exklusive zu inklusive MWST und umgekehrt, mit den Sätzen 2026.', href: 'outils/calcul-tva', link: 'MWST berechnen' },
  ],
  fiduciaryStrong: 'Sie arbeiten mit einer Treuhand?',
  fiduciaryText: 'Sie kann Ihre Buchhaltung kostenlos mit Cantia Accounting führen, auf Basis der Rechnungen und Ausgaben, die Sie in Cantia erfassen.',
  fiduciaryLink: 'Cantia Accounting entdecken',
  faqEyebrow: 'Häufige Fragen',
  faqTitle: 'Was man uns vor dem Start fragt.',
  faq: [
    { q: 'Welche Rechtsform für die Firmengründung in der Schweiz?', a: 'Die Einzelfirma ist für einen Start allein am einfachsten, ohne Mindestkapital. Die GmbH verlangt CHF 20’000 Kapital, beschränkt aber die Haftung auf das Gesellschaftsvermögen. Die Wahl hängt vor allem vom Risiko Ihrer Tätigkeit und Ihrem Gewinn ab.' },
    { q: 'Muss man sich ins Handelsregister eintragen?', a: 'Eine GmbH oder AG immer. Eine Einzelfirma ab CHF 100’000 Jahresumsatz; darunter ist es freiwillig.' },
    { q: 'Wann muss man sich für die MWST anmelden?', a: 'Ab CHF 100’000 Jahresumsatz aus steuerbaren Leistungen. Ein neues Unternehmen, das in den ersten zwölf Monaten mehr erwartet, ist von Anfang an steuerpflichtig.' },
    { q: 'Welche Software bei der Firmengründung?', a: 'Ein Werkzeug, das ab dem ersten Tag korrekte Offerten und Rechnungen mit QR-Rechnung erstellt, ohne aufwendige Einrichtung. Cantia startet mit dem Wesentlichen und wächst mit: Team, Planung, Löhne und Buchhaltung mit Ihrer Treuhand.' },
    { q: 'Passt Cantia auch für Firmen ausserhalb des Bauwesens?', a: 'Ja. Cantia ist auf Baustellen entstanden, dient aber auch Dienstleistern, Reinigungsfirmen, Ingenieurbüros, Agenturen und Selbständigen. Die Begriffe passen sich Ihrem Beruf an.' },
  ],
};

const it: StartCopy = {
  seoTitle: 'Aprire un’azienda in Svizzera: i passi e gli strumenti | Cantia',
  seoDescription:
    'Forma giuridica, registro di commercio, AVS, IVA, assicurazioni, primi preventivi e fatture: i passi per aprire un’azienda in Svizzera, in ogni settore, e gli strumenti dal primo cliente.',
  crumb: 'Aprire un’azienda',
  eyebrow: 'Aprire un’azienda in Svizzera',
  h1Plain: 'Aprire un’azienda',
  h1Accent: 'in Svizzera.',
  lead: 'Consulente, artigiano, grafica, impresa di pulizie o di servizi: i passi nell’ordine giusto, ciò che serve davvero sapere a ognuno, e preventivi e fatture corretti dal primo cliente.',
  ctaSignup: 'Provare 14 giorni',
  ctaSetup: 'Configuriamo tutto per voi',
  stepsEyebrow: 'I passi',
  stepsPlain: 'I passi, in ordine.',
  stepsText: 'Validi per tutti i settori. Ogni passo rimanda alla guida dettagliata.',
  steps: [
    { icon: 'briefcase', title: 'Scegliere la forma giuridica', text: 'Ditta individuale per partire semplicemente, Sagl per proteggere il patrimonio privato. La scelta dipende soprattutto dal rischio del mestiere e dall’utile.', article: 'raison-individuelle-ou-sarl-suisse', link: 'Ditta individuale o Sagl' },
    { icon: 'file-text', title: 'Iscriversi al registro di commercio', text: 'Obbligatorio per una Sagl e per una ditta individuale da CHF 100’000 di cifra d’affari annua. Ricevete un numero IDI (CHE-…).', article: 'immatriculer-entreprise-construction-registre-commerce', link: 'L’iscrizione passo per passo' },
    { icon: 'shield', title: 'Affiliarsi all’AVS', text: 'Un indipendente si annuncia alla cassa di compensazione dall’inizio dell’attività. Nel 2026 versa il 10 % del reddito da CHF 60’500, meno al di sotto, almeno CHF 530 all’anno.', page: 'outils/cotisations-avs-independant', link: 'Calcolare i miei contributi AVS' },
    { icon: 'percent', title: 'Verificare l’IVA', text: 'Obbligatoria da CHF 100’000 di cifra d’affari annua. Il primo anno decide la vostra stima. Sotto la soglia, nessuna IVA sulle fatture.', article: 'tva-nouvelle-entreprise-assujettissement', link: 'IVA e nuova azienda' },
    { icon: 'umbrella', title: 'Assicurarsi', text: 'La responsabilità civile professionale protegge dai danni causati ai clienti. I dipendenti devono essere assicurati contro gli infortuni dal primo.', article: 'assurance-rc-professionnelle-batiment-obligatoire', link: 'La RC professionale' },
    { icon: 'credit-card', title: 'Aprire un conto aziendale', text: 'Separate le finanze private da quelle aziendali. Chiedete un QR-IBAN alla banca: le QR-fatture saranno abbinate automaticamente.', page: 'outils/qr-facture', link: 'Creare una QR-fattura gratuita' },
    { icon: 'edit-3', title: 'Fare i primi preventivi', text: 'Un preventivo chiaro, con prezzi dettagliati e durata di validità, evita la maggior parte delle discussioni. Firmato, impegna entrambe le parti.', page: 'solutions/devis', link: 'Preventivi con Cantia' },
    { icon: 'send', title: 'Fatturare ed essere pagati', text: 'Indicazioni obbligatorie, numerazione continua, QR-fattura, termine di pagamento chiaro e solleciti: le buone abitudini iniziano dalla prima fattura.', article: 'faire-une-facture-suisse-independant', link: 'Fare una fattura' },
    { icon: 'archive', title: 'Conservare i giustificativi', text: 'Fatture, preventivi e giustificativi si conservano dieci anni. Sotto CHF 500’000 di cifra d’affari, una ditta individuale può tenere una contabilità semplificata.', article: 'duree-conservation-devis-factures-suisse', link: 'Durate di conservazione' },
  ],
  cantiaEyebrow: 'Con Cantia',
  cantiaPlain: 'Tutto ciò che serve dal primo cliente.',
  cantiaText: 'Cantia è fatto per le aziende svizzere che iniziano come per quelle che crescono. Si parte da preventivi e fatture, il resto arriva quando serve.',
  cantia: [
    { title: 'Preventivi e fatture corretti', text: 'Indicazioni obbligatorie, numerazione automatica, QR-fattura e IVA giusta a seconda che siate assoggettati o no.' },
    { title: 'Farsi pagare senza rincorrere', text: 'Firma online dei preventivi, solleciti automatici e visione chiara di ciò che resta da incassare.' },
    { title: 'Il vostro mestiere, il vostro vocabolario', text: 'Cantiere, progetto, mandato o pratica: Cantia si adatta alla vostra attività, in italiano, francese e tedesco.' },
    { title: 'Pronto in pochi giorni', text: 'Inviate i vostri file così come sono: configuriamo Cantia e importiamo clienti e catalogo per voi.' },
    { title: 'Un team quando assumete', text: 'Pianificazione, ore e salari sono già pronti il giorno in cui arriva il primo collaboratore.' },
    { title: 'Un prezzo d’ingresso', text: 'Da CHF 39 al mese, con 14 giorni di prova per testare tutto prima di pagare.' },
  ],
  toolsEyebrow: 'Strumenti gratuiti',
  toolsPlain: 'Strumenti gratuiti per iniziare.',
  tools: [
    { title: 'Generatore di QR-fattura', text: 'Create online una QR-fattura conforme, senza account.', href: 'outils/qr-facture', link: 'Creare una QR-fattura' },
    { title: 'Calcolo della tariffa oraria', text: 'Trovate la tariffa oraria che copre i costi e il vostro salario.', href: 'outils/calcul-taux-horaire', link: 'Calcolare la tariffa' },
    { title: 'Calcolo dell’IVA', text: 'Passate da un prezzo IVA esclusa a IVA inclusa, e viceversa, con le aliquote 2026.', href: 'outils/calcul-tva', link: 'Calcolare l’IVA' },
  ],
  fiduciaryStrong: 'Lavorate con una fiduciaria?',
  fiduciaryText: 'Può tenere la vostra contabilità gratuitamente con Cantia Accounting, partendo dalle fatture e dalle spese che registrate in Cantia.',
  fiduciaryLink: 'Scoprire Cantia Accounting',
  faqEyebrow: 'Domande frequenti',
  faqTitle: 'Cosa ci chiedono prima di iniziare.',
  faq: [
    { q: 'Quale forma giuridica per aprire un’azienda in Svizzera?', a: 'La ditta individuale è la più semplice per partire da soli, senza capitale minimo. La Sagl richiede CHF 20’000 di capitale ma limita la responsabilità al patrimonio della società. La scelta dipende soprattutto dal rischio dell’attività e dall’utile.' },
    { q: 'Bisogna iscriversi al registro di commercio?', a: 'Una Sagl o una SA sempre. Una ditta individuale da CHF 100’000 di cifra d’affari annua; sotto è facoltativo.' },
    { q: 'Quando bisogna iscriversi all’IVA?', a: 'Da CHF 100’000 di cifra d’affari annua derivante da prestazioni imponibili. Una nuova azienda che prevede di superarla nei primi dodici mesi è assoggettata fin dall’inizio.' },
    { q: 'Quale software usare quando si apre un’azienda?', a: 'Uno strumento che fa preventivi e fatture corretti con QR-fattura dal primo giorno, senza configurazioni pesanti. Cantia parte dall’essenziale e cresce con voi: team, pianificazione, salari e contabilità con la fiduciaria.' },
    { q: 'Cantia va bene per un’azienda che non è dell’edilizia?', a: 'Sì. Cantia è nato nei cantieri, ma serve anche aziende di servizi, imprese di pulizia, studi d’ingegneria, agenzie e indipendenti. Il vocabolario si adatta al vostro mestiere.' },
  ],
};

export const START_COPY: Record<Locale, StartCopy> = { fr, de, it };
