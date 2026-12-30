# GlaGlaGames

Des jeux de soirée, sur vos téléphones : https://jathursann.github.io/GlaGlaGames/

L'app de base est prête : salons à code, un seul téléphone, groupes, compte, photo et réglages. Les jeux arrivent ensuite.

## Lancer le site chez soi

```
npm install
npm run dev
```

`npm test` lance les tests, `npm run build` prépare le site. Chaque envoi sur `main` teste puis publie le site.

## Où se trouve quoi

- `src/ecrans` : les écrans.
- `src/ui` : boutons, champs, feuilles. Les couleurs et les animations sont dans `src/style.css`.
- `src/jeux/catalogue.ts` : la liste des jeux. Un jeu devient jouable avec `jouable: true`.
- `src/lib/serveur.ts` : le seul fichier qui parle à Supabase.
- `src/lib/salon.ts` : suit un salon en direct.
- `supabase/migrations` : la base de données.

## Règles à garder

- Les téléphones n'écrivent dans aucune table de salon. Ils appellent des fonctions, et la base vérifie.
- Le temps réel ne transporte qu'un numéro de version et les emojis de bonjour, jamais un mot ni un rôle.
- Ne jamais mettre une clé `sb_secret_` dans ce dépôt. Celle du fichier `.env` est publique.
