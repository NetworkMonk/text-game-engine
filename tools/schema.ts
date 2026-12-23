import { mkdirSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { storySchema } from '../src/engine/schema.ts';

const folder = new URL('../schema/', import.meta.url);
mkdirSync(folder, { recursive: true });
const schema = z.toJSONSchema(storySchema, { io: 'input' });
writeFileSync(new URL('story.schema.json', folder), `${JSON.stringify(schema, null, 2)}\n`);
