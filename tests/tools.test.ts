import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { storySchema } from '../src/engine/schema.ts';
import { storyInput } from './helpers.ts';

const root = new URL('..', import.meta.url);
const folder = mkdtempSync(join(tmpdir(), 'story-'));
afterAll(() => rmSync(folder, { recursive: true }));

function validate(...args: string[]) {
  const flags = ['--experimental-strip-types', '--disable-warning=ExperimentalWarning'];
  return spawnSync(process.execPath, [...flags, 'tools/validate.ts', ...args], { cwd: root, encoding: 'utf8' });
}

describe('npm run validate', () => {
  it('passes the tiny story', () => {
    const { status, stdout } = validate('stories/tiny/story.json');
    expect(stdout).toBe('OK: 0 errors, 0 warnings.\n');
    expect(status).toBe(0);
  });

  it('lists the problems in a broken story', () => {
    const file = join(folder, 'broken.json');
    writeFileSync(file, JSON.stringify(storyInput({ start: 'hal' })));
    const { status, stdout } = validate(file);
    expect(stdout).toContain('error  start: there is no room called "hal". Did you mean "hall"?');
    expect(status).toBe(1);
  });

  it('explains itself when used wrongly', () => {
    expect(validate()).toMatchObject({ status: 2, stderr: expect.stringContaining('Usage') });
    expect(validate('nowhere.json')).toMatchObject({ status: 2, stderr: "Can't read nowhere.json.\n" });
  });
});

describe('the published JSON Schema', () => {
  it('is up to date (if this fails, run: npm run schema)', () => {
    const published = JSON.parse(readFileSync(new URL('schema/story.schema.json', root), 'utf8'));
    expect(published).toEqual(JSON.parse(JSON.stringify(z.toJSONSchema(storySchema, { io: 'input' }))));
  });
});

describe('the engine', () => {
  it('stays independent of the page, the clock, chance and Node', () => {
    const engine = new URL('src/engine/', root);
    for (const file of readdirSync(engine)) {
      const source = readFileSync(new URL(file, engine), 'utf8');
      expect(source, file).not.toMatch(/\bdocument\.|\bwindow\.|\blocalStorage\b|\bDate\b|Math\.random|\bnode:/);
    }
  });
});
