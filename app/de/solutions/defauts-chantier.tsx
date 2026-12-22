import { forceLocale } from '../../../lib/translations';
import { SolutionPage } from '../../../components/SolutionPage';
import { ModuleMockup } from '../../../components/solutions/ModuleMockup';

forceLocale('de');

export default function DefautsChantierSolutionPageDe() {
  return (
    <SolutionPage
      kicker="Mängelmanagement"
      title="Jeder Mangel erfasst, zugewiesen und bis zur Behebung verfolgt"
      subtitle="Eine gerissene Fuge, eine Steckdose ohne Abdeckung, eine Malerausbesserung: Auf der Baustelle sieht man sie im Vorbeigehen und vergisst sie am Abend. In Cantia machen Sie ein Foto und halten fest, wo der Mangel ist, wer ihn behebt und bis wann. Die Liste bleibt bis zur Abnahme aktuell."
      visual={<ModuleMockup kind="defauts-chantier" />}
      features={[
        { icon: 'camera', title: 'Ein Foto, ein Satz, erfasst', text: 'Fotografieren Sie den Mangel mit dem Telefon, schreiben Sie, was nicht stimmt und wo: «1. OG, Badezimmer». Kein Formular auszufüllen.' },
        { icon: 'user', title: 'Ein bestimmter Verantwortlicher', text: 'Weisen Sie den Mangel jemandem aus Ihrem Team oder einem Subunternehmer der Baustelle zu. Alle wissen, was sie nachbessern müssen.' },
        { icon: 'clock', title: 'Eine Frist, und Verspätungen sichtbar', text: 'Legen Sie fest, bis wann der Mangel behoben sein muss. Überfällige Mängel stehen zuoberst und erscheinen rot.' },
        { icon: 'check-circle', title: 'Offen, behoben, abgenommen', text: 'Der Handwerker markiert den Mangel als behoben, der Bauleiter prüft und schliesst ihn ab. Die Daten von Behebung und Abnahme bleiben gespeichert.' },
        { icon: 'hash', title: 'Pro Baustelle nummeriert', text: 'Jeder Mangel erhält eine Nummer auf seiner Baustelle (#1, #2, #3…). Am Telefon mit dem Kunden oder dem Subunternehmer sprechen alle vom selben.' },
        { icon: 'filter', title: 'Was noch offen ist, auf einen Blick', text: 'Filtern Sie nach offen, behoben und abgenommen. In der Baustelle zeigt die Kachel Mängel die Zahl der noch offenen Mängel.' },
        { icon: 'lock', title: 'Die richtigen Personen, die richtigen Rechte', text: 'Wer Zugriff auf die Baustelle hat, kann einen Mangel erfassen und als behoben markieren. Löschen dürfen nur, wer die Baustellen verwaltet, oder wer ihn erfasst hat.' },
      ]}
      steps={[
        { title: 'Mangel vor Ort erfassen', text: 'Öffnen Sie die Baustelle, tippen Sie auf Mängel, machen Sie das Foto und beschreiben Sie ihn in wenigen Worten.' },
        { title: 'Bestimmen, wer behebt', text: 'Ein Teammitglied oder ein Subunternehmer, mit Frist.' },
        { title: 'Prüfen und abschliessen', text: 'Nach der Behebung vor Ort kontrollieren und den Mangel auf «abgenommen» setzen.' },
      ]}
      faq={[
        { question: 'Wozu dient das Mängelmanagement in Cantia?', answer: 'Damit festgestellte Mängel auf einer Baustelle nicht mehr vergessen gehen. Jeder Mangel wird mit Foto, Ort, Verantwortlichem und Frist erfasst und verfolgt, bis er behoben und abgenommen ist.' },
        { question: 'Kann man einen Mangel einem Subunternehmer zuweisen?', answer: 'Ja. Verantwortlich kann eine Person Ihres Teams oder eine Firma aus Ihren Subunternehmern sein.' },
        { question: 'Wer kann einen Mangel erfassen?', answer: 'Alle, die in Cantia Zugriff auf die Baustelle haben, auch die Handwerker. Oft sehen sie die Mängel zuerst.' },
        { question: 'Wie sieht man überfällige Mängel?', answer: 'Ein offener Mangel, dessen Frist abgelaufen ist, erscheint rot und steht zuoberst in der Liste der Baustelle.' },
        { question: 'Braucht es ein bestimmtes Abo?', answer: 'Nein, das Mängelmanagement ist in allen Cantia-Abos enthalten, auf dem Telefon wie auf dem Computer.' },
        { question: 'Hilft es bei der Bauabnahme?', answer: 'Ja: Vor der Abnahme zeigt die Liste, was noch zu beheben ist. Danach erfassen Sie die Vorbehalte des Kunden als Mängel und verfolgen ihre Behebung.' },
        { question: "Wie aktiviert man das Mängelmanagement auf einer Baustelle?", answer: "Das Mängelmanagement wird pro Baustelle in deren Einstellungen aktiviert. Sie können es auch unter Einstellungen › Module ankreuzen, damit es auf neuen Baustellen von Anfang an aktiv ist." },
      ]}
      related={[
        { href: '/de/solutions/rapports-chantier', label: 'Baustellenrapporte' },
        { href: '/de/solutions/planning', label: 'Teamplanung' },
        { href: '/de/solutions/travaux-supplementaires', label: 'Zusatzarbeiten' },
      ]}
      closingTitle="Kein Mangel geht mehr zwischen zwei Baustellenbesuchen vergessen"
      closingText="Das Mängelmanagement ist in allen Cantia-Abos enthalten."
    />
  );
}
