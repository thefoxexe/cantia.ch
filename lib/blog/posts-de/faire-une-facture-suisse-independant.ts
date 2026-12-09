import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'faire-une-facture-suisse-independant',
  question: 'Wie schreibt man in der Schweiz eine Rechnung, wenn man sich selbständig macht?',
  title: 'Eine Rechnung in der Schweiz schreiben, wenn man startet: der Praxis-Leitfaden',
  description:
    'Pflichtangaben, Nummerierung, mit oder ohne MWST, QR-Rechnung, Zahlungsfrist und Mahnungen: So schreiben Sie in der Schweiz ab dem ersten Kunden eine korrekte Rechnung.',
  excerpt:
    'Ihre erste Rechnung prägt Ihre Gewohnheiten für Jahre. Was hinein muss, was auf keinen Fall darauf gehört und wie Sie pünktlich bezahlt werden.',
  category: 'Devis & facturation',
  keywords: ['Rechnung schreiben Schweiz', 'erste Rechnung selbständig', 'Rechnungsvorlage Schweiz', 'Pflichtangaben Rechnung', 'QR-Rechnung', 'Rechnung ohne MWST'],
  publishedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Ob Berater, Handwerker, Fotograf oder Reinigungsfirma: Die Rechnung ist das Dokument, das Ihre Arbeit in Geld verwandelt. In der Schweiz schreibt kein Gesetz eine einheitliche Vorlage vor, doch einige Angaben sind unverzichtbar, vor allem sobald Sie mehrwertsteuerpflichtig sind, und die QR-Rechnung ist der Standard für Zahlungen geworden.',
    },
    { type: 'h2', text: 'Was jede Rechnung enthalten muss' },
    {
      type: 'list',
      items: [
        'Ihr Name oder Firmenname und Ihre Adresse',
        'Name und Adresse Ihres Kunden',
        'Eine eindeutige, lückenlos fortlaufende Rechnungsnummer',
        'Das Rechnungsdatum und das Datum oder der Zeitraum der Leistung',
        'Die genaue Beschreibung der verrechneten Leistungen, Mengen und Einzelpreise',
        'Der Gesamtbetrag und die Währung',
        'Die Zahlungsbedingungen: Frist und Bankverbindung, idealerweise als QR-Rechnung',
      ],
    },
    {
      type: 'callout',
      title: 'Wenn Sie mehrwertsteuerpflichtig sind',
      text: 'Ergänzen Sie Ihre UID-Nummer mit dem Zusatz MWST (CHE-123.456.789 MWST), den angewandten Satz und den MWST-Betrag. Sind Sie nicht steuerpflichtig, weisen Sie keine MWST aus: Ein auf der Rechnung ausgewiesener MWST-Betrag ist der ESTV geschuldet, auch ohne Anmeldung.',
    },
    { type: 'h2', text: 'Die Nummerierung: einfach, aber ohne Ausnahme' },
    {
      type: 'p',
      text: 'Wählen Sie von Anfang an ein Format, zum Beispiel 2026-001, 2026-002, und brechen Sie es nicht mehr. Eine stornierte Rechnung verschwindet nicht: Sie wird mit einer Gutschrift korrigiert. Eine lückenlose Nummerierung zeigt Ihrer Treuhand und der ESTV, dass keine Rechnung fehlt.',
    },
    { type: 'h2', text: 'Die QR-Rechnung, um schneller bezahlt zu werden' },
    {
      type: 'p',
      text: 'Seit dem 1. Oktober 2022 ersetzt die QR-Rechnung die alten Einzahlungsscheine. Ihr Kunde scannt den Code mit seiner Banking-App: Betrag, Konto und Referenz sind fehlerfrei ausgefüllt. Für Sie zeigt die Referenz sofort, welche Rechnung bezahlt wurde. Sie brauchen nur eine IBAN, idealerweise eine QR-IBAN Ihrer Bank.',
    },
    { type: 'h2', text: 'Zahlungsfrist und Verzug' },
    {
      type: 'p',
      text: 'Die 30 Tage sind eine Gepflogenheit, keine Pflicht: Ohne Vereinbarung ist eine Rechnung grundsätzlich sofort fällig. Geben Sie also immer eine klare Frist an. Zahlt der Kunde nicht, genügt oft eine freundliche Erinnerung; danach folgen Mahnung, Inverzugsetzung und Betreibung. Nach der Mahnung kann ein Verzugszins von 5 % pro Jahr verlangt werden.',
    },
    { type: 'h2', text: 'Fehler, die beim Start teuer werden' },
    {
      type: 'list',
      items: [
        'Spät verrechnen: Jede Woche Warten verschiebt Ihren Zahlungseingang ebenso',
        'Vage Beschreibungen («diverse Arbeiten»), die Beanstandungen Tür und Tor öffnen',
        'MWST ausweisen, obwohl man nicht steuerpflichtig ist',
        'Rechnungen im Textprogramm schreiben, ohne verlässliche Nummerierung und ohne Zahlungsübersicht',
        'Keine Kopie aufbewahren: Rechnungen werden zehn Jahre aufbewahrt',
      ],
    },
    {
      type: 'linklist',
      title: 'Weiterlesen',
      items: [
        { label: 'Pflichtangaben auf einer Schweizer Rechnung mit MWST', slug: 'mentions-obligatoires-facture-suisse-tva' },
        { label: 'QR-Rechnung: was man wissen muss', slug: 'qr-facture-obligatoire-2026' },
        { label: 'Eine unbezahlte Rechnung mahnen, ohne den Kunden zu verlieren', slug: 'relancer-client-facture-impayee-sans-perdre-client' },
        { label: 'MWST: Wann muss sich eine neue Firma anmelden?', slug: 'tva-nouvelle-entreprise-assujettissement' },
      ],
    },
    {
      type: 'cta',
      title: 'Ihre erste Rechnung in zwei Minuten',
      text: 'Cantia erstellt korrekte Rechnungen mit QR-Rechnung, automatischer Nummerierung und richtiger MWST, verschickt die Mahnungen und zeigt Ihnen, was noch offen ist. 14 Tage kostenlos, ohne Verpflichtung.',
      buttonLabel: 'Cantia kostenlos testen',
    },
  ],
  faq: [
    {
      question: 'Braucht man eine MWST-Nummer, um in der Schweiz eine Rechnung zu schreiben?',
      answer:
        'Nein. Ein nicht steuerpflichtiges Unternehmen verrechnet ohne MWST und ohne MWST-Nummer. Die UID-Nummer mit dem Zusatz MWST ist nur für steuerpflichtige Unternehmen Pflicht.',
    },
    {
      question: 'Ist die QR-Rechnung obligatorisch?',
      answer:
        'Sie ist seit dem 1. Oktober 2022 der einzige Schweizer Einzahlungsschein. Eine einfache Überweisung ist möglich, doch die QR-Rechnung vermeidet Fehler und beschleunigt die Zahlung.',
    },
    {
      question: 'Wie lange muss man Rechnungen aufbewahren?',
      answer: 'Zehn Jahre, wie die übrigen Buchhaltungsbelege. Eine elektronische Aufbewahrung ist zulässig.',
    },
  ],
  relatedSlugs: ['mentions-obligatoires-facture-suisse-tva', 'qr-facture-obligatoire-2026', 'tva-nouvelle-entreprise-assujettissement'],
};
