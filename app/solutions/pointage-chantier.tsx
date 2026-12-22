import { SolutionPage } from '../../components/SolutionPage';
import { ModuleMockup } from '../../components/solutions/ModuleMockup';

// Pointage « J'arrive » / « Je pars »: components/ClockCard (table clock_sessions).
export default function PointageChantierSolutionPage() {
  return (
    <SolutionPage
      kicker="Pointage sur chantier"
      title="« J'arrive », « Je pars » : les heures du chantier se notent toutes seules"
      subtitle="Le soir, personne ne se souvient exactement de l'heure d'arrivée. Avec Cantia, chaque collaborateur pointe sur le chantier depuis son téléphone en arrivant et en partant. La ligne d'heures est créée au départ, sur le bon chantier, prête pour les salaires et la rentabilité."
      visual={<ModuleMockup kind="pointage-chantier" />}
      features={[
        { icon: 'log-in', title: "Un bouton en arrivant", text: "Ouvrez le chantier dans Cantia et touchez « J'arrive ». L'heure est notée, rien d'autre à remplir." },
        { icon: 'log-out', title: "Un bouton en partant", text: "« Je pars » enregistre la ligne d'heures avec l'heure d'arrivée, l'heure de départ et la durée, sur ce chantier." },
        { icon: 'home', title: "Partir depuis l'accueil", text: "Le pointage en cours s'affiche aussi sur l'accueil de l'application : pas besoin de rouvrir le chantier pour partir." },
        { icon: 'map-pin', title: "Position au moment du pointage, si autorisée", text: "Si le téléphone l'autorise, la position est enregistrée au moment d'arriver et de partir. Jamais entre les deux. Sans elle, le pointage fonctionne quand même." },
        { icon: 'repeat', title: "Pas de double pointage", text: "Un seul pointage ouvert par personne : un double appui ne crée pas deux arrivées. Un pointage lancé par erreur s'annule sans laisser d'heures." },
        { icon: 'clock', title: "Les mêmes heures que la saisie manuelle", text: "Les heures pointées arrivent dans Heures & frais, à côté des heures saisies à la main, et se corrigent de la même façon." },
        { icon: 'trending-up', title: "Pour les salaires et la rentabilité", text: "Ces heures servent aux fiches de salaire et au coût de main-d'œuvre de chaque chantier dans le module Rentabilité." },
      ]}
      steps={[
        { title: "Arrivez sur le chantier", text: "Ouvrez-le dans Cantia et touchez « J'arrive »." },
        { title: "Travaillez", text: "Le temps sur place s'affiche dans le chantier et sur l'accueil." },
        { title: "Repartez", text: "Touchez « Je pars » : la ligne d'heures est enregistrée." },
      ]}
      faq={[
        { question: "Comment pointer sur un chantier avec Cantia ?", answer: "Ouvrez le chantier dans l'application et touchez « J'arrive » en arrivant, puis « Je pars » en partant. Cantia crée la ligne d'heures avec l'heure d'arrivée, de départ et la durée." },
        { question: "La position des employés est-elle suivie ?", answer: "Non. La position n'est enregistrée qu'au moment d'arriver et de partir, et seulement si le téléphone l'autorise. Elle n'est jamais suivie entre ces deux moments." },
        { question: "Peut-on corriger une heure pointée ?", answer: "Oui. Les heures pointées se retrouvent dans Heures & frais, avec les heures saisies à la main, et se corrigent de la même façon." },
        { question: "Que faire si on a pointé par erreur ?", answer: "Le pointage en cours peut être annulé : aucune heure n'est alors enregistrée." },
        { question: "Dans quel plan le pointage est-il disponible ?", answer: "Le pointage fait partie du module RH & Salaires, disponible à partir du plan Équipe." },
        { question: "Qui voit les pointages ?", answer: "Chaque personne voit les siens. Ceux qui gèrent les salaires voient ceux de l'équipe." },
      ]}
      related={[
        { href: '/solutions/rh-salaires', label: "RH & Salaires" },
        { href: '/solutions/rentabilite', label: "Rentabilité par chantier" },
        { href: '/solutions/planning', label: "Planning d'équipe" },
      ]}
      closingTitle="Des heures justes, sans y penser le soir"
      closingText="Le pointage est inclus dans le module RH & Salaires, à partir du plan Équipe."
    />
  );
}
