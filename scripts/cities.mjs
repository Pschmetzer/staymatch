// Städtedaten holen und danach Stadtseiten, Übersichten, Sitemap und llms.txt neu erzeugen.
// Aufruf: npm run cities                  (alle Städte)
//         npm run cities -- Rom           (Argumente gehen an scripts/prefetch-cities.mjs)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cwd = fileURLToPath(new URL('..', import.meta.url));
const run = (args) => spawnSync(process.execPath, args, { cwd, stdio: 'inherit' }).status === 0;
const args = process.argv.slice(2);
const fetched = run(['scripts/prefetch-cities.mjs', ...args]);
// Auch nach einem Teilfehler erzeugen: die übrigen Städte sind schon geschrieben. --dry-run schreibt nichts.
const built = args.includes('--dry-run') || run(['scripts/build-city-pages.mjs']);
if (!fetched || !built) process.exit(1);
