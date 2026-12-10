import { SolutionPage } from '../components/SolutionPage';
import { SwissMadeBand, SwissSpecCard } from '../components/site/SwissVisuals';

// cantia.ch/logiciel-suisse: what makes Cantia a Swiss software, for people
// searching "logiciel suisse". Every claim here is checked against the
// product: hosting region (Supabase eu-central-2, Zurich), payroll figures
// (lib/payroll/swissReferences.ts), VAT export (lib/vat/ech0217.ts),
// security (lib/security/copy.ts), legal entity (mentions légales).
// Keep it honest: the FAQ says plainly which services run outside Switzerland.

export default function LogicielSuissePage() {
  return (
    <SolutionPage
      kicker="Logiciel suisse"
      title="Un logiciel suisse. Pour les règles suisses."
      subtitle="Cantia est conçu à Sion et ses données sont hébergées à Zurich. QR-facture, TVA, AVS, LPP, allocations familiales par canton, certificat de salaire : les chiffres et les formulaires suisses sont déjà dans l’outil, pour que vous n’ayez pas à les chercher."
      visual={<SwissSpecCard />}
      featuresTitle="Ce qui est suisse dans Cantia."
      afterFeatures={<SwissMadeBand />}
      features={[
        {
          icon: 'map-pin',
          title: 'Données hébergées à Zurich',
          text: 'Vos comptes, documents, photos et fichiers sont stockés dans un centre de données à Zurich, chiffrés. Ils ne sont jamais vendus ni utilisés pour de la publicité.',
        },
        {
          icon: 'file-text',
          title: 'QR-facture conforme',
          text: 'Chaque facture porte son bulletin QR suisse, avec votre IBAN, la référence structurée et le montant. Votre client paie en scannant depuis son application bancaire.',
        },
        {
          icon: 'percent',
          title: 'TVA suisse',
          text: 'Taux de 8,1 %, 2,6 % et 3,8 %, décompte de TVA et fichier XML au format officiel eCH-0217, à contrôler puis déposer vous-même auprès de l’AFC.',
        },
        {
          icon: 'users',
          title: 'Salaires aux taux 2026',
          text: 'AVS/AI/APG 5,3 %, assurance chômage 1,1 % jusqu’à CHF 148’200, LPP selon l’âge, LAA, allocations familiales par canton et impôt à la source. Chaque taux reste modifiable par employé.',
        },
        {
          icon: 'clipboard',
          title: 'Certificat de salaire officiel',
          text: 'Le formulaire fédéral (AFC, form. 11) est rempli automatiquement pour chaque employé à partir de ses fiches de salaire.',
        },
        {
          icon: 'book-open',
          title: 'Comptabilité suisse',
          text: 'Plan comptable PME suisse, comptabilité tenue à partir de vos factures, paiements et salaires, et accès direct pour votre fiduciaire.',
        },
        {
          icon: 'credit-card',
          title: 'Formats des banques suisses',
          text: 'Importez votre relevé camt.053 pour rapprocher les paiements, et créez un fichier de paiement ISO 20022 (pain.001) à déposer dans votre e-banking.',
        },
        {
          icon: 'globe',
          title: 'Trois langues nationales',
          text: 'L’application et les documents envoyés à vos clients existent en français, en allemand et en italien. Les cantons et les numéros postaux suisses sont déjà intégrés.',
        },
        {
          icon: 'shield',
          title: 'Sécurité en trois niveaux',
          text: 'Mot de passe, code par e-mail avant les actions sensibles, puis application d’authentification à chaque connexion. Changer un IBAN ou clôturer un exercice demande toujours de confirmer votre identité.',
        },
      ]}
      steps={[
        { title: 'Créez votre compte', text: 'Deux minutes. Les taux suisses et les cantons sont déjà configurés.' },
        { title: 'Ajoutez votre IBAN et votre numéro de TVA', text: 'Une seule fois. Vos devis, factures et décomptes les reprennent ensuite.' },
        { title: 'Travaillez normalement', text: 'Devis, factures QR, heures, salaires et comptabilité suivent les règles suisses sans que vous ayez à les vérifier une à une.' },
      ]}
      faq={[
        {
          question: 'Où sont hébergées mes données ?',
          answer:
            'Dans un centre de données à Zurich, en Suisse. Cela concerne la base de données et tous les fichiers : documents, photos, PDF. Le site lui-même est servi par Netlify, qui ne fait que transmettre les pages et ne garde aucune de vos données.',
        },
        {
          question: 'Est-ce que toutes mes données restent en Suisse ?',
          answer:
            'Vos données sont stockées en Suisse. Quelques services techniques, choisis pour leur fiabilité, sont situés à l’étranger : Stripe pour le paiement de l’abonnement, un service d’envoi pour les e-mails, et un fournisseur d’intelligence artificielle pour la dictée vocale et la lecture des tickets, uniquement quand vous utilisez ces fonctions. Ils ne reçoivent que ce qui est nécessaire à leur tâche.',
        },
        {
          question: 'Les taux AVS, LPP et TVA sont-ils à jour ?',
          answer:
            'Oui, les montants officiels de 2026 sont intégrés : AVS/AI/APG, assurance chômage et son plafond, seuils et déduction de coordination LPP, allocations familiales par canton, taux de TVA. Nous les reprenons à chaque changement officiel. Chaque taux reste modifiable si votre caisse applique un taux différent.',
        },
        {
          question: 'Cantia remplace-t-il un logiciel certifié Swissdec ?',
          answer:
            'Pas pour la transmission électronique des salaires. Cantia remplit le certificat de salaire officiel et calcule les cotisations, mais il ne télétransmet rien aux caisses ni aux autorités. Vous ou votre fiduciaire déposez les fichiers vous-mêmes.',
        },
        {
          question: 'Cantia est-il disponible en allemand et en italien ?',
          answer:
            'Oui. L’application et les documents envoyés à vos clients sont disponibles en français, en allemand et en italien.',
        },
      ]}
      related={[
        { href: '/solutions/facturation', label: 'Facturation et QR-facture' },
        { href: '/solutions/rh-salaires', label: 'RH et salaires' },
        { href: '/calculateur-salaire', label: 'Calculateur de salaire suisse' },
        { href: '/creer-entreprise', label: 'Créer son entreprise en Suisse' },
        { href: '/tarifs', label: 'Tarifs' },
      ]}
      closingTitle="Un logiciel qui connaît déjà les règles suisses"
      closingText="14 jours d’essai, sans engagement. Vos données restent hébergées à Zurich."
    />
  );
}
