import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const roots = [
  new URL('../packages/core/src/', import.meta.url).pathname,
  new URL('../packages/devtools/src/', import.meta.url).pathname,
];
const forbidden = ['zod', 'yaml', 'react', 'vue'];
const violations = [];

async function inspect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await inspect(path);
    else if (entry.name.endsWith('.ts')) {
      const source = await readFile(path, 'utf8');
      for (const dependency of forbidden) {
        if (new RegExp(`from ['"]${dependency}([/'"])|import\\(['"]${dependency}([/'"])`).test(source)) {
          violations.push(`${path}: forbidden dependency ${dependency}`);
        }
      }
      if (source.includes('innerHTML')) violations.push(`${path}: innerHTML is forbidden`);
    }
  }
}

for (const root of roots) await inspect(root);
if (violations.length) {
  console.error(violations.join('\n'));
  process.exit(1);
}
console.log('Core and DevTools dependency and DOM safety boundaries passed.');
