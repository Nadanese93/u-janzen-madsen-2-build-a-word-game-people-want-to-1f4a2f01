// Word Tactics — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ beside this file into
// /output (or MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts.
// It never deletes /output itself, only its contents, and it writes
// deterministic output: the same repository always hands in the same bytes.
//
// Run it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory is owned by the harness: create it if it is missing
// and clear only what is inside it. Never chmod /output itself — the
// harness owns it, and chmod on a directory owned by someone else fails
// with EPERM (caught by running as user nobody, 3 Dec 2026).
mkdirSync(out, { recursive: true });
for (const name of ['game', 'screenshots', 'dossier.json']) {
  const path = join(out, name);
  if (existsSync(path)) rmSync(path, { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Fail fast, with a readable reason, when the entry is missing its page
// or its screenshots, instead of letting buildDossier report it alone.
if (!existsSync(join(out, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing — the entry has no page to open.');
  process.exitCode = 1;
} else {
  const shots = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'));
  if (shots.length < 3 || shots.length > 4) {
    console.error(`main.ts: screenshots/ holds ${shots.length} images — it must hold 3 or 4.`);
    process.exitCode = 1;
  }
}
if (process.exitCode === 1) process.exit(1);

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes
// the bytes; the others refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier, { mode: 0o644 });
  makeOutputReadable(out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}

/**
 * Every file and folder the program itself creates under /output must be
 * readable by every user before the program exits: files 0644, folders
 * 0755. The root /output is the harness's own and is never chmodded here.
 */
function makeOutputReadable(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stat = lstatSync(path);
    if (stat.isDirectory()) {
      chmodSync(path, 0o755);
      makeOutputReadable(path);
    } else if (stat.isFile()) chmodSync(path, 0o644);
  }
}
