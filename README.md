# LeMenu

Le menu et les courses d'un séjour, composés à plusieurs. App web installable (PWA), en français.

## Démarrer

```bash
pnpm install
cp .env.example .env.local   # puis renseigner OPENAI_API_KEY
pnpm dev                     # http://localhost:3000
```

Sans `DATABASE_URL`, l'app utilise un Postgres embarqué dans `.data/` : rien à installer. Supprimer ce dossier remet tout à zéro.

## Qui fait quoi

- **Sans s'identifier**, on lit la page publique d'un menu (`/menu/<clé>`), rien d'autre.
- **Avec un pseudo**, on fait tout : créer un menu, collaborer, proposer des recettes. Le navigateur garde un cookie qui le reconnaît ; les données sont en base.
- **Avec un email**, on retrouve ses menus et ses recettes sur tous ses appareils. On reçoit un code à 6 chiffres, sans mot de passe. Ce qui a été fait avec le pseudo rejoint le compte, après confirmation (`lib/merge-people.ts`).

L'adresse `/` montre la page d'accueil (`components/landing.tsx`) à qui n'est pas identifié, et mène les autres à leur menu en cours.

Toute page qui demande une personne passe par `requirePerson()`, qui renvoie vers `/identification` puis revient à la page voulue. On rejoint un menu depuis le bouton sous sa page publique : toute personne qui a le lien peut y collaborer.

Un code vaut 10 minutes, 5 essais et une seule utilisation ; seule son empreinte est en base (`lib/login-codes.ts`). Les emails partent par l'API de Postmark (`lib/email.ts`), car Railway bloque l'envoi classique (SMTP) hors de l'offre Pro.

Les écrans partagés demandent toutes les 30 secondes le numéro de version du menu, et ne se rechargent que s'il a changé. Toute action qui modifie un menu doit appeler `changed(menuId)` (`lib/actions.ts`).

## Lecture des recettes

Tout est dans `lib/extraction/` :

| Fichier | Rôle |
| --- | --- |
| `prompt.ts` | Consignes données à l'IA : fidélité, unités d'achat, quand signaler un doute |
| `schema.ts` | Forme imposée à sa réponse |
| `page.ts` | Lit un lien : données structurées du site si elles existent, sinon texte de l'article |
| `extract.ts` | Appel à l'IA en continu, avancement, échecs |
| `review.ts` | Relecture par des règles fixes : ajoute un doute si le passage cité est introuvable, la quantité absente ou démesurée |

La lecture passe par l'API d'OpenAI. Le modèle se change avec `EXTRACTION_MODEL`.

L'app ne garde ni les textes ni les photos envoyés, et demande à OpenAI de ne pas conserver la réponse (`store: false`). OpenAI garde tout de même des journaux de contrôle des abus, jusqu'à 30 jours. La table `extractions` ne note que la date, le résultat et le nombre de jetons, pour le plafond quotidien et le suivi du coût.

## Règles du produit

- On stocke trois unités, d'achat : g, ml, pièce (`lib/domain/units.ts`).
- Une recette garde son nombre de personnes ; les quantités s'adaptent à celui du menu.
- Les courses s'additionnent par ingrédient. Ce qui est coché au placard en sort. Si le besoin grandit après avoir coché, la différence apparaît en complément (`lib/domain/shopping.ts`).
- Seule la personne qui a créé le menu le modifie. Une recette se retire par elle ou par la personne qui l'a proposée, et se modifie par son auteur.

## Vérifier

```bash
pnpm typecheck && pnpm lint && pnpm test
pnpm build && pnpm test:parcours   # parcours complet dans Chrome, à deux personnes
```

Les tests ne consomment pas de crédit et n'envoient aucun email : l'IA et Postmark y sont imités.

## Mettre en ligne sur Railway

Railway reconnaît l'app sans fichier de configuration : il lance `pnpm build`, puis `pnpm start`, qui met la base à jour avant de démarrer.

1. Créer un projet depuis ce dépôt GitHub et choisir la branche à déployer.
2. Ajouter une base PostgreSQL au même projet.
3. Dans les variables de l'app : `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` et `OPENAI_API_KEY`.
4. Pour ouvrir la connexion par email : `POSTMARK_TOKEN` (jeton du serveur Postmark) et `EMAIL_FROM` (adresse d'expédition confirmée chez Postmark).
5. Dans les réglages réseau de l'app, générer un domaine.
6. Facultatif : mettre `/api/sante` comme contrôle de santé, pour qu'une version en panne ne remplace pas celle qui marche.

Choisir la même région européenne pour l'app et la base. Chaque envoi sur la branche redéploie l'app.

Quand le schéma change, lancer `pnpm db:generate` et enregistrer le fichier créé dans `drizzle/` : il s'applique au déploiement suivant.
