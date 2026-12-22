import { forceLocale } from '../../../lib/translations';
import { SolutionPage } from '../../../components/SolutionPage';
import { ModuleMockup } from '../../../components/solutions/ModuleMockup';

forceLocale('de');

export default function PointageChantierSolutionPageDe() {
  return (
    <SolutionPage
      kicker="Zeiterfassung auf der Baustelle"
      title="«Ich komme», «Ich gehe»: Die Stunden der Baustelle erfassen sich von selbst"
      subtitle="Am Abend weiss niemand mehr genau, wann er angekommen ist. Mit Cantia stempelt jede Mitarbeiterin und jeder Mitarbeiter beim Kommen und Gehen auf der Baustelle mit dem Telefon ein. Die Stundenzeile wird beim Gehen erstellt, auf der richtigen Baustelle, bereit für Löhne und Rentabilität."
      visual={<ModuleMockup kind="pointage-chantier" />}
      features={[
        { icon: 'log-in', title: "Ein Knopf beim Ankommen", text: "Öffnen Sie die Baustelle in Cantia und tippen Sie auf «Ich komme». Die Zeit wird festgehalten, sonst ist nichts auszufüllen." },
        { icon: 'log-out', title: "Ein Knopf beim Gehen", text: "«Ich gehe» speichert die Stundenzeile mit Ankunftszeit, Gehzeit und Dauer auf dieser Baustelle." },
        { icon: 'home', title: "Vom Start aus gehen", text: "Die laufende Stempelung erscheint auch auf der Startseite der App: Zum Gehen muss die Baustelle nicht wieder geöffnet werden." },
        { icon: 'map-pin', title: "Standort beim Stempeln, falls erlaubt", text: "Wenn das Telefon es erlaubt, wird der Standort beim Kommen und Gehen gespeichert. Nie dazwischen. Ohne Standort funktioniert die Stempelung trotzdem." },
        { icon: 'repeat', title: "Keine doppelte Stempelung", text: "Pro Person ist nur eine Stempelung offen: Ein Doppeltipp erzeugt keine zwei Ankünfte. Eine versehentliche Stempelung lässt sich ohne Stunden abbrechen." },
        { icon: 'clock', title: "Dieselben Stunden wie bei der manuellen Erfassung", text: "Gestempelte Stunden landen in Stunden & Spesen, neben den von Hand erfassten, und werden gleich korrigiert." },
        { icon: 'trending-up', title: "Für Löhne und Rentabilität", text: "Diese Stunden fliessen in die Lohnabrechnungen und in die Arbeitskosten jeder Baustelle im Modul Rentabilität." },
      ]}
      steps={[
        { title: "Auf der Baustelle ankommen", text: "Öffnen Sie sie in Cantia und tippen Sie auf «Ich komme»." },
        { title: "Arbeiten", text: "Die Zeit vor Ort erscheint in der Baustelle und auf der Startseite." },
        { title: "Wieder gehen", text: "Tippen Sie auf «Ich gehe»: Die Stundenzeile wird gespeichert." },
      ]}
      faq={[
        { question: "Wie stempelt man mit Cantia auf einer Baustelle ein?", answer: "Öffnen Sie die Baustelle in der App und tippen Sie beim Ankommen auf «Ich komme», beim Gehen auf «Ich gehe». Cantia erstellt die Stundenzeile mit Ankunftszeit, Gehzeit und Dauer." },
        { question: "Wird der Standort der Mitarbeitenden verfolgt?", answer: "Nein. Der Standort wird nur beim Kommen und Gehen gespeichert, und nur wenn das Telefon es erlaubt. Dazwischen wird er nie verfolgt." },
        { question: "Kann man eine gestempelte Zeit korrigieren?", answer: "Ja. Gestempelte Stunden erscheinen in Stunden & Spesen, mit den manuell erfassten, und werden gleich korrigiert." },
        { question: "Was tun bei einer versehentlichen Stempelung?", answer: "Die laufende Stempelung lässt sich abbrechen: Es werden dann keine Stunden gespeichert." },
        { question: "In welchem Abo ist die Stempelung verfügbar?", answer: "Die Stempelung gehört zum Modul HR & Löhne, ab dem Abo Équipe." },
        { question: "Wer sieht die Stempelungen?", answer: "Jede Person sieht ihre eigenen. Wer die Löhne verwaltet, sieht die des Teams." },
      ]}
      related={[
        { href: '/de/solutions/rh-salaires', label: "HR & Löhne" },
        { href: '/de/solutions/rentabilite', label: "Rentabilität pro Baustelle" },
        { href: '/de/solutions/planning', label: "Teamplanung" },
      ]}
      closingTitle="Richtige Stunden, ohne am Abend daran zu denken"
      closingText="Die Stempelung ist im Modul HR & Löhne enthalten, ab dem Abo Équipe."
    />
  );
}
