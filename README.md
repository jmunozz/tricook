# LeMenu

Le menu et les courses d'un séjour, composés à plusieurs. App web installable (PWA), en français, sans compte : un lien d'invitation et un prénom suffisent.

## Démarrer

```bash
pnpm install
cp .env.example .env.local   # puis renseigner OPENAI_API_KEY
pnpm dev                     # http://localhost:3000
```

Sans `DATABASE_URL`, l'app utilise un Postgres embarqué dans `.data/` : rien à installer. Supprimer ce dossier remet tout à zéro.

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

Les tests ne consomment pas de crédit : la réponse de l'IA y est écrite d'avance.

## Mettre en ligne

Il faut une base Postgres et les variables de `.env.example`. À chaque changement de schéma : `pnpm db:generate`, puis `DATABASE_URL=… pnpm db:migrate` avant de déployer.
