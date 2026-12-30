# GlaGlaGames

Des jeux de soirée, sur vos téléphones : https://jathursann.github.io/GlaGlaGames/

L'app de base est prête : salons à code, un seul téléphone, groupes, compte, photo et réglages. Six jeux : Undercover, Loup-Garou, Je n'ai jamais, Tu préfères, Action ou vérité et Purple.

## Lancer le site chez soi

```
npm install
npm run dev
```

`npm test` lance les tests, `npm run build` prépare le site. Chaque envoi sur `main` teste puis publie le site.

## Où se trouve quoi

- `src/ecrans` : les écrans.
- `src/ui` : boutons, champs, feuilles. Les couleurs et les animations sont dans `src/style.css`.
- `src/jeux/catalogue.ts` : la liste des jeux. Un jeu devient jouable quand il a un `chemin`.
- `src/jeux/ambiance/phrases.json` : les phrases de Je n'ai jamais, Tu préfères et Action ou vérité. Après un changement, `node scripts/phrases.mjs <nom>` écrit la migration.
- `src/lib/serveur.ts` : le seul fichier qui parle à Supabase.
- `src/lib/salon.ts` : suit un salon en direct.
- `supabase/migrations` : la base de données.

## Règles à garder

- Les téléphones n'écrivent dans aucune table de salon. Ils appellent des fonctions, et la base vérifie.
- Le temps réel ne transporte qu'un numéro de version et les emojis de bonjour, jamais un mot ni un rôle.
- Ne jamais mettre une clé `sb_secret_` dans ce dépôt. Celle du fichier `.env` est publique.
