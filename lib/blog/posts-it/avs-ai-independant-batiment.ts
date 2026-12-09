import { BlogPost } from '../types';

export const post: BlogPost = {
  slug: 'avs-ai-independant-batiment',
  question: 'Come funzionano i contributi AVS/AI per un indipendente dell’edilizia?',
  title: 'AVS/AI per un indipendente dell’edilizia: come funziona',
  description:
    'Contributi AVS/AI/IPG di un indipendente nel 2026: 10 % da CHF 60’500 di reddito, tavola scalare dal 5,371 % al 9,321 % al di sotto, minimo CHF 530. La guida e la tavola ufficiale.',
  excerpt:
    'L’AVS/AI non è un’opzione per un indipendente, a differenza del 2° pilastro. E l’aliquota che Le viene applicata dipende da una soglia che quasi nessuno conosce.',
  category: 'Juridique & normes',
  keywords: ['avs', 'ai', 'indipendente', 'contributi', 'cassa di compensazione', 'reddito netto'],
  publishedAt: '2026-09-10',
  updatedAt: '2026-12-09',
  readMinutes: 7,
  blocks: [
    {
      type: 'p',
      text: 'Mettersi in proprio nell’edilizia comporta l’affiliazione obbligatoria all’AVS, all’AI e alle IPG. L’obbligo contributivo inizia il 1° gennaio successivo al 17° compleanno e vale qualunque sia la cifra d’affari. È uno dei rari punti mai facoltativi per un indipendente svizzero.',
    },
    { type: 'h2', text: 'Su quale base si calcola davvero il contributo' },
    {
      type: 'p',
      text: 'Un dipendente versa contributi sul salario lordo, e il datore di lavoro ne paga la metà. Un indipendente paga da solo la totalità, sul reddito effettivo della sua attività nell’anno: l’utile netto, prima delle imposte. La cassa di compensazione parte dal reddito netto della tassazione fiscale, vi aggiunge i contributi AVS personali già dedotti e sottrae un interesse sul capitale proprio investito nell’azienda.',
    },
    {
      type: 'p',
      text: 'Durante l’anno la cassa fattura acconti provvisori basati sul reddito stimato. I contributi definitivi sono fissati più tardi, in base alla tassazione fiscale, spesso uno o due anni dopo: la cassa fattura allora la differenza o la rimborsa.',
    },
    { type: 'h2', text: 'La tavola 2026 degli indipendenti' },
    {
      type: 'p',
      text: 'L’aliquota piena è del 10 %: 8,1 % per l’AVS, 1,4 % per l’AI e 0,5 % per le IPG. Si applica da CHF 60’500 di reddito annuo. Al di sotto, una tavola scalare riduce l’aliquota a scaglioni, fino al 5,371 % tra CHF 10’100 e 17’600.',
    },
    {
      type: 'table',
      headers: ['Reddito annuo dell’attività', 'Aliquota AVS/AI/IPG'],
      rows: [
        ['Meno di CHF 10’100', 'Contributo minimo CHF 530 all’anno'],
        ['Da CHF 10’100 a 17’600', '5,371 %'],
        ['Da CHF 17’600 a 23’000', '5,494 %'],
        ['Da CHF 23’000 a 25’500', '5,617 %'],
        ['Da CHF 25’500 a 28’000', '5,741 %'],
        ['Da CHF 28’000 a 30’500', '5,864 %'],
        ['Da CHF 30’500 a 33’000', '5,987 %'],
        ['Da CHF 33’000 a 35’500', '6,235 %'],
        ['Da CHF 35’500 a 38’000', '6,481 %'],
        ['Da CHF 38’000 a 40’500', '6,728 %'],
        ['Da CHF 40’500 a 43’000', '6,976 %'],
        ['Da CHF 43’000 a 45’500', '7,222 %'],
        ['Da CHF 45’500 a 48’000', '7,469 %'],
        ['Da CHF 48’000 a 50’500', '7,840 %'],
        ['Da CHF 50’500 a 53’000', '8,209 %'],
        ['Da CHF 53’000 a 55’500', '8,580 %'],
        ['Da CHF 55’500 a 58’000', '8,951 %'],
        ['Da CHF 58’000 a 60’500', '9,321 %'],
        ['Da CHF 60’500', '10 % (AVS 8,1 %, AI 1,4 %, IPG 0,5 %)'],
      ],
    },
    {
      type: 'callout',
      title: 'Un esempio in cifre',
      text: 'Con un reddito di CHF 40’000 l’aliquota è del 6,728 %: CHF 2’691.20 di contributi all’anno, cioè circa CHF 673 per trimestre. Con CHF 80’000, l’aliquota piena del 10 % dà CHF 8’000. Si aggiungono le spese amministrative della cassa, al massimo il 5 % dei contributi.',
    },
    { type: 'h2', text: 'Un contributo minimo, anche con un reddito basso' },
    {
      type: 'p',
      text: 'Sotto CHF 10’100 di reddito è dovuto il contributo minimo di CHF 530 all’anno. Preserva i diritti alla rendita ed evita lacune contributive che riducono una futura rendita di vecchiaia. Se l’attività indipendente è accessoria e non supera CHF 2’500 all’anno, i contributi sono riscossi solo su vostra richiesta.',
    },
    { type: 'h2', text: 'Affiliarsi e pagare, senza aspettare' },
    {
      type: 'list',
      items: [
        'Annunciarsi alla cassa di compensazione cantonale o alla cassa professionale del proprio settore dall’inizio dell’attività',
        'Dare una stima realistica del reddito del primo anno: gli acconti si basano su di essa',
        'Pagare ogni acconto entro 10 giorni dalla fine del trimestre, per il primo quindi al più tardi il 10 aprile',
        'Segnalare alla cassa ogni variazione importante del reddito: se gli acconti non raggiungono il 75 % dei contributi definitivi, sono dovuti interessi di mora del 5 %',
      ],
    },
    { type: 'h2', text: 'Dopo l’età di riferimento' },
    {
      type: 'p',
      text: 'Un indipendente che continua a lavorare dopo l’età di riferimento versa ancora contributi, ma solo sulla parte del reddito che supera la franchigia di CHF 16’800 all’anno. Può rinunciare alla franchigia per migliorare la rendita.',
    },
    { type: 'h2', text: 'AVS/AI non è la LPP' },
    {
      type: 'p',
      text: 'L’AVS/AI/IPG (1° pilastro) è obbligatoria per ogni indipendente. Il 2° pilastro (LPP) invece no: un indipendente può affiliarsi volontariamente, ma non vi è tenuto. Un indipendente non è nemmeno assicurato contro la disoccupazione, né obbligatoriamente contro gli infortuni. È la confusione più frequente, e merita un articolo a sé.',
    },
    {
      type: 'cta',
      title: 'I vostri redditi reali, senza approssimazioni',
      text: 'Cantia segue preventivi, fatture, incassi e spese nello stesso posto: una base molto più affidabile per stimare il reddito su cui la cassa calcolerà i vostri acconti.',
      buttonLabel: 'Provare Cantia 14 giorni',
    },
  ],
  faq: [
    {
      question: 'Da quando un indipendente deve versare contributi AVS/AI?',
      answer:
        'Dal 1° gennaio successivo al 17° compleanno, se esercita un’attività lucrativa. L’obbligo termina con la cessazione di ogni attività lucrativa; dopo l’età di riferimento si applica una franchigia di CHF 16’800 all’anno.',
    },
    {
      question: 'Qual è l’aliquota dei contributi AVS di un indipendente nel 2026?',
      answer:
        'Il 10 % da CHF 60’500 di reddito annuo (AVS 8,1 %, AI 1,4 %, IPG 0,5 %). Tra CHF 10’100 e 60’500 la tavola scalare va dal 5,371 % al 9,321 %. Si aggiungono le spese amministrative della cassa, al massimo il 5 % dei contributi.',
    },
    {
      question: 'Bisogna versare contributi anche con un reddito molto basso?',
      answer:
        'Sì. Sotto CHF 10’100 di reddito è dovuto il contributo minimo di CHF 530 all’anno. Solo un’attività accessoria che rende al massimo CHF 2’500 all’anno è soggetta ai contributi unicamente su richiesta.',
    },
  ],
  relatedSlugs: [
    'lpp-deuxieme-pilier-independant-batiment',
    'calculer-heures-travail-ouvrier-minutes-decimales',
    'sous-traitant-batiment-suisse-contrat-facturation',
  ],
};
