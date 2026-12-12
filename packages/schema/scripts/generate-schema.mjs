import { writeFile } from 'node:fs/promises';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { cuelineFileSchema } from '../dist/index.js';

const schema = zodToJsonSchema(cuelineFileSchema, {
  name: 'CuelineConfig',
  $refStrategy: 'none',
});

await writeFile(new URL('../schema.json', import.meta.url), `${JSON.stringify(schema, null, 2)}\n`);
