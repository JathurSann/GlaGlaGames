// Écrit la migration SQL des mots à partir de src/jeux/undercover/mots.json : node scripts/mots.mjs <nom de migration>
import { readFileSync, writeFileSync } from 'node:fs';
const mots = JSON.parse(readFileSync(new URL('../src/jeux/undercover/mots.json', import.meta.url), 'utf8'));
const q = (t) => `'${t.replaceAll("'", "''")}'`;
const lignes = Object.entries(mots).flatMap(([niveau, paires]) => paires.map(([a, b]) => `  (${q(niveau)}, ${q(a)}, ${q(b)})`));
const sql = `-- Fichier écrit par scripts/mots.mjs, à partir de src/jeux/undercover/mots.json.\ninsert into public.mots (niveau, a, b) values\n${lignes.join(',\n')}\non conflict (a, b) do update set niveau = excluded.niveau;\n`;
writeFileSync(new URL(`../supabase/migrations/${process.argv[2]}.sql`, import.meta.url), sql);
console.log(lignes.length, 'paires');
