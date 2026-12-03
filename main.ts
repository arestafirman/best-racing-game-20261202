// Neon Rain — hand-in program (Node 22+).
//
// Copies game/ and screenshots/ from this repository into the output
// directory and writes output/dossier.json with buildDossier from the
// kit's vendor/makefun-game.ts. Outside the grader, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The output directory is created if missing; anything already inside
// it from a previous run is removed first so a stale file can never
// leak into the entry.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

// The bounty caps the dossier text at 160 KiB, screenshots at 4 files
// of at most 256 KiB each, and the game at 993 files / 48 MiB. These
// are the same caps the sealed scorer enforces, so the dossier we
// write here is the one the gate rebuilds and compares byte for byte.
const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
} as const;

// Empty the output directory WITHOUT removing the directory itself:
// the grader runs this program as an unprivileged user with a
// read-only filesystem, so deleting /output would need write access
// to its parent (which it does not have). Clearing only the entries
// inside needs write access to /output alone, which the grader grants.
function emptyDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
    return;
  }
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function main(): void {
  const repoRoot = resolve(import.meta.dirname ?? '.');
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  emptyDir(outDir);

  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  if (!existsSync(gameSrc)) throw new Error('main.ts: no game/ directory in ' + repoRoot);
  if (!existsSync(shotsSrc)) throw new Error('main.ts: no screenshots/ directory in ' + repoRoot);

  cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
  cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

  const dossier = buildDossier(outDir, CAPS);
  writeFileSync(join(outDir, 'dossier.json'), dossier);

  console.log('Neon Rain hand-in complete:');
  console.log('  output:   ' + outDir);
  console.log('  dossier:  ' + dossier.byteLength + ' bytes');
}

main();
