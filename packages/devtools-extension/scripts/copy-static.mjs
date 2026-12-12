import { cp, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const staticDir = resolve(root, 'static');
const distDir = resolve(root, 'dist');

await mkdir(distDir, { recursive: true });
await cp(staticDir, distDir, { recursive: true });
