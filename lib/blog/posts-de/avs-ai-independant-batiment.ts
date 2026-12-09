import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'avs-ai-independant-batiment',
  question: 'Wie funktionieren die AHV/IV-Beiträge für Selbständige im Bauwesen?',
  title: 'AHV/IV für Selbständige im Bauwesen: So funktioniert es',
  description:
    'AHV/IV/EO-Beiträge von Selbständigen 2026: 10 % ab CHF 60’500 Einkommen, darunter sinkende Skala von 5,371 % bis 9,321 %, Mindestbeitrag CHF 530. Leitfaden und offizielle Skala.',
  excerpt:
    'Die AHV/IV ist für Selbständige keine Option, anders als die 2. Säule. Und der angewandte Satz hängt von einer Schwelle ab, die fast niemand kennt.',
  category: 'Juridique & normes',
  keywords: ['AHV Beiträge Selbständige', 'IV Beiträge Bauwesen', 'Ausgleichskasse Beitragssatz', 'Nettoeinkommen AHV berechnen', 'Selbständigerwerbende AHV Schweiz'],
  publishedAt: '2026-09-02',
  updatedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Wer sich im Bauwesen selbständig macht, wird obligatorisch bei der AHV, der IV und der EO angeschlossen. Die Beitragspflicht beginnt am 1. Januar nach dem 17. Geburtstag und gilt unabhängig vom Umsatz. Das ist einer der wenigen Punkte, die für Selbständige in der Schweiz nie optional sind.',
    },
    { type: 'h2', text: 'Auf welcher Grundlage der Beitrag wirklich berechnet wird' },
    {
      type: 'p',
      text: 'Angestellte zahlen Beiträge auf ihrem Bruttolohn, die Hälfte trägt der Arbeitgeber. Selbständige zahlen alles selbst, auf dem tatsächlichen Einkommen ihrer Tätigkeit im Beitragsjahr: dem Reingewinn vor Steuern. Die Ausgleichskasse geht vom Reineinkommen der Steuerveranlagung aus, rechnet die bereits abgezogenen persönlichen AHV-Beiträge hinzu und zieht einen Zins auf dem im Betrieb investierten Eigenkapital ab.',
    },
    {
      type: 'p',
      text: 'Während des Jahres stellt die Kasse provisorische Akontobeiträge auf Grundlage Ihres geschätzten Einkommens in Rechnung. Die definitiven Beiträge werden später nach der Steuerveranlagung festgesetzt, oft ein bis zwei Jahre danach: Die Kasse stellt dann die Differenz in Rechnung oder erstattet sie.',
    },
    { type: 'h2', text: 'Die Beitragsskala 2026 für Selbständige' },
    {
      type: 'p',
      text: 'Der volle Satz beträgt 10 %: 8,1 % für die AHV, 1,4 % für die IV und 0,5 % für die EO. Er gilt ab einem Jahreseinkommen von CHF 60’500. Darunter senkt eine sinkende Beitragsskala den Satz stufenweise, bis 5,371 % zwischen CHF 10’100 und 17’600.',
    },
    {
      type: 'table',
      headers: ['Jahreseinkommen aus der Tätigkeit', 'Satz AHV/IV/EO'],
      rows: [
        ['Unter CHF 10’100', 'Mindestbeitrag CHF 530 pro Jahr'],
        ['CHF 10’100 bis 17’600', '5,371 %'],
        ['CHF 17’600 bis 23’000', '5,494 %'],
        ['CHF 23’000 bis 25’500', '5,617 %'],
        ['CHF 25’500 bis 28’000', '5,741 %'],
        ['CHF 28’000 bis 30’500', '5,864 %'],
        ['CHF 30’500 bis 33’000', '5,987 %'],
        ['CHF 33’000 bis 35’500', '6,235 %'],
        ['CHF 35’500 bis 38’000', '6,481 %'],
        ['CHF 38’000 bis 40’500', '6,728 %'],
        ['CHF 40’500 bis 43’000', '6,976 %'],
        ['CHF 43’000 bis 45’500', '7,222 %'],
        ['CHF 45’500 bis 48’000', '7,469 %'],
        ['CHF 48’000 bis 50’500', '7,840 %'],
        ['CHF 50’500 bis 53’000', '8,209 %'],
        ['CHF 53’000 bis 55’500', '8,580 %'],
        ['CHF 55’500 bis 58’000', '8,951 %'],
        ['CHF 58’000 bis 60’500', '9,321 %'],
        ['Ab CHF 60’500', '10 % (AHV 8,1 %, IV 1,4 %, EO 0,5 %)'],
      ],
    },
    {
      type: 'callout',
      title: 'Ein Rechenbeispiel',
      text: 'Bei einem Einkommen von CHF 40’000 beträgt der Satz 6,728 %: CHF 2’691.20 Beiträge pro Jahr, also rund CHF 673 pro Quartal. Bei CHF 80’000 ergibt der volle Satz von 10 % CHF 8’000. Dazu kommen die Verwaltungskosten der Kasse, höchstens 5 % der Beiträge.',
    },
    { type: 'h2', text: 'Ein Mindestbeitrag, auch bei tiefem Einkommen' },
    {
      type: 'p',
      text: 'Unter CHF 10’100 Einkommen ist der Mindestbeitrag von CHF 530 pro Jahr geschuldet. Er sichert Ihre Rentenansprüche und verhindert Beitragslücken, die eine spätere Altersrente schmälern. Ist die selbständige Tätigkeit ein Nebenerwerb mit höchstens CHF 2’500 pro Jahr, werden Beiträge nur auf Ihr Verlangen erhoben.',
    },
    { type: 'h2', text: 'Anmelden und zahlen, ohne zu zögern' },
    {
      type: 'list',
      items: [
        'Sich ab Beginn der Tätigkeit bei der kantonalen Ausgleichskasse oder der Verbandsausgleichskasse Ihrer Branche anmelden',
        'Eine realistische Einkommensschätzung für das erste Jahr angeben: Die Akontobeiträge beruhen darauf',
        'Jede Akontozahlung innert 10 Tagen nach Quartalsende bezahlen, für das erste Quartal also spätestens am 10. April',
        'Der Kasse jede wesentliche Einkommensänderung melden: Erreichen die Akontobeiträge nicht 75 % der definitiven Beiträge, ist ein Verzugszins von 5 % geschuldet',
      ],
    },
    { type: 'h2', text: 'Nach dem Referenzalter' },
    {
      type: 'p',
      text: 'Selbständige, die nach dem Referenzalter weiterarbeiten, zahlen weiterhin Beiträge, aber nur auf dem Teil des Einkommens über dem Freibetrag von CHF 16’800 pro Jahr. Sie können auf den Freibetrag verzichten, um ihre Rente zu verbessern.',
    },
    { type: 'h2', text: 'AHV/IV ist nicht das BVG' },
    {
      type: 'p',
      text: 'Die AHV/IV/EO (1. Säule) ist für alle Selbständigen obligatorisch. Die 2. Säule (BVG) hingegen nicht: Selbständige können sich freiwillig anschliessen, sind aber nicht dazu verpflichtet. Selbständige sind auch nicht gegen Arbeitslosigkeit und nicht obligatorisch gegen Unfall versichert. Das ist die häufigste Verwechslung, und sie verdient einen eigenen Artikel.',
    },
    {
      type: 'cta',
      title: 'Ihr echtes Einkommen, ohne Schätzung aus dem Gedächtnis',
      text: 'Cantia führt Offerten, Rechnungen, Zahlungseingänge und Ausgaben am selben Ort: eine viel verlässlichere Grundlage, um das Einkommen zu schätzen, auf dem die Kasse Ihre Akontobeiträge berechnet.',
      buttonLabel: 'Cantia 14 Tage testen',
    },
  ],
  faq: [
    {
      question: 'Ab wann müssen Selbständige AHV/IV-Beiträge zahlen?',
      answer:
        'Ab dem 1. Januar nach dem 17. Geburtstag, sofern sie erwerbstätig sind. Die Pflicht endet mit der Aufgabe jeder Erwerbstätigkeit; nach dem Referenzalter gilt ein Freibetrag von CHF 16’800 pro Jahr.',
    },
    {
      question: 'Wie hoch ist der AHV-Beitragssatz für Selbständige 2026?',
      answer:
        '10 % ab CHF 60’500 Jahreseinkommen (AHV 8,1 %, IV 1,4 %, EO 0,5 %). Zwischen CHF 10’100 und 60’500 reicht die sinkende Skala von 5,371 % bis 9,321 %. Dazu kommen die Verwaltungskosten der Kasse, höchstens 5 % der Beiträge.',
    },
    {
      question: 'Muss man auch bei sehr tiefem Einkommen Beiträge zahlen?',
      answer:
        'Ja. Unter CHF 10’100 Einkommen ist der Mindestbeitrag von CHF 530 pro Jahr geschuldet. Nur ein Nebenerwerb mit höchstens CHF 2’500 pro Jahr ist bloss auf Verlangen beitragspflichtig.',
    },
  ],
  relatedSlugs: [
    'lpp-deuxieme-pilier-independant-batiment',
    'calculer-heures-travail-ouvrier-minutes-decimales',
    'sous-traitant-batiment-suisse-contrat-facturation',
  ],
};
