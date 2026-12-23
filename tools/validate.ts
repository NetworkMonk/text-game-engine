import { readFileSync } from 'node:fs';
import { loadStory } from '../src/engine/loader.ts';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run validate -- <story.json or story.zip>');
  process.exit(2);
}

let bytes: Uint8Array;
try {
  bytes = readFileSync(file);
} catch {
  console.error(`Can't read ${file}.`);
  process.exit(2);
}

const result = loadStory(bytes);
const problems = result.ok ? result.warnings : result.problems;
for (const { severity, path, message } of problems) console.log(`${severity}  ${path}: ${message}`);

const count = (severity: string) => problems.filter((p) => p.severity === severity).length;
console.log(`${result.ok ? 'OK' : 'Not valid'}: ${count('error')} errors, ${count('warning')} warnings.`);
process.exitCode = result.ok ? 0 : 1;
