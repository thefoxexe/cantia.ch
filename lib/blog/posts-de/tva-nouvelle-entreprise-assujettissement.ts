import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'tva-nouvelle-entreprise-assujettissement',
  question: 'Wann muss sich eine neue Firma in der Schweiz für die MWST anmelden?',
  title: 'MWST: Wann muss sich eine neue Firma in der Schweiz anmelden',
  description:
    'Schwelle von CHF 100’000, Schätzung des ersten Jahres, freiwillige Anmeldung, Rechnungen mit oder ohne MWST: Was jede neue Schweizer Firma zur MWST wissen muss.',
  excerpt:
    'Die MWST hängt nicht von Ihrer Rechtsform ab, sondern von Ihrem Umsatz. Und bei einem neuen Unternehmen entscheidet die Schätzung des ersten Jahres.',
  category: 'Juridique & normes',
  keywords: ['MWST neue Firma', 'MWST-Pflicht Schweiz', 'MWST Schwelle 100000', 'MWST anmelden ESTV', 'Rechnung ohne MWST', 'nicht mehrwertsteuerpflichtig'],
  publishedAt: '2026-12-09',
  readMinutes: 6,
  blocks: [
    {
      type: 'p',
      text: 'In der Schweiz wird ein Unternehmen mehrwertsteuerpflichtig, wenn sein Umsatz aus steuerbaren Leistungen CHF 100’000 pro Jahr erreicht. Das gilt für die Einzelfirma wie für die GmbH oder AG, und für alle Branchen. Die Rechtsform ändert nichts: Es zählt nur der Umsatz.',
    },
    { type: 'stat', value: 'CHF 100’000', label: 'Jahresumsatz: ab dieser Schwelle wird die MWST obligatorisch' },
    { type: 'h2', text: 'Im ersten Jahr zählt die Schätzung' },
    {
      type: 'p',
      text: 'Ein neues Unternehmen hat noch keinen Jahresumsatz. Man muss also schätzen: Rechnen Sie damit, in den ersten zwölf Monaten mehr als CHF 100’000 umzusetzen, sind Sie von Anfang an steuerpflichtig. Bleiben Sie darunter, sind Sie von der MWST befreit und prüfen am Ende jedes Jahres, ob die Schwelle erreicht wurde. Sobald das der Fall ist, müssen Sie sich bei der Eidgenössischen Steuerverwaltung (ESTV) anmelden.',
    },
    {
      type: 'callout',
      title: 'Der klassische Fehler',
      text: 'Den Umsatz im Wachstumsjahr nicht im Blick behalten. Wird die Schwelle ohne Anmeldung überschritten, kann die ESTV die MWST rückwirkend verlangen, berechnet auf Beträgen, die Sie bereits ohne MWST eingenommen haben, also auf Ihrer Marge.',
    },
    { type: 'h2', text: 'Freiwillig anmelden: lohnt sich das?' },
    {
      type: 'p',
      text: 'Ein Unternehmen unter der Schwelle kann auf die Befreiung verzichten und sich freiwillig anmelden. Der Vorteil: Sie erhalten die MWST auf Einkäufen und Investitionen zurück (Vorsteuer), was zählt, wenn Sie mit Material, Fahrzeug oder Waren starten. Der Nachteil: Ihre Preise steigen für Privatkunden um die MWST, und Sie müssen regelmässig abrechnen.',
    },
    {
      type: 'list',
      items: [
        'Vor allem steuerpflichtige Firmen als Kunden: Die freiwillige Anmeldung ist für sie meist neutral, weil sie die MWST zurückerhalten',
        'Vor allem Privatkunden: Ohne MWST bleibt Ihr Preis tiefer, solange Sie unter der Schwelle sind',
        'Grosse Investitionen beim Start: Die freiwillige Anmeldung erlaubt, die darauf bezahlte MWST zurückzuholen',
      ],
    },
    { type: 'h2', text: 'Was sich auf Ihren Rechnungen ändert' },
    {
      type: 'table',
      headers: ['', 'Nicht steuerpflichtig', 'Steuerpflichtig'],
      rows: [
        ['MWST auf der Rechnung', 'Keine: nie MWST ausweisen', 'Satz und Betrag der MWST obligatorisch'],
        ['Nummer', 'Keine MWST-Nummer', 'UID-Nummer mit dem Zusatz MWST (CHE-…MWST)'],
        ['Sätze 2026', '—', '8,1 % (Normalsatz), 2,6 % (reduziert), 3,8 % (Beherbergung)'],
        ['Abrechnungen', 'Keine', 'In der Regel vierteljährlich (effektive Methode) oder halbjährlich (Saldosteuersatz)'],
      ],
    },
    {
      type: 'p',
      text: 'Wichtig: Ein nicht steuerpflichtiges Unternehmen darf auf seinen Rechnungen nie MWST ausweisen. Tut es das, schuldet es der ESTV den ausgewiesenen Betrag, auch ohne Anmeldung.',
    },
    { type: 'h2', text: 'Effektive Methode oder Saldosteuersatz' },
    {
      type: 'p',
      text: 'Als Steuerpflichtiger wählen Sie Ihre Abrechnungsmethode. Die effektive Methode zieht die tatsächlich bezahlte Vorsteuer ab. Die Saldosteuersatzmethode wendet einen Pauschalsatz je Branche auf den Umsatz an, mit halbjährlicher Abrechnung: Für ein kleines Unternehmen mit wenig Einkäufen ist das oft einfacher.',
    },
    {
      type: 'linklist',
      title: 'Weiterlesen',
      items: [
        { label: 'Effektive Methode oder Saldosteuersatz: was wählen', slug: 'tva-methode-effective-ou-tdfn-batiment' },
        { label: 'Fristen der MWST-Abrechnung: der Kalender', slug: 'delai-declaration-tva-suisse-calendrier' },
        { label: 'Pflichtangaben auf einer Schweizer Rechnung', slug: 'mentions-obligatoires-facture-suisse-tva' },
        { label: 'Einzelfirma oder GmbH: welche Rechtsform', slug: 'raison-individuelle-ou-sarl-suisse' },
      ],
    },
    {
      type: 'cta',
      title: 'Mit oder ohne MWST: korrekte Rechnungen',
      text: 'In Cantia geben Sie einmal an, ob Ihr Unternehmen steuerpflichtig ist. Offerten und Rechnungen zeigen dann MWST und Nummer, oder gar keine, ohne Fehlerrisiko. Ihr Umsatz wird laufend verfolgt, damit Sie die Schwelle kommen sehen.',
      buttonLabel: 'Cantia kostenlos testen',
    },
  ],
  faq: [
    {
      question: 'Ab welchem Umsatz muss man in der Schweiz MWST bezahlen?',
      answer:
        'Ab CHF 100’000 Jahresumsatz aus steuerbaren Leistungen. Ein neues Unternehmen, das in den ersten zwölf Monaten mehr erwartet, ist von Anfang an steuerpflichtig.',
    },
    {
      question: 'Darf ein nicht steuerpflichtiges Unternehmen MWST verrechnen?',
      answer:
        'Nein. Weist es MWST auf einer Rechnung aus, muss es diese der ESTV abliefern, auch ohne Anmeldung. Ein nicht steuerpflichtiges Unternehmen verrechnet seine Preise ohne MWST.',
    },
    {
      question: 'Kann man sich unter CHF 100’000 freiwillig für die MWST anmelden?',
      answer:
        'Ja, durch Verzicht auf die Befreiung. Das lohnt sich vor allem, um die MWST auf grossen Investitionen zurückzuholen, oder wenn die Kunden steuerpflichtige Firmen sind.',
    },
  ],
  relatedSlugs: ['raison-individuelle-ou-sarl-suisse', 'faire-une-facture-suisse-independant', 'tva-methode-effective-ou-tdfn-batiment'],
};
