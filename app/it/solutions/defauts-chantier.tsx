import { forceLocale } from '../../../lib/translations';
import { SolutionPage } from '../../../components/SolutionPage';
import { ModuleMockup } from '../../../components/solutions/ModuleMockup';

forceLocale('it');

export default function DefautsChantierSolutionPageIt() {
  return (
    <SolutionPage
      kicker="Gestione dei difetti"
      title="Ogni difetto rilevato, assegnato e seguito fino alla correzione"
      subtitle="Una fuga crepata, una presa senza placca, un ritocco di pittura: in cantiere si notano passando e la sera sono dimenticati. In Cantia scattate una foto e indicate dove si trova, chi lo corregge ed entro quando. L'elenco resta aggiornato fino al collaudo."
      visual={<ModuleMockup kind="defauts-chantier" />}
      features={[
        { icon: 'camera', title: 'Una foto, una frase, ed è rilevato', text: 'Dal telefono fotografate il difetto e scrivete cosa non va e dove si trova: «1° piano, bagno». Nessun modulo da compilare.' },
        { icon: 'user', title: 'Un responsabile designato', text: 'Assegnate il difetto a qualcuno della vostra squadra o a un subappaltatore del cantiere. Ognuno sa cosa deve riprendere.' },
        { icon: 'clock', title: 'Una scadenza, e i ritardi in evidenza', text: 'Fissate la data entro cui il difetto va corretto. I difetti in ritardo salgono in cima all’elenco e appaiono in rosso.' },
        { icon: 'check-circle', title: 'Da correggere, corretto, verificato', text: 'L’operaio segna il difetto come corretto, il capocantiere lo verifica e lo chiude. Le date di correzione e di verifica restano registrate.' },
        { icon: 'hash', title: 'Numerati per cantiere', text: 'Ogni difetto riceve un numero sul suo cantiere (#1, #2, #3…). Al telefono con il cliente o il subappaltatore, tutti parlano dello stesso.' },
        { icon: 'filter', title: 'Cosa resta da fare, a colpo d’occhio', text: 'Filtrate tra da correggere, corretti e verificati. Nel cantiere, la casella Difetti mostra quanti difetti sono ancora aperti.' },
        { icon: 'lock', title: 'Le persone giuste, i diritti giusti', text: 'Chi ha accesso al cantiere può rilevare un difetto e segnarlo come corretto. Solo chi gestisce i cantieri, o chi l’ha rilevato, può eliminarlo.' },
      ]}
      steps={[
        { title: 'Rilevate il difetto sul posto', text: 'Aprite il cantiere, toccate Difetti, scattate la foto e descrivetelo in poche parole.' },
        { title: 'Designate chi corregge', text: 'Un membro della squadra o un subappaltatore, con una scadenza.' },
        { title: 'Verificate e chiudete', text: 'Una volta corretto, controllate sul posto e passate il difetto a «verificato».' },
      ]}
      faq={[
        { question: 'A cosa serve la gestione dei difetti in Cantia?', answer: 'A non dimenticare più i difetti constatati su un cantiere. Ogni difetto è rilevato con foto, posizione, responsabile e scadenza, poi seguito finché è corretto e verificato.' },
        { question: 'Si può assegnare un difetto a un subappaltatore?', answer: 'Sì. Il responsabile può essere una persona della vostra squadra o un’impresa registrata tra i vostri subappaltatori.' },
        { question: 'Chi può rilevare un difetto?', answer: 'Chiunque abbia accesso al cantiere in Cantia, compresi gli operai. Spesso sono loro a vedere i difetti per primi.' },
        { question: 'Come vedere i difetti in ritardo?', answer: 'Un difetto ancora da correggere con la scadenza superata appare in rosso e sale in cima all’elenco del cantiere.' },
        { question: 'Serve un piano particolare?', answer: 'No, la gestione dei difetti è inclusa in tutti i piani Cantia, sul telefono come sul computer.' },
        { question: 'È utile per il collaudo dei lavori?', answer: 'Sì: prima del collaudo l’elenco mostra cosa resta da correggere. Dopo, rilevate le riserve del cliente come difetti e ne seguite la soluzione.' },
        { question: "Come si attiva la gestione dei difetti su un cantiere?", answer: "La gestione dei difetti si attiva cantiere per cantiere, nelle impostazioni del cantiere. Potete anche selezionarla in Impostazioni › Moduli perché sia attiva fin da subito sui nuovi cantieri." },
      ]}
      related={[
        { href: '/it/solutions/rapports-chantier', label: 'Rapporti di cantiere' },
        { href: '/it/solutions/planning', label: 'Pianificazione della squadra' },
        { href: '/it/solutions/travaux-supplementaires', label: 'Lavori supplementari' },
      ]}
      closingTitle="Più nessun difetto dimenticato tra due passaggi in cantiere"
      closingText="La gestione dei difetti è inclusa in tutti i piani Cantia."
    />
  );
}
