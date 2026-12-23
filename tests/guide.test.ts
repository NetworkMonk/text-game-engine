import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkStory } from '../src/engine/check.ts';
import { loadStory } from '../src/engine/loader.ts';
import { BUILTIN_MUSIC, BUILTIN_PALETTES } from '../src/engine/moods.ts';
import { storySchema } from '../src/engine/schema.ts';
import { BUILTIN_VERBS } from '../src/engine/vocabulary.ts';
import { lines } from './helpers.ts';

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const guide = read('docs/writing-stories.md');
const moonflower = JSON.parse(read('stories/the-moonflower/story.json')) as Json;
const [building, further] = guide.split('\n## Going further\n') as [string, string];

/** Extracts are written without their outer brackets, as they would appear inside a story. */
function examples(text: string): Json[] {
  return [...text.matchAll(/^```json\n(.*?)^```$/gms)].map(([, code]) =>
    JSON.parse(code!.startsWith('{') ? code! : `{${code}}`),
  );
}

/** Whether everything in the extract is also in the story. Lists may leave things out, but not reorder them. */
function within(extract: Json, story: Json | undefined): boolean {
  if (Array.isArray(extract)) {
    let from = 0;
    return Array.isArray(story) && extract.every((entry) => {
      const at = story.findIndex((other, i) => i >= from && within(entry, other));
      from = at + 1;
      return at >= 0;
    });
  }
  if (typeof extract !== 'object' || extract === null) return extract === story;
  if (typeof story !== 'object' || story === null || Array.isArray(story)) return false;
  return Object.entries(extract).every(([key, value]) => within(value, story[key]));
}

function merge(story: Json | undefined, extract: Json): Json {
  if (Array.isArray(story) && Array.isArray(extract)) return [...extract, ...story];
  if (typeof story !== 'object' || typeof extract !== 'object' || !story || !extract) return extract;
  if (Array.isArray(story) || Array.isArray(extract)) return extract;
  const merged = { ...story };
  for (const [key, value] of Object.entries(extract)) {
    merged[key] = 'file' in Object(value) ? value : merge(story[key], value);
  }
  return merged;
}

describe('the author guide', () => {
  const [first, ...extracts] = examples(building);

  it('starts with a story that works', () => {
    const result = loadStory(new TextEncoder().encode(JSON.stringify(first)));
    expect(result).toMatchObject({ ok: true, warnings: [] });
  });

  it('quotes The Moonflower exactly', () => {
    expect(extracts.length).toBeGreaterThan(10);
    for (const extract of extracts) expect(within(extract, moonflower), JSON.stringify(extract, null, 2)).toBe(true);
  });

  it('goes further with examples that work in The Moonflower', () => {
    const more = examples(further);
    expect(more).toHaveLength(2);
    for (const extract of more) {
      const story = storySchema.parse(merge(moonflower, extract));
      expect(lines(checkStory(story, new Set(['assets/path.jpg', 'assets/garden.mp3'])))).toEqual([]);
    }
  });

  it('mentions everything an author can write', () => {
    const names = new Set([...Object.keys(BUILTIN_PALETTES), ...Object.keys(BUILTIN_MUSIC)]);
    for (const [id, verb] of Object.entries(BUILTIN_VERBS)) if (!verb.free) names.add(id);
    const collect = (node: Json): void => {
      if (typeof node !== 'object' || node === null) return;
      if (Array.isArray(node)) return node.forEach(collect);
      for (const key of Object.keys(node['properties'] ?? {})) names.add(key);
      if (Array.isArray(node['enum'])) node['enum'].forEach((value) => names.add(String(value)));
      Object.values(node).forEach(collect);
    };
    collect(JSON.parse(read('schema/story.schema.json')) as Json);
    expect(names.size).toBeGreaterThan(100);
    const reference = guide.slice(guide.indexOf('\n## Reference\n'));
    const missing = [...names].filter((name) => name !== '$schema' && !reference.includes(`\`${name}\``));
    expect(missing).toEqual([]);
  });
});

describe.each(['README.md', 'docs/writing-stories.md'])('%s', (path) => {
  const text = read(path);
  const headings = (markdown: string) =>
    [...markdown.matchAll(/^#+ (.+)$/gm)].map(([, title]) => title!.toLowerCase().replace(/[^\w\- ]/g, '').replaceAll(' ', '-'));

  it('has no broken links', () => {
    for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
      if (link!.startsWith('https://')) continue;
      const [file, anchor] = link!.split('#') as [string, string?];
      const url = new URL(file || path.split('/').at(-1)!, new URL(`../${path}`, import.meta.url));
      expect(existsSync(url), link).toBe(true);
      if (anchor) expect(headings(readFileSync(url, 'utf8')), link).toContain(anchor);
    }
  });

  it('only names commands that exist', () => {
    const { scripts } = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
    for (const [, name] of text.matchAll(/npm run ([\w:]+)/g)) expect(Object.keys(scripts)).toContain(name);
  });
});
