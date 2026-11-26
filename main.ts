// main.ts — Kestrel Ridge Run hand-in program.
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes /output/dossier.json with buildDossier from the
// kit's library (vendor/makefun-game.ts, unchanged).
//
// The output directory is MAKEFUN_OUTPUT_DIR when set, else /output when
// that directory exists, else the current directory. The program runs
// twice and must write the same bytes both times, so every step below is
// deterministic: files are copied in sorted path order and dossier.json
// is exactly what buildDossier returns for the output directory.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));

function resolveOutputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.length > 0) return resolve(fromEnv);
  if (existsSync('/output')) return '/output';
  return resolve('.');
}

function copyTreeSorted(srcDir: string, destDir: string): void {
  mkdirSync(destDir, { recursive: true });
  const entries = readdirSync(srcDir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const src = join(srcDir, entry.name);
    const dest = join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyTreeSorted(src, dest);
    } else if (entry.isFile()) {
      cpSync(src, dest);
    }
  }
}

const outDir = resolveOutputDir();
copyTreeSorted(join(repoRoot, 'game'), join(outDir, 'game'));
copyTreeSorted(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
