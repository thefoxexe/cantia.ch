import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'tva-nouvelle-entreprise-assujettissement',
  question: 'Quando deve iscriversi all’IVA una nuova azienda in Svizzera?',
  title: 'IVA: quando deve iscriversi una nuova azienda in Svizzera',
  description:
    'Soglia di CHF 100’000, stima del primo anno, iscrizione volontaria, fatture con o senza IVA: ciò che ogni nuova azienda svizzera deve sapere sull’IVA.',
  excerpt:
    'L’IVA non dipende dalla forma giuridica ma dalla cifra d’affari. E per un’azienda che parte, decide la stima del primo anno.',
  category: 'Juridique & normes',
  keywords: ['IVA nuova azienda', 'assoggettamento IVA Svizzera', 'soglia IVA 100000', 'iscrizione IVA AFC', 'fattura senza IVA', 'non assoggettato IVA'],
  publishedAt: '2026-12-09',
  readMinutes: 6,
  blocks: [
    {
      type: 'p',
      text: 'In Svizzera un’azienda diventa assoggettata all’IVA quando la cifra d’affari derivante da prestazioni imponibili raggiunge CHF 100’000 all’anno. Vale per la ditta individuale come per la Sagl o la SA, e per tutti i settori. La forma giuridica non cambia nulla: conta solo la cifra d’affari.',
    },
    { type: 'stat', value: 'CHF 100’000', label: 'di cifra d’affari annua: la soglia da cui l’IVA diventa obbligatoria' },
    { type: 'h2', text: 'Il primo anno si ragiona su una stima' },
    {
      type: 'p',
      text: 'Un’azienda nuova non ha ancora una cifra d’affari annua. Bisogna quindi stimare: se prevede di superare CHF 100’000 nei primi dodici mesi di attività, è assoggettata fin dall’inizio. Se resta sotto, è esentata dall’IVA e verifica alla fine di ogni anno se la soglia è stata raggiunta. Appena succede, deve annunciarsi all’Amministrazione federale delle contribuzioni (AFC).',
    },
    {
      type: 'callout',
      title: 'L’errore classico',
      text: 'Non tenere d’occhio la cifra d’affari nell’anno di crescita. Se la soglia viene superata senza annuncio, l’AFC può chiedere l’IVA retroattivamente, calcolata su importi già incassati senza IVA, quindi sul suo margine.',
    },
    { type: 'h2', text: 'Iscriversi volontariamente: conviene?' },
    {
      type: 'p',
      text: 'Un’azienda sotto la soglia può rinunciare all’esenzione e iscriversi volontariamente. Il vantaggio: recupera l’IVA pagata su acquisti e investimenti (imposta precedente), utile se parte con materiale, un veicolo o merce. Lo svantaggio: i prezzi per i clienti privati aumentano dell’IVA e deve fare rendiconti regolari.',
    },
    {
      type: 'list',
      items: [
        'Clienti soprattutto aziende assoggettate: l’iscrizione volontaria è spesso neutra per loro, perché recuperano l’IVA',
        'Clienti soprattutto privati: restare non assoggettato le mantiene un prezzo più basso finché è sotto la soglia',
        'Grandi investimenti all’avvio: l’iscrizione volontaria permette di recuperare l’IVA pagata',
      ],
    },
    { type: 'h2', text: 'Cosa cambia sulle fatture' },
    {
      type: 'table',
      headers: ['', 'Non assoggettato', 'Assoggettato'],
      rows: [
        ['IVA sulla fattura', 'Nessuna: non indicare mai l’IVA', 'Aliquota e importo IVA obbligatori'],
        ['Numero', 'Nessun numero IVA', 'Numero IDI seguito dalla menzione IVA (CHE-…IVA)'],
        ['Aliquote 2026', '—', '8,1 % (normale), 2,6 % (ridotta), 3,8 % (alloggio)'],
        ['Rendiconti', 'Nessuno', 'Di regola trimestrali (metodo effettivo) o semestrali (aliquote saldo)'],
      ],
    },
    {
      type: 'p',
      text: 'Un punto importante: un’azienda non assoggettata non deve mai indicare l’IVA sulle fatture. Se lo fa, deve versare all’AFC l’importo indicato, anche senza essere iscritta.',
    },
    { type: 'h2', text: 'Metodo effettivo o aliquote saldo' },
    {
      type: 'p',
      text: 'Una volta assoggettato, sceglie il metodo di rendiconto. Il metodo effettivo deduce l’IVA realmente pagata sugli acquisti. Il metodo delle aliquote saldo applica un’aliquota forfettaria per settore sulla cifra d’affari, con rendiconto semestrale: spesso è più semplice per una piccola azienda che acquista poco.',
    },
    {
      type: 'linklist',
      title: 'Per approfondire',
      items: [
        { label: 'Metodo effettivo o aliquote saldo: quale scegliere', slug: 'tva-methode-effective-ou-tdfn-batiment' },
        { label: 'Scadenze del rendiconto IVA: il calendario', slug: 'delai-declaration-tva-suisse-calendrier' },
        { label: 'Indicazioni obbligatorie su una fattura svizzera', slug: 'mentions-obligatoires-facture-suisse-tva' },
        { label: 'Ditta individuale o Sagl: quale forma scegliere', slug: 'raison-individuelle-ou-sarl-suisse' },
      ],
    },
    {
      type: 'cta',
      title: 'Con o senza IVA, fatture corrette',
      text: 'In Cantia indica una volta se la sua azienda è assoggettata. Preventivi e fatture mostrano allora l’IVA e il numero, oppure nessuna IVA, senza rischio di errore. La cifra d’affari è seguita in continuo per vedere arrivare la soglia.',
      buttonLabel: 'Provare Cantia gratis',
    },
  ],
  faq: [
    {
      question: 'Da quale cifra d’affari si paga l’IVA in Svizzera?',
      answer:
        'Da CHF 100’000 di cifra d’affari annua derivante da prestazioni imponibili. Una nuova azienda che prevede di superarla nei primi dodici mesi è assoggettata fin dall’inizio.',
    },
    {
      question: 'Un’azienda non assoggettata può fatturare l’IVA?',
      answer:
        'No. Se indica l’IVA su una fattura, deve versarla all’AFC anche senza essere iscritta. Un’azienda non assoggettata fattura i prezzi senza IVA.',
    },
    {
      question: 'Ci si può iscrivere all’IVA sotto la soglia di CHF 100’000?',
      answer:
        'Sì, rinunciando all’esenzione. Conviene soprattutto per recuperare l’IVA su investimenti importanti o quando i clienti sono aziende assoggettate.',
    },
  ],
  relatedSlugs: ['raison-individuelle-ou-sarl-suisse', 'faire-une-facture-suisse-independant', 'tva-methode-effective-ou-tdfn-batiment'],
};
