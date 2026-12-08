# Mise en route : décisions (8 décembre 2026)

Deux prestations payées une fois, pour les entreprises qui préfèrent qu'on configure Cantia et qu'on importe leurs données à leur place. Cantia se configure aussi seul en 10 minutes : l'offre ne doit jamais devenir obligatoire.

## Les deux offres

| | Démarrage | Clé en main |
|---|---|---|
| Prix | CHF 149 | CHF 590 (CHF 499 jusqu’au 31 décembre 2027) |
| Avec un abonnement annuel | CHF 99 | prix normal |
| Délai | 3 jours ouvrés | 10 jours ouvrés |
| Configuration et modèles de documents | oui | oui, plus poussé |
| Import des clients | jusqu'à 500 | jusqu'à 2 000 |
| Fournisseurs et sous-traitants | – | jusqu'à 300 |
| Catalogue d'articles | – | jusqu'à 1 000 lignes |
| Collaborateurs et rôles | – | jusqu'à 15 |
| Devis et factures ouverts | – | oui |
| Suivi par écrit | 7 jours | 30 jours |

- Un fichier par type de données, dans un format courant (Excel, CSV, export bexio). Au-delà : supplément ou devis.
- Suivi par écrit uniquement, réponse sous 2 jours ouvrés, 2 séries de corrections.
- **Exclus des deux offres :** les salaires (taux de cotisation, barèmes) et la comptabilité (plan comptable, taux). Les fiches collaborateurs sont préparées ; les taux sont réglés par le client ou sa fiduciaire.
- Pas de TVA : Cantia n'est pas assujetti (moins de CHF 100 000 de chiffre d'affaires). Ces ventes comptent pour le seuil.

## Règles

- **Achat :** depuis l'app, à tout moment (pendant l'essai ou après), en paiement unique Stripe séparé de l'abonnement. Depuis le site, le bouton mène à l'inscription puis directement au paiement : jamais de paiement sans compte.
- **Remise annuelle :** l'app voit l'abonnement annuel actif et affiche Démarrage à CHF 99. Rien n’est offert. Pris pendant l’essai puis passage à l’annuel dans les 30 jours : la différence (CHF 50) est remboursée à la main dans Stripe.

- **Capacité limitée :** au plus 3 Clé en main et 8 Démarrage en cours en même temps (réglable dans le back-office, et fermeture possible à tout moment). Au-delà, le bouton affiche « Complet pour le moment » et propose de laisser son e-mail pour être prévenu.
- **Remboursement :** intégral tant que le travail n'a pas commencé (fichiers pas encore envoyés). Ensuite, pas de remboursement ; les corrections sont incluses dans le suivi.
- **Nom :** « Mise en route » (« Mise en route Démarrage », « Mise en route Clé en main »).
- **Langues :** français, allemand et italien dès la première version.
- **Emplacements, tous discrets :** page `/mise-en-route`, tarifs (bandeau et FAQ), FAQ de l'accueil et des pages métiers, fin de l'onboarding, encadré « Pour bien démarrer » de l'app, page Importer vide, e-mail du 3ᵉ jour d'essai pour un compte peu utilisé. Rien à l'inscription.
- **Jamais de mot de passe client.** L'accès se fait par une autorisation donnée dans l'app, limitée à 14 jours, révocable, chaque action journalisée.
- **Jamais d'accès par adhésion comme membre :** `sync_platform_admin_org_access` passe une entreprise au plan « illimité » dès qu'un admin Cantia en devient membre.

## Plan

1. **Version vendable :** page `/mise-en-route` FR/DE/IT, paiement unique Stripe (2 produits), commande créée par le webhook, formulaire et dépôt de fichiers dans l'app, liste des commandes dans le back-office, e-mails « reçue » et « livrée ».
2. **Efficacité :** autorisation d'accès et journal, « Lancer l'import » depuis le back-office, imports fournisseurs, catalogue et équipe, suivi du statut côté client, relances.
3. **Conversion :** emplacements dans l'app et sur le site, conditions générales (prestation, délais, remboursement, sous-traitance nLPD).
4. **Ensuite :** modèles par métier, reprise bexio en un clic, mesure (taux d'achat, temps par commande).
