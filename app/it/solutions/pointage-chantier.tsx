import { forceLocale } from '../../../lib/translations';
import { SolutionPage } from '../../../components/SolutionPage';
import { ModuleMockup } from '../../../components/solutions/ModuleMockup';

forceLocale('it');

export default function PointageChantierSolutionPageIt() {
  return (
    <SolutionPage
      kicker="Timbratura in cantiere"
      title="«Arrivo», «Esco»: le ore del cantiere si registrano da sole"
      subtitle="La sera nessuno ricorda esattamente l'ora di arrivo. Con Cantia ogni collaboratore timbra sul cantiere dal telefono arrivando e uscendo. La riga delle ore viene creata all'uscita, sul cantiere giusto, pronta per i salari e la redditività."
      visual={<ModuleMockup kind="pointage-chantier" />}
      features={[
        { icon: 'log-in', title: "Un pulsante all'arrivo", text: "Aprite il cantiere in Cantia e toccate «Arrivo». L'ora viene annotata, nient'altro da compilare." },
        { icon: 'log-out', title: "Un pulsante all'uscita", text: "«Esco» registra la riga delle ore con l'ora di arrivo, di uscita e la durata, su questo cantiere." },
        { icon: 'home', title: "Uscire dalla home", text: "La timbratura in corso appare anche nella home dell'app: per uscire non serve riaprire il cantiere." },
        { icon: 'map-pin', title: "Posizione al momento della timbratura, se autorizzata", text: "Se il telefono lo consente, la posizione viene registrata all'arrivo e all'uscita. Mai nel mezzo. Senza posizione la timbratura funziona comunque." },
        { icon: 'repeat', title: "Nessuna doppia timbratura", text: "Una sola timbratura aperta per persona: un doppio tocco non crea due arrivi. Una timbratura avviata per errore si annulla senza registrare ore." },
        { icon: 'clock', title: "Le stesse ore dell'inserimento manuale", text: "Le ore timbrate arrivano in Ore e spese, accanto a quelle inserite a mano, e si correggono allo stesso modo." },
        { icon: 'trending-up', title: "Per salari e redditività", text: "Queste ore servono per le buste paga e per il costo della manodopera di ogni cantiere nel modulo Redditività." },
      ]}
      steps={[
        { title: "Arrivate in cantiere", text: "Apritelo in Cantia e toccate «Arrivo»." },
        { title: "Lavorate", text: "Il tempo sul posto appare nel cantiere e nella home." },
        { title: "Ripartite", text: "Toccate «Esco»: la riga delle ore viene registrata." },
      ]}
      faq={[
        { question: "Come si timbra su un cantiere con Cantia?", answer: "Aprite il cantiere nell'app e toccate «Arrivo» quando arrivate, poi «Esco» quando uscite. Cantia crea la riga delle ore con l'ora di arrivo, di uscita e la durata." },
        { question: "La posizione dei dipendenti viene seguita?", answer: "No. La posizione viene registrata solo all'arrivo e all'uscita, e solo se il telefono lo consente. Non viene mai seguita tra questi due momenti." },
        { question: "Si può correggere un orario timbrato?", answer: "Sì. Le ore timbrate si trovano in Ore e spese, con quelle inserite a mano, e si correggono allo stesso modo." },
        { question: "Cosa fare se si è timbrato per errore?", answer: "La timbratura in corso si può annullare: in quel caso non viene registrata nessuna ora." },
        { question: "In quale piano è disponibile la timbratura?", answer: "La timbratura fa parte del modulo HR & Salari, disponibile dal piano Équipe." },
        { question: "Chi vede le timbrature?", answer: "Ogni persona vede le proprie. Chi gestisce i salari vede quelle della squadra." },
      ]}
      related={[
        { href: '/it/solutions/rh-salaires', label: "HR & Salari" },
        { href: '/it/solutions/rentabilite', label: "Redditività per cantiere" },
        { href: '/it/solutions/planning', label: "Pianificazione della squadra" },
      ]}
      closingTitle="Ore giuste, senza pensarci la sera"
      closingText="La timbratura è inclusa nel modulo HR & Salari, dal piano Équipe."
    />
  );
}
