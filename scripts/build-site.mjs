// Build the game into the portfolio site (demo-site), ready to commit there, and copy the
// typing rules (src/core.ts) to the two places that check them:
//   demo-site/src/typerCore.js            the website plays leaderboard runs back with them
//   ts-chess/chess/server/typer-core.ts   the match server picks race passages with them
//   npm run build:site
// SITE_GAME_DIR: build the game somewhere else (then nothing else is written).

import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transformSync } from 'esbuild';
import { build } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, '..', 'demo-site');
const outDir = resolve(process.env.SITE_GAME_DIR ?? join(site, 'public', 'games', 'peel-typer'));
const server = join(root, '..', 'ts-chess', 'chess', 'server');
const cover = join(root, 'site', 'cover.webp');

if (!existsSync(resolve(outDir, '..'))) {
  console.error(`Can't find ${resolve(outDir, '..')}. Set SITE_GAME_DIR to the site's public/games/peel-typer folder.`);
  process.exit(1);
}

await build({ root, build: { outDir, emptyOutDir: true } });
if (existsSync(cover)) copyFileSync(cover, join(outDir, 'cover.webp'));
else console.warn(`No ${cover}: the site has no cover for the game.`);

if (!process.env.SITE_GAME_DIR) {
  const core = readFileSync(join(root, 'src', 'core.ts'), 'utf8');
  const note = "// Written by the peel-typer repo's `npm run build:site` from its src/core.ts: don't edit by hand.\n";
  const js = transformSync(core, { loader: 'ts', format: 'esm', target: 'es2022' }).code;
  writeFileSync(join(site, 'src', 'typerCore.js'), `// Peel Typer's rules: sentences, passages, scoring and the run check (server/typing.js uses them).\n${note}${js}`);
  if (existsSync(server)) writeFileSync(join(server, 'typer-core.ts'), note + core);
  else console.warn(`No ${server}: the match server's copy of the rules wasn't written.`);
}

console.log('\nDone. In the site repo, check public/games/peel-typer/ and src/typerCore.js; in ts-chess, server/typer-core.ts. Then commit.');
