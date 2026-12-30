// Écrit la migration SQL des phrases à partir de src/jeux/ambiance/phrases.json : node scripts/phrases.mjs <nom de migration>
import { readFileSync, writeFileSync } from 'node:fs';
const phrases = JSON.parse(readFileSync(new URL('../src/jeux/ambiance/phrases.json', import.meta.url), 'utf8'));
const q = (t) => `'${t.replaceAll("'", "''")}'`;
const lignes = Object.entries(phrases).flatMap(([genre, niveaux]) => Object.entries(niveaux).flatMap(([niveau, liste]) =>
  liste.map((x) => { const [a, b = ''] = [x].flat(); return `  (${q(genre)}, ${q(niveau)}, ${q(a)}, ${q(b)})`; })));
const sql = `-- Fichier écrit par scripts/phrases.mjs, à partir de src/jeux/ambiance/phrases.json.\ninsert into public.phrases (genre, niveau, texte, texte_b) values\n${lignes.join(',\n')}\non conflict (genre, texte, texte_b) do update set niveau = excluded.niveau;\n`;
writeFileSync(new URL(`../supabase/migrations/${process.argv[2]}.sql`, import.meta.url), sql);
console.log(lignes.length, 'phrases');
