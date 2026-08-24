/* Assemble dist/ — exactly the files that should go on a web server.
 *
 * Leaves out node_modules/, src/, scripts/ and the tooling files, so nothing but
 * the site itself is ever published.
 *
 * Node only (no Python), so it runs unchanged in a CI/deploy image.
 *
 * Run:  npm run dist
 */
import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');

const FILES = ['robots.txt', 'sitemap.xml'];
const DIRS = ['assets'];

rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

const pages = readdirSync(ROOT)
  .filter((name) => name.endsWith('.html'))
  .sort();

for (const name of [...pages, ...FILES]) {
  cpSync(join(ROOT, name), join(DIST, name));
}
for (const name of DIRS) {
  cpSync(join(ROOT, name), join(DIST, name), { recursive: true });
}

let files = 0;
let bytes = 0;
const walk = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else {
      files += 1;
      bytes += statSync(path).size;
    }
  }
};
walk(DIST);

console.log(`dist/  ${files} files, ${(bytes / 1048576).toFixed(1)} MB`);
console.log('pages: ' + pages.join(', '));
