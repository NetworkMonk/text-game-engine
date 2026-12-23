import { zipSync as zip } from 'fflate';
import { describe, expect, it } from 'vitest';
import { LIMITS, loadStory } from '../src/engine/loader.ts';
import type { Limits } from '../src/engine/loader.ts';
import { lines, storyInput } from './helpers.ts';

const encode = (value: unknown) =>
  new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);

/** The first reason a file was refused, or undefined if it loaded. */
function refusal(bytes: Uint8Array, limits?: Limits): string | undefined {
  const result = loadStory(bytes, limits);
  return result.ok ? undefined : lines(result.problems)[0];
}

const story = encode(storyInput());
const withImage = (src: string) =>
  encode(storyInput({ rooms: { hall: { name: 'Hall', description: 'x', image: { src, alt: 'A hall' } } } }));

describe('loadStory', () => {
  it('opens a JSON file', () => {
    const result = loadStory(story);
    expect(result.ok && result.story.title).toBe('Test');
  });

  it('opens a ZIP with assets, ignoring what macOS adds', () => {
    const result = loadStory(
      zip({
        'story.json': withImage('assets/hall.png'),
        'assets/hall.png': PNG,
        '__MACOSX/._story.json': PNG,
        'assets/.DS_Store': PNG,
        '._story.json': PNG,
      }),
    );
    expect(result.ok && [...result.assets.keys()]).toEqual(['assets/hall.png']);
  });

  it('keeps markup in story text as plain characters', () => {
    const description = '<img src=x onerror=alert(1)>';
    const result = loadStory(encode(storyInput({ rooms: { hall: { name: 'Hall', description } } })));
    expect(result.ok && result.story.rooms['hall']!.description).toBe(description);
  });

  it.each<[string, Uint8Array, RegExp]>([
    ['broken JSON', encode('{ "format": 1, '), /^story\.json: is not valid JSON/],
    ['text that is not UTF-8', new Uint8Array([0x7b, 0xff, 0xfe]), /^story\.json: is not UTF-8/],
    ['an empty file', new Uint8Array(), /^story\.json: is not valid JSON/],
    ['JSON that is not a story', encode([]), /^story: /],
    ['a ZIP without a story', zip({ 'assets/a.png': PNG }), /^story\.json: is missing/],
    ['a ZIP of the enclosing folder', zip({ 'mine/story.json': story }), /^mine\/story\.json: must be at the top/],
    ['a file outside assets', zip({ 'story.json': story, 'a.png': PNG }), /^a\.png: is in the wrong place/],
    ['a path that climbs out', zip({ 'story.json': story, 'assets/../../a.png': PNG }), /unsafe path/],
    ['an absolute path', zip({ 'story.json': story, '/etc/a.png': PNG }), /unsafe path/],
    ['an SVG', zip({ 'story.json': story, 'assets/a.svg': encode('<svg/>') }), /not a supported type/],
    ['a disguised file', zip({ 'story.json': story, 'assets/a.png': encode('<script>') }), /not really a PNG/],
    ['a truncated ZIP', zip({ 'story.json': story }).subarray(0, 60), /^file: /],
    ['a missing image', withImage('assets/hall.png'), /must be a ZIP with an assets folder/],
    ['a mistyped image', zip({ 'story.json': withImage('assets/hal.png'), 'assets/hall.png': PNG }), /Did you mean "assets\/hall\.png"/],
  ])('refuses %s', (_, bytes, message) => {
    expect(refusal(bytes)).toMatch(message);
  });
});

describe('limits', () => {
  const limits = { ...LIMITS, unpackedBytes: 100_000, files: 3 };

  it('stops a small ZIP that unpacks to something huge', () => {
    const bomb = zip({ 'story.json': story, 'assets/a.png': new Uint8Array(5_000_000) });
    expect(bomb.length).toBeLessThan(20_000);
    expect(refusal(bomb, limits)).toMatch(/^file: unpacks to more than/);
  });

  it('does not believe the size a ZIP claims to unpack to', () => {
    const bomb = zip({ 'assets/a.png': new Uint8Array(5_000_000) });
    const view = new DataView(bomb.buffer, bomb.byteOffset);
    view.setUint32(22, 10, true); // the size in the file's own header
    const directory = view.getUint32(bomb.length - 6, true);
    view.setUint32(directory + 24, 10, true); // and in the ZIP's index
    expect(refusal(bomb, limits)).toMatch(/^file: unpacks to more than/);
  });

  it('limits the number of files, the ZIP and the story', () => {
    const many = zip({ 'story.json': story, 'assets/a.png': PNG, 'assets/b.png': PNG, 'assets/c.png': PNG });
    expect(refusal(many, limits)).toMatch(/more than 3 files/);
    expect(refusal(many, { ...LIMITS, zipBytes: 100 })).toMatch(/^file: is larger than/);
    expect(refusal(story, { ...LIMITS, storyBytes: 10 })).toMatch(/^story\.json: is larger than/);
    expect(refusal(zip({ 'story.json': story }), { ...LIMITS, storyBytes: 10 })).toMatch(/^story\.json: is larger/);
  });
});
