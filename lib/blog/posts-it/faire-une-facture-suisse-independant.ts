import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'faire-une-facture-suisse-independant',
  question: 'Come si fa una fattura in Svizzera quando ci si mette in proprio?',
  title: 'Fare una fattura in Svizzera quando si inizia: la guida pratica',
  description:
    'Indicazioni obbligatorie, numerazione, IVA o no, QR-fattura, termine di pagamento e solleciti: come fare una fattura corretta in Svizzera dal primo cliente.',
  excerpt:
    'La prima fattura fissa le abitudini per anni. Ecco cosa deve contenere, cosa non deve assolutamente riportare e come farsi pagare in tempo.',
  category: 'Devis & facturation',
  keywords: ['fare una fattura Svizzera', 'prima fattura indipendente', 'modello fattura Svizzera', 'indicazioni obbligatorie fattura', 'QR-fattura', 'fattura senza IVA'],
  publishedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Che sia consulente, artigiano, fotografo o impresa di pulizie, la fattura è il documento che trasforma il suo lavoro in denaro. In Svizzera nessuna legge impone un modello unico, ma alcune informazioni sono indispensabili, soprattutto quando è assoggettato all’IVA, e la QR-fattura è diventata lo standard di pagamento.',
    },
    { type: 'h2', text: 'Cosa deve contenere ogni fattura' },
    {
      type: 'list',
      items: [
        'Il suo nome o la ragione sociale e il suo indirizzo',
        'Nome e indirizzo del cliente',
        'Un numero di fattura unico, progressivo e senza buchi',
        'La data della fattura e la data o il periodo della prestazione',
        'La descrizione precisa di quanto fatturato: prestazioni, quantità, prezzi unitari',
        'L’importo totale e la valuta',
        'Le condizioni di pagamento: termine e coordinate bancarie, idealmente come QR-fattura',
      ],
    },
    {
      type: 'callout',
      title: 'Se è assoggettato all’IVA',
      text: 'Aggiunga il numero IDI seguito dalla menzione IVA (CHE-123.456.789 IVA), l’aliquota applicata e l’importo dell’IVA. Se non è assoggettato, non indichi alcuna IVA: un importo IVA indicato su una fattura è dovuto all’AFC, anche senza iscrizione.',
    },
    { type: 'h2', text: 'La numerazione: semplice, ma senza eccezioni' },
    {
      type: 'p',
      text: 'Scelga un formato fin dall’inizio, per esempio 2026-001, 2026-002, e non lo cambi più. Una fattura annullata non sparisce: si corregge con una nota di credito. Una numerazione continua mostra alla fiduciaria e all’AFC che non manca nessuna fattura.',
    },
    { type: 'h2', text: 'La QR-fattura, per essere pagati prima' },
    {
      type: 'p',
      text: 'Dal 1° ottobre 2022 la QR-fattura sostituisce le vecchie polizze di versamento. Il cliente scansiona il codice con l’app della banca: importo, conto e riferimento sono compilati senza errori. Per lei, il riferimento indica subito quale fattura è stata pagata. Le serve solo un IBAN, idealmente un QR-IBAN fornito dalla banca.',
    },
    { type: 'h2', text: 'Termine di pagamento e ritardi' },
    {
      type: 'p',
      text: 'I 30 giorni sono un’usanza, non un obbligo: senza accordo una fattura è in linea di principio esigibile subito. Indichi quindi sempre un termine chiaro. Se il cliente non paga, spesso basta un sollecito cortese; poi vengono la diffida, la messa in mora e l’esecuzione. Dopo la messa in mora si può chiedere un interesse di mora del 5 % all’anno.',
    },
    { type: 'h2', text: 'Gli errori che costano cari all’inizio' },
    {
      type: 'list',
      items: [
        'Fatturare tardi: ogni settimana di attesa sposta di altrettanto l’incasso',
        'Descrizioni vaghe («lavori diversi») che aprono la porta alle contestazioni',
        'Indicare l’IVA senza essere assoggettati',
        'Fare le fatture con un programma di videoscrittura, senza numerazione affidabile né controllo dei pagamenti',
        'Non conservare una copia: le fatture si conservano dieci anni',
      ],
    },
    {
      type: 'linklist',
      title: 'Per approfondire',
      items: [
        { label: 'Indicazioni obbligatorie di una fattura svizzera con IVA', slug: 'mentions-obligatoires-facture-suisse-tva' },
        { label: 'QR-fattura: cosa sapere', slug: 'qr-facture-obligatoire-2026' },
        { label: 'Sollecitare una fattura non pagata senza perdere il cliente', slug: 'relancer-client-facture-impayee-sans-perdre-client' },
        { label: 'IVA: quando deve iscriversi una nuova azienda?', slug: 'tva-nouvelle-entreprise-assujettissement' },
      ],
    },
    {
      type: 'cta',
      title: 'La prima fattura in due minuti',
      text: 'Cantia crea fatture corrette con QR-fattura, numerazione automatica e IVA giusta, invia i solleciti e le mostra cosa resta da incassare. 14 giorni di prova gratuita, senza impegno.',
      buttonLabel: 'Provare Cantia gratis',
    },
  ],
  faq: [
    {
      question: 'Serve un numero IVA per fare una fattura in Svizzera?',
      answer:
        'No. Un’azienda non assoggettata fattura senza IVA e senza numero IVA. Il numero IDI con la menzione IVA è obbligatorio solo per le aziende assoggettate.',
    },
    {
      question: 'La QR-fattura è obbligatoria?',
      answer:
        'È l’unica polizza di pagamento svizzera dal 1° ottobre 2022. Si può essere pagati con un semplice bonifico, ma la QR-fattura evita errori e accelera i pagamenti.',
    },
    {
      question: 'Per quanto tempo si conservano le fatture?',
      answer: 'Dieci anni, come gli altri giustificativi contabili. La conservazione elettronica è ammessa.',
    },
  ],
  relatedSlugs: ['mentions-obligatoires-facture-suisse-tva', 'qr-facture-obligatoire-2026', 'tva-nouvelle-entreprise-assujettissement'],
};
