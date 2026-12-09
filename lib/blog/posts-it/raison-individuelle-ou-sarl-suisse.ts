import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'raison-individuelle-ou-sarl-suisse',
  question: 'Ditta individuale o Sagl: quale forma giuridica scegliere per aprire un’azienda in Svizzera?',
  title: 'Ditta individuale o Sagl: quale forma scegliere in Svizzera',
  description:
    'Responsabilità, capitale, imposte, AVS, contabilità e costi: il confronto concreto tra ditta individuale e Sagl per avviare la propria azienda in Svizzera.',
  excerpt:
    'La ditta individuale si apre in un giorno, la Sagl protegge il patrimonio privato. La scelta giusta dipende soprattutto dal rischio e dall’utile, non dall’immagine.',
  category: 'Juridique & normes',
  keywords: ['ditta individuale o Sagl', 'forma giuridica Svizzera', 'aprire una Sagl', 'impresa individuale Svizzera', 'mettersi in proprio', 'aprire un’azienda in Svizzera'],
  publishedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'È la prima vera decisione quando ci si mette in proprio in Svizzera, in qualsiasi settore: consulenza, grafica, pulizie, artigianato o commercio. Le due forme più scelte all’avvio sono la ditta individuale (impresa individuale) e la Sagl. Esiste anche la SA, ma richiede più capitale e raramente è adatta a chi parte da solo.',
    },
    { type: 'h2', text: 'La differenza che conta davvero: la responsabilità' },
    {
      type: 'p',
      text: 'Nella ditta individuale lei e l’azienda siete la stessa cosa. Se un cliente non paga, se una controversia va male o se l’attività accumula debiti, rispondono i suoi beni privati: risparmi, auto, quota di un’abitazione. La Sagl è una persona giuridica distinta: in linea di principio risponde dei debiti solo il patrimonio della società. È il motivo principale per scegliere la Sagl, ben prima dell’immagine o delle imposte.',
    },
    {
      type: 'callout',
      title: 'La domanda giusta',
      text: 'Che cosa succede nel peggior caso realistico del suo mestiere? Un consiglio sbagliato, un danno presso un cliente, un grosso fornitore non pagato. Se quel caso può costare più di quanto è disposto a perdere personalmente, la Sagl, o almeno una buona assicurazione di responsabilità civile professionale, diventa la priorità.',
    },
    { type: 'h2', text: 'Il confronto punto per punto' },
    {
      type: 'table',
      headers: ['', 'Ditta individuale', 'Sagl'],
      rows: [
        ['Capitale minimo', 'Nessuno', 'CHF 20’000, interamente liberato'],
        ['Costituzione', 'Semplice, senza notaio', 'Atto pubblico dal notaio, statuti, iscrizione'],
        ['Registro di commercio', 'Obbligatorio da CHF 100’000 di cifra d’affari annua, facoltativo prima', 'Sempre obbligatorio'],
        ['Responsabilità', 'Illimitata, con i beni privati', 'Limitata al patrimonio della società'],
        ['Imposte', 'L’utile si aggiunge al reddito privato', 'Imposta sull’utile della società, più imposta sul suo salario e sui dividendi'],
        ['AVS', 'Contributi da indipendente sul reddito netto', 'Lei è dipendente della sua Sagl: contributi sul salario, quota del datore compresa'],
        ['Contabilità', 'Semplificata sotto CHF 500’000 di cifra d’affari (entrate, uscite, situazione patrimoniale)', 'Contabilità completa con bilancio e conto economico'],
        ['Costi di gestione', 'Bassi', 'Più alti: contabilità, chiusura, spesso fiduciaria'],
      ],
    },
    { type: 'h2', text: 'Quando basta la ditta individuale' },
    {
      type: 'list',
      items: [
        'Parte da solo, con pochi investimenti e pochi rischi finanziari',
        'L’utile dei primi anni resta modesto: l’imposizione come reddito privato è allora spesso la più conveniente',
        'Vuole testare l’attività prima di impegnare CHF 20’000 di capitale e le spese notarili',
        'Il suo mestiere comporta pochi rischi di responsabilità, oppure sono ben assicurati',
      ],
    },
    { type: 'h2', text: 'Quando la Sagl è la scelta migliore' },
    {
      type: 'list',
      items: [
        'L’attività muove importi elevati: grandi lavori, acquisti di merce, contratti importanti',
        'Si mette in società: la Sagl regola chiaramente le quote di ciascuno',
        'L’utile cresce: la società permette di trattenere una parte dell’utile nell’azienda, tassata all’aliquota della società',
        'I suoi clienti, spesso aziende o enti pubblici, preferiscono lavorare con una società iscritta',
      ],
    },
    {
      type: 'p',
      text: 'Passare più tardi dalla ditta individuale alla Sagl è possibile e frequente: molti partono da soli e trasformano l’azienda quando cifra d’affari e rischi aumentano. Si faccia consigliare da una fiduciaria al momento del passaggio, perché ha conseguenze fiscali.',
    },
    { type: 'h2', text: 'Ciò che non cambia con la forma giuridica' },
    {
      type: 'p',
      text: 'Qualunque forma scelga, le servono preventivi e fatture corretti, QR-fatture, il controllo dei pagamenti, e deve conservare i giustificativi per dieci anni. L’IVA dipende dalla cifra d’affari, non dalla forma giuridica: l’assoggettamento diventa obbligatorio da CHF 100’000 di cifra d’affari annua.',
    },
    {
      type: 'linklist',
      title: 'Per approfondire',
      items: [
        { label: 'IVA: quando deve iscriversi una nuova azienda?', slug: 'tva-nouvelle-entreprise-assujettissement' },
        { label: 'Fare una fattura in Svizzera quando si inizia', slug: 'faire-une-facture-suisse-independant' },
        { label: 'AVS/AI per un indipendente: come funziona', slug: 'avs-ai-independant-batiment' },
        { label: 'RC professionale: è obbligatoria?', slug: 'assurance-rc-professionnelle-batiment-obligatoire' },
      ],
    },
    {
      type: 'cta',
      title: 'Gli strumenti giusti dal primo cliente',
      text: 'Ditta individuale o Sagl, Cantia le offre dal primo giorno preventivi e fatture corretti, la QR-fattura e il controllo dei pagamenti. 14 giorni di prova gratuita.',
      buttonLabel: 'Provare Cantia gratis',
    },
  ],
  faq: [
    {
      question: 'Quanto serve per aprire una Sagl in Svizzera?',
      answer:
        'Un capitale sociale di almeno CHF 20’000, interamente liberato, più le spese notarili e di iscrizione al registro di commercio. La ditta individuale non richiede capitale minimo.',
    },
    {
      question: 'Una ditta individuale deve iscriversi al registro di commercio?',
      answer:
        'Sì, da CHF 100’000 di cifra d’affari annua. Sotto questa soglia l’iscrizione è facoltativa, ma può rassicurare i clienti e protegge il nome della ditta.',
    },
    {
      question: 'Si può passare dalla ditta individuale alla Sagl più tardi?',
      answer:
        'Sì, è frequente. L’azienda può essere trasformata quando cresce. Il passaggio ha conseguenze fiscali e sociali: lo faccia con una fiduciaria.',
    },
  ],
  relatedSlugs: ['tva-nouvelle-entreprise-assujettissement', 'faire-une-facture-suisse-independant', 'avs-ai-independant-batiment'],
};
