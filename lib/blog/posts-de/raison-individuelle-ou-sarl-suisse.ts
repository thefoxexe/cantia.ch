import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'raison-individuelle-ou-sarl-suisse',
  question: 'Einzelfirma oder GmbH: Welche Rechtsform passt für die Firmengründung in der Schweiz?',
  title: 'Einzelfirma oder GmbH: welche Rechtsform in der Schweiz',
  description:
    'Haftung, Kapital, Steuern, AHV, Buchhaltung und Kosten: der konkrete Vergleich zwischen Einzelfirma und GmbH für die Gründung Ihres Unternehmens in der Schweiz.',
  excerpt:
    'Die Einzelfirma ist an einem Tag gegründet, die GmbH schützt Ihr Privatvermögen. Die richtige Wahl hängt vor allem von Ihrem Risiko und Ihrem Gewinn ab, nicht vom Image.',
  category: 'Juridique & normes',
  keywords: ['Einzelfirma oder GmbH', 'Rechtsform Schweiz', 'GmbH gründen', 'Einzelunternehmen Schweiz', 'selbständig machen', 'Firma gründen Schweiz'],
  publishedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Das ist der erste echte Entscheid, wenn man sich in der Schweiz selbständig macht, egal in welcher Branche: Beratung, Grafik, Reinigung, Handwerk oder Handel. Die beiden häufigsten Rechtsformen beim Start sind die Einzelfirma (Einzelunternehmen) und die GmbH. Die AG gibt es auch, sie verlangt aber mehr Kapital und passt selten zu einem Unternehmen, das allein startet.',
    },
    { type: 'h2', text: 'Der Unterschied, der wirklich zählt: die Haftung' },
    {
      type: 'p',
      text: 'Bei der Einzelfirma sind Sie und das Unternehmen dasselbe. Zahlt ein Kunde nicht, geht ein Streit schlecht aus oder häuft das Geschäft Schulden an, haften Ihre privaten Mittel: Ersparnisse, Auto, Anteil an einer Wohnung. Die GmbH ist eine eigene juristische Person: Grundsätzlich haftet nur das Vermögen der Gesellschaft für ihre Schulden. Das ist der Hauptgrund für eine GmbH, lange vor Image oder Steuern.',
    },
    {
      type: 'callout',
      title: 'Die richtige Frage',
      text: 'Was passiert im schlimmsten realistischen Fall in Ihrem Beruf? Eine falsche Beratung, ein Schaden beim Kunden, ein grosser Lieferant, den Sie nicht bezahlen können. Kann dieser Fall mehr kosten, als Sie persönlich verlieren wollen, wird die GmbH, oder mindestens eine gute Berufshaftpflichtversicherung, zur Priorität.',
    },
    { type: 'h2', text: 'Der Vergleich Punkt für Punkt' },
    {
      type: 'table',
      headers: ['', 'Einzelfirma', 'GmbH'],
      rows: [
        ['Mindestkapital', 'Keines', 'CHF 20’000, voll liberiert'],
        ['Gründung', 'Einfach, ohne Notar', 'Öffentliche Urkunde beim Notar, Statuten, Eintrag'],
        ['Handelsregister', 'Pflicht ab CHF 100’000 Jahresumsatz, vorher freiwillig', 'Immer Pflicht'],
        ['Haftung', 'Unbeschränkt, mit dem Privatvermögen', 'Auf das Gesellschaftsvermögen beschränkt'],
        ['Steuern', 'Der Gewinn kommt zum privaten Einkommen', 'Gewinnsteuer der Gesellschaft, plus Steuer auf Ihrem Lohn und Ihren Dividenden'],
        ['AHV', 'Beiträge als Selbständiger auf dem Nettoeinkommen', 'Sie sind bei Ihrer GmbH angestellt: Beiträge auf dem Lohn, inklusive Arbeitgeberanteil'],
        ['Buchhaltung', 'Vereinfacht unter CHF 500’000 Umsatz (Einnahmen, Ausgaben, Vermögenslage)', 'Vollständige Buchhaltung mit Bilanz und Erfolgsrechnung'],
        ['Laufende Kosten', 'Tief', 'Höher: Buchhaltung, Abschluss, oft Treuhand'],
      ],
    },
    { type: 'h2', text: 'Wann die Einzelfirma genügt' },
    {
      type: 'list',
      items: [
        'Sie starten allein, mit wenig Investitionen und wenig finanziellem Risiko',
        'Ihr Gewinn in den ersten Jahren bleibt bescheiden: Die Besteuerung als privates Einkommen ist dann oft am günstigsten',
        'Sie wollen Ihr Geschäft testen, bevor Sie CHF 20’000 Kapital und Notarkosten einsetzen',
        'Ihr Beruf birgt wenig Haftungsrisiken, oder sie sind gut versichert',
      ],
    },
    { type: 'h2', text: 'Wann die GmbH die bessere Wahl ist' },
    {
      type: 'list',
      items: [
        'Ihre Tätigkeit bewegt hohe Beträge: grosse Aufträge, Warenkäufe, wichtige Verträge',
        'Sie gründen mit Partnern: Die GmbH regelt die Anteile klar',
        'Ihr Gewinn steigt: Die Gesellschaft kann einen Teil des Gewinns im Unternehmen behalten, zum Satz der Gesellschaft besteuert',
        'Ihre Kunden, oft Firmen oder öffentliche Stellen, arbeiten lieber mit einer eingetragenen Gesellschaft',
      ],
    },
    {
      type: 'p',
      text: 'Später von der Einzelfirma in eine GmbH zu wechseln ist möglich und üblich: Viele starten allein und wandeln ihr Unternehmen um, wenn Umsatz und Risiken wachsen. Lassen Sie sich dabei von einer Treuhand beraten, denn der Wechsel hat steuerliche Folgen.',
    },
    { type: 'h2', text: 'Was sich mit der Rechtsform nicht ändert' },
    {
      type: 'p',
      text: 'Egal welche Form: Sie brauchen korrekte Offerten und Rechnungen, QR-Rechnungen, eine Übersicht über Ihre Zahlungen und müssen Ihre Belege zehn Jahre aufbewahren. Die MWST hängt vom Umsatz ab, nicht von der Rechtsform: Die Steuerpflicht beginnt ab CHF 100’000 Jahresumsatz.',
    },
    {
      type: 'linklist',
      title: 'Weiterlesen',
      items: [
        { label: 'MWST: Wann muss sich eine neue Firma anmelden?', slug: 'tva-nouvelle-entreprise-assujettissement' },
        { label: 'Eine Rechnung in der Schweiz schreiben, wenn man startet', slug: 'faire-une-facture-suisse-independant' },
        { label: 'AHV/IV für Selbständige: So funktioniert es', slug: 'avs-ai-independant-batiment' },
        { label: 'Berufshaftpflicht: Ist sie obligatorisch?', slug: 'assurance-rc-professionnelle-batiment-obligatoire' },
      ],
    },
    {
      type: 'cta',
      title: 'Ab dem ersten Kunden mit den richtigen Werkzeugen',
      text: 'Einzelfirma oder GmbH: Cantia gibt Ihnen ab dem ersten Tag korrekte Offerten und Rechnungen, die QR-Rechnung und die Übersicht über Ihre Zahlungen. 14 Tage kostenlos testen.',
      buttonLabel: 'Cantia kostenlos testen',
    },
  ],
  faq: [
    {
      question: 'Wie viel braucht es, um in der Schweiz eine GmbH zu gründen?',
      answer:
        'Ein Stammkapital von mindestens CHF 20’000, voll liberiert, dazu Notar- und Handelsregisterkosten. Die Einzelfirma verlangt kein Mindestkapital.',
    },
    {
      question: 'Muss eine Einzelfirma ins Handelsregister?',
      answer:
        'Ja, ab CHF 100’000 Jahresumsatz. Darunter ist der Eintrag freiwillig, kann aber Kunden Vertrauen geben und schützt Ihren Firmennamen.',
    },
    {
      question: 'Kann man später von der Einzelfirma in eine GmbH wechseln?',
      answer:
        'Ja, das ist häufig. Das Unternehmen kann umgewandelt werden, wenn es wächst. Der Wechsel hat steuerliche und soziale Folgen: Machen Sie ihn mit einer Treuhand.',
    },
  ],
  relatedSlugs: ['tva-nouvelle-entreprise-assujettissement', 'faire-une-facture-suisse-independant', 'avs-ai-independant-batiment'],
};
