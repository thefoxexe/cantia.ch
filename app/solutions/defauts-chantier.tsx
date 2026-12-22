import { SolutionPage } from '../../components/SolutionPage';
import { ModuleMockup } from '../../components/solutions/ModuleMockup';

// Défauts de chantier: app/(app)/chantiers/[id]/defauts (table project_defects).
export default function DefautsChantierSolutionPage() {
  return (
    <SolutionPage
      kicker="Défauts de chantier"
      title="Chaque défaut relevé, attribué et suivi jusqu'à sa levée"
      subtitle="Un joint fissuré, une prise sans cache, une retouche de peinture : sur le chantier, on les voit en passant et on les oublie le soir. Dans Cantia, vous prenez une photo, vous dites où c'est, qui corrige et pour quand. La liste reste à jour jusqu'à la réception."
      visual={<ModuleMockup kind="defauts-chantier" />}
      features={[
        { icon: 'camera', title: 'Une photo, une phrase, c’est relevé', text: 'Depuis le téléphone, prenez la photo du défaut, écrivez ce qui ne va pas et où il se trouve : « 1er étage, salle de bain ». Pas de formulaire à remplir.' },
        { icon: 'user', title: 'Un responsable désigné', text: 'Attribuez le défaut à quelqu’un de votre équipe ou à un sous-traitant du chantier. Chacun sait ce qu’il a à reprendre.' },
        { icon: 'clock', title: 'Un délai, et les retards en évidence', text: 'Fixez la date à laquelle le défaut doit être corrigé. Les défauts en retard remontent en tête de liste et s’affichent en rouge.' },
        { icon: 'check-circle', title: 'À corriger, corrigé, vérifié', text: 'L’ouvrier marque le défaut corrigé, le chef de chantier le vérifie et le clôt. Les dates de correction et de vérification sont gardées.' },
        { icon: 'hash', title: 'Numérotés par chantier', text: 'Chaque défaut reçoit un numéro sur son chantier (#1, #2, #3…). Au téléphone avec le client ou le sous-traitant, tout le monde parle du même.' },
        { icon: 'filter', title: 'Ce qui reste à faire, d’un coup d’œil', text: 'Filtrez entre à corriger, corrigés et vérifiés. Dans le chantier, la tuile Défauts affiche le nombre de défauts encore ouverts.' },
        { icon: 'lock', title: 'Les bonnes personnes, les bons droits', text: 'Toute personne qui a accès au chantier peut relever un défaut et le marquer corrigé. Seuls ceux qui gèrent les chantiers, ou l’auteur, peuvent le supprimer.' },
      ]}
      steps={[
        { title: 'Relevez le défaut sur place', text: 'Ouvrez le chantier, touchez Défauts, prenez la photo et décrivez-le en quelques mots.' },
        { title: 'Désignez qui corrige', text: 'Un membre de l’équipe ou un sous-traitant, avec une date limite.' },
        { title: 'Vérifiez et clôturez', text: 'Une fois corrigé, contrôlez sur place et passez le défaut à « vérifié ».' },
      ]}
      faq={[
        { question: 'À quoi sert la gestion des défauts dans Cantia ?', answer: 'À ne plus oublier les défauts constatés sur un chantier. Chaque défaut est relevé avec une photo, un emplacement, un responsable et un délai, puis suivi jusqu’à ce qu’il soit corrigé et vérifié.' },
        { question: 'Peut-on attribuer un défaut à un sous-traitant ?', answer: 'Oui. Le responsable peut être une personne de votre équipe ou une entreprise enregistrée dans vos sous-traitants.' },
        { question: 'Qui peut relever un défaut ?', answer: 'Toute personne qui a accès au chantier dans Cantia, y compris les ouvriers. Ce sont souvent eux qui voient les défauts en premier.' },
        { question: 'Comment voir les défauts en retard ?', answer: 'Un défaut encore à corriger dont la date est passée s’affiche en rouge et remonte en tête de la liste du chantier.' },
        { question: 'Faut-il un plan particulier ?', answer: 'Non, la gestion des défauts est incluse dans tous les plans Cantia, sur téléphone comme sur ordinateur.' },
        { question: 'Est-ce utile pour la réception des travaux ?', answer: 'Oui : avant la réception, la liste montre ce qui reste à corriger. Après, vous relevez les réserves du client comme des défauts et vous suivez leur levée.' },
        { question: "Comment activer les défauts sur un chantier ?", answer: "Les défauts s'activent chantier par chantier, dans les paramètres du chantier. Vous pouvez aussi les cocher dans Paramètres › Modules pour qu'ils soient activés d'office sur les nouveaux chantiers." },
      ]}
      related={[
        { href: '/solutions/rapports-chantier', label: 'Rapports de chantier' },
        { href: '/solutions/planning', label: "Planning d'équipe" },
        { href: '/solutions/travaux-supplementaires', label: 'Travaux supplémentaires' },
      ]}
      closingTitle="Plus un défaut oublié entre deux passages sur le chantier"
      closingText="La gestion des défauts est incluse dans tous les plans Cantia."
    />
  );
}
