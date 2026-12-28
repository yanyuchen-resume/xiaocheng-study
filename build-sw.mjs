import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile() && x.name !== 'sw.js')
  .map((x) => x.parentPath.slice(5) + '/' + x.name)
  .map((x) => x.replace(/^[/]/, ''))
  .sort();
const h = createHash('sha256');
for (const file of files) h.update(file).update(readFileSync('dist/' + file));
const worker = readFileSync('worker.js', 'utf8');
writeFileSync(
  'dist/sw.js',
  'const VERSION=' +
    JSON.stringify(h.update(worker).digest('hex')) +
    ',FILES=' +
    JSON.stringify(['./', ...files]) +
    '\n' +
    worker,
);
