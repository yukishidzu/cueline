import { writeFile } from 'node:fs/promises';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { tourConfigSchema } from '../dist/index.js';

const schema = zodToJsonSchema(tourConfigSchema, {
  name: 'CuelineTour',
  $refStrategy: 'none',
});

await writeFile(new URL('../schema.json', import.meta.url), `${JSON.stringify(schema, null, 2)}\n`);
