import { SolutionPage } from '../../components/SolutionPage';
import { ModuleMockup } from '../../components/solutions/ModuleMockup';
import { ProblemBand } from '../../components/solutions/ProblemBand';

export default function RapportsChantierSolutionPage() {
  return (
    <SolutionPage
      documentId="rapport"
      kicker="Rapports de chantier"
      title="Le rapport se rédige pendant que vous êtes encore sur le chantier"
      subtitle="Notes vocales, photos géolocalisées et messages du fil d'actualité : Cantia rassemble tout et en tire un rapport rédigé, structuré et prêt à envoyer, vous n'avez plus qu'à relire."
      visual={<ModuleMockup kind="rapports-chantier" />}
      afterFeatures={
        <ProblemBand
          eyebrow="Ce qu'un rapport bâclé vous coûte"
          headline="Sans preuve écrite, c'est votre parole contre celle du client."
          problems={[
            {
              icon: 'camera',
              problem: 'Des photos prises sans note ni date claire.',
              consequence: 'Six mois plus tard, impossible de dire quelle photo correspond à quelle étape du chantier.',
            },
            {
              icon: 'edit-3',
              problem: 'Un rapport rédigé de mémoire, le soir.',
              consequence: "Des détails oubliés, un avancement mal décrit. Le rapport ne protège plus personne.",
            },
            {
              icon: 'alert-triangle',
              problem: 'Un client qui conteste un délai ou une prestation.',
              consequence: 'Sans rapport daté et photographié, impossible de prouver ce qui a été fait et quand.',
            },
            {
              icon: 'clock',
              problem: "Un rapport qui n'arrive jamais au client.",
              consequence: "Sans envoi automatique, le client découvre l'avancement seulement à la fin, ou jamais.",
            },
          ]}
          reliefLabel="Avec Cantia"
          reliefItems={[
            'Photos géolocalisées et horodatées automatiquement',
            'Rapport rédigé par l’IA à partir de vos notes vocales, en quelques minutes',
            'Rapport daté et signé : preuve en cas de litige',
            'Envoi automatique au client selon la fréquence de votre choix',
          ]}
        />
      }
      features={[
        {
          icon: 'mic',
          title: 'Dicté à la voix',
          text: "Racontez ce qui s'est passé normalement. Cantia transcrit et le rédacteur IA en tire un texte professionnel, sans fautes ni tournures orales.",
        },
        {
          icon: 'message-square',
          title: 'Depuis le fil de chantier',
          text: "Les notes et messages vocaux échangés dans le fil d'actualité de l'équipe peuvent nourrir directement le rapport, sans tout retaper.",
        },
        {
          icon: 'camera',
          title: 'Photos géolocalisées',
          text: "Chaque photo garde sa position GPS et son horodatage, organisées automatiquement en grille dans le PDF.",
        },
        {
          icon: 'map',
          title: 'Localisation des photos',
          text: "Quand les photos sont prises à plusieurs endroits du chantier, un schéma de localisation relative les situe les unes par rapport aux autres.",
        },
        {
          icon: 'edit-3',
          title: 'Signature du rédacteur',
          text: "Le rapport porte la signature personnelle de la personne qui l'a rédigé, pas un tampon générique de l'entreprise.",
        },
        {
          icon: 'droplet',
          title: 'Un rendu pour tous les métiers',
          text: "Que vous soyez maçon, peintre, électricien ou géomètre, le même gabarit sobre s'adapte à votre couleur de marque.",
        },
      ]}
      steps={[
        { title: 'Notez sur le terrain', text: 'À la voix, en texte, ou depuis le fil de chantier partagé avec votre équipe.' },
        { title: "L'IA rédige", text: 'Notes brutes, légendes de photos et localisation sont assemblées en un texte clair.' },
        { title: 'Relisez et générez le PDF', text: 'Ajustez si nécessaire, puis exportez un rapport prêt à envoyer au client.' },
      ]}
      faq={[
        {
          question: 'Comment rédiger un rapport de chantier rapidement ?',
          answer:
            "Prenez vos photos et dictez vos notes sur le moment. Cantia assemble tout en un rapport PDF structuré et prêt à envoyer, sans devoir tout retaper le soir.",
        },
        {
          question: 'Les photos sont-elles géolocalisées automatiquement ?',
          answer: "Oui, chaque photo est horodatée et géolocalisée sans action supplémentaire de votre part.",
        },
        {
          question: 'Peut-on personnaliser le rapport avec son logo et sa signature ?',
          answer: "Oui, chaque rapport PDF reprend votre logo, votre couleur de marque et la signature de son rédacteur.",
        },
        {
          question: 'Le rapport de chantier remplace-t-il un carnet de chantier papier ?',
          answer:
            "Oui, notes, photos et suivi sont centralisés dans un document numérique consultable à tout moment, par chantier.",
        },
      ]}
      related={[
        { href: '/solutions/defauts-chantier', label: 'Défauts de chantier' },
        { href: '/solutions/dictee-vocale', label: 'Dictée vocale' },
        { href: '/solutions/planning', label: "Planning d'équipe" },
      ]}
      closingTitle="Un rapport professionnel, sans y passer la soirée"
      closingText="Inclus dans tous les plans Cantia, sans exception."
    />
  );
}
