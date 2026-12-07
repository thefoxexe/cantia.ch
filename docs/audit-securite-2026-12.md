# Audit de sécurité Cantia, décembre 2026

Périmètre : site et app web (Expo, Netlify), base Supabase (Postgres, RLS, Storage), 69 fonctions serveur (Edge Functions), dépendances npm, historique Git complet (1236 commits).

Méthode : lecture du code et des 354 migrations, et tests de l'extérieur avec la seule clé publique, comme le ferait un attaquant non connecté. L'accès SQL direct à Supabase était refusé pendant l'audit : les réglages du tableau de bord Supabase (Auth, durée des liens) n'ont pas pu être lus.

## Failles trouvées et corrigées

| Gravité | Faille | Correction |
|---|---|---|
| Haute | Sans être connecté, `search_organizations` renvoyait le nom, l'identifiant et le nombre de membres de toutes les entreprises clientes (testé : liste réelle obtenue avec la clé publique). | Fonction réservée aux utilisateurs connectés, recherche à 3 caractères minimum (migration `20261206100000`). |
| Haute | XSS dans les cartes (relevés, photos du chantier) : un code ou une description contenant `</script>` ou du HTML était exécuté dans la page de l'app, qui a accès à la session. | Échappement HTML et JSON sûr pour `<script>` (`lib/htmlSafe.ts`), URL de vignette limitée à `https://`. |
| Moyenne | Sans être connecté, on pouvait appeler `get_storage_usage_breakdown`, `get_storage_usage_bytes`, `devis_member_user_ids`, `finance_member_user_ids` et 3 fonctions internes (stockage d'une autre entreprise, identifiants de ses responsables, recalculs). | Droits retirés à `anon` (et aux utilisateurs pour les fonctions internes) ; détail du stockage limité aux membres. |
| Moyenne | `extract-brand-colors` pouvait être appelé sans compte : n'importe qui pouvait faire télécharger des sites web par nos serveurs. | Connexion obligatoire, URL limitée à 300 caractères. |
| Moyenne | 25 dépendances vulnérables, dont 2 critiques. | `npm audit fix` : il en reste 8, aucune critique (voir plus bas). |
| Basse | Le paiement Stripe acceptait n'importe quelle URL de retour (redirection ouverte). | Retour limité à `cantia.ch`, ses sous-domaines et l'app. |
| Basse | Aucune taille maximale par fichier sur le stockage principal (seulement le quota du plan). | 100 Mo par fichier. |
| Basse | HSTS sans les sous-domaines. | `includeSubDomains` ajouté. |

## Points vérifiés, déjà en ordre

- **Authentification et mots de passe** : Supabase Auth, mots de passe hachés en bcrypt par Supabase, jamais stockés par Cantia.
- **Clés d'API** : aucune clé secrète dans le code, dans le JavaScript envoyé aux navigateurs ni dans l'historique Git. Seule la clé publique (`anon`) est dans le dépôt, ce qui est prévu. Aucune clé à révoquer.
- **Base de données** : RLS active sur les 187 tables. Test de lecture anonyme de chaque table : seules 5 tables publiques par choix répondent (formules, barèmes AVS et impôt à la source, réglages Partners, compteurs du site).
- **Requêtes paramétrées** : le client Supabase et les fonctions Postgres paramètrent tout, aucune requête SQL construite par concaténation.
- **HTTPS** : `http://` redirige en 301 vers `https://`, HSTS actif.
- **En-têtes** : X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy présents ; CSP en mode observation.
- **Routes admin** : protégées côté serveur (fonctions et RPC testées sans compte : toutes refusées), pas seulement dans l'interface.
- **Paiements** : le prix vient de la base (jamais du navigateur) ; le webhook Stripe vérifie la signature.
- **Tâches planifiées et e-mails en masse** : protégées par un secret partagé (testé : 401 ou 403).
- **Portail client** : code à usage unique, 5 essais au maximum, expiration après 60 minutes ; demandes de code limitées.
- **Fichiers exposés** : `.env`, `.git`, `package.json`, cartes de sources renvoient 404 sur le site en ligne.
- **Mode debug** : build de production d'Expo (minifié, `__DEV__` désactivé).
- **CSRF** : pas de cookie de session ; l'app envoie le jeton dans l'en-tête `Authorization`, qu'un autre site ne peut pas ajouter. Le CORS `*` des fonctions ne donne donc pas accès aux données d'un utilisateur.
- **Validation côté serveur** : les règles d'accès (RLS, fonctions `can_manage_*`) et les contraintes de la base s'appliquent quel que soit le formulaire.
- **Limitation des requêtes** : intégrée à Supabase Auth (connexion, inscription, e-mails), quotas IA par organisation, limite du portail client.
- **Suivi des activités** : journaux Supabase (Auth, API, fonctions), journal des e-mails, Better Stack sur `/api/health`.

## Reste à faire

1. **Appliquer la migration** `supabase/migrations/20261206100000_security_function_grants.sql` et **redéployer** `extract-brand-colors` et `stripe-checkout`. Tant que ce n'est pas fait, les deux failles « Haute » et « Moyenne » côté base restent ouvertes en production. Les correctifs de l'app (XSS, HSTS) partent avec le déploiement Netlify.
2. **Tableau de bord Supabase › Authentication** : vérifier que la durée des liens par e-mail (réinitialisation du mot de passe) est d'une heure au plus, activer « Leaked password protection » et une longueur minimale de 10 caractères.
3. **CSP** : passer `Content-Security-Policy-Report-Only` en `Content-Security-Policy` après une semaine sans violation sur les parcours rares (import PDF, cartes, paiement).
4. **Dépendances restantes** : 6 sont liées à Expo et partiront avec la prochaine version majeure d'Expo. `xlsx` n'a pas de correctif sur npm ; l'app ne fait qu'écrire des fichiers Excel (export du planning), alors que les failles concernent la lecture de fichiers piégés, donc risque faible. À remplacer par la version officielle de SheetJS (cdn.sheetjs.com) à la prochaine occasion.
5. **CORS des fonctions** : `*` aujourd'hui, sans risque grâce à l'authentification par jeton. Le limiter aux domaines `cantia.ch` est possible en renfort, à tester avec l'app mobile.
6. **Logos SVG publics** (buckets `brand`, `partner-logos`) : un SVG peut contenir du script, servi depuis le domaine Supabase (pas depuis `cantia.ch`, donc sans accès à la session). Risque faible ; retirer `image/svg+xml` si ce format n'est pas indispensable.
