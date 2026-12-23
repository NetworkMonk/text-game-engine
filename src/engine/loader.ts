import { Unzip, UnzipInflate } from 'fflate';
import { checkStory } from './check.ts';
import { schemaProblems, storySchema } from './schema.ts';
import type { Problem, Story } from './schema.ts';

export const LIMITS = {
  zipBytes: 50 * 1024 * 1024,
  unpackedBytes: 100 * 1024 * 1024,
  files: 500,
  storyBytes: 5 * 1024 * 1024,
};
export type Limits = typeof LIMITS;

export type LoadResult =
  | { ok: true; story: Story; assets: Map<string, Uint8Array>; warnings: Problem[] }
  | { ok: false; problems: Problem[] };

/** A reason the file can't be opened, worded for the person who chose it. */
class LoadError extends Error {
  readonly path: string;
  constructor(path: string, message: string) {
    super(message);
    this.path = path;
  }
}

/** Opens an untrusted .json or .zip story and checks all of it. Never throws. */
export function loadStory(bytes: Uint8Array, limits: Limits = LIMITS): LoadResult {
  try {
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    const files = isZip ? unpack(bytes, limits) : new Map([['story.json', bytes]]);
    const storyFile = files.get('story.json');
    if (!storyFile) throw missingStory([...files.keys()]);
    if (storyFile.length > limits.storyBytes) {
      throw new LoadError('story.json', `is larger than ${megabytes(limits.storyBytes)}.`);
    }

    const parsed = storySchema.safeParse(parseJson(storyFile));
    if (!parsed.success) return { ok: false, problems: schemaProblems(parsed.error) };

    const assets = new Map([...files].filter(([path]) => path !== 'story.json'));
    for (const [path, content] of assets) checkAsset(path, content);

    const problems = checkStory(parsed.data, new Set(assets.keys()));
    if (problems.some((p) => p.severity === 'error')) return { ok: false, problems };
    return { ok: true, story: parsed.data, assets, warnings: problems };
  } catch (cause) {
    const problem =
      cause instanceof LoadError
        ? { path: cause.path, message: cause.message }
        : { path: 'file', message: 'could not be opened. It may be damaged.' };
    return { ok: false, problems: [{ severity: 'error', ...problem }] };
  }
}

/**
 * Unpacks in small pieces, counting the bytes that really come out. A ZIP states its own
 * unpacked size, but a hostile one can lie, so that number is never trusted.
 */
function unpack(bytes: Uint8Array, limits: Limits): Map<string, Uint8Array> {
  if (bytes.length > limits.zipBytes) {
    throw new LoadError('file', `is larger than ${megabytes(limits.zipBytes)}.`);
  }
  const files = new Map<string, Uint8Array>();
  let count = 0;
  let total = 0;
  let unfinished = 0;

  const unzip = new Unzip((file) => {
    if (++count > limits.files) throw new LoadError('file', `holds more than ${limits.files} files.`);
    const path = file.name;
    if (/^[/\\]|^[a-z]:|\\|(^|\/)\.\.(\/|$)/i.test(path)) {
      throw new LoadError(path, 'has an unsafe path.');
    }
    // Folders, and the extra files macOS adds to ZIPs.
    if (path.endsWith('/') || /(^|\/)(__MACOSX\/|\.DS_Store$|\._)/.test(path)) return;

    const chunks: Uint8Array[] = [];
    let size = 0;
    unfinished++;
    file.ondata = (error, chunk, final) => {
      if (error) throw error;
      size += chunk.length;
      total += chunk.length;
      if (total > limits.unpackedBytes) {
        throw new LoadError('file', `unpacks to more than ${megabytes(limits.unpackedBytes)}.`);
      }
      if (path === 'story.json' && size > limits.storyBytes) {
        throw new LoadError(path, `is larger than ${megabytes(limits.storyBytes)}.`);
      }
      chunks.push(chunk);
      if (final) {
        files.set(path, join(chunks, size));
        unfinished--;
      }
    };
    file.start();
  });
  unzip.register(UnzipInflate);
  const step = 16 * 1024;
  for (let i = 0; i < bytes.length; i += step) {
    unzip.push(bytes.subarray(i, i + step), i + step >= bytes.length);
  }
  if (unfinished > 0) throw new LoadError('file', 'is incomplete.');
  return files;
}

function join(chunks: Uint8Array[], size: number): Uint8Array {
  const whole = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}

function missingStory(paths: string[]): LoadError {
  const nested = paths.find((path) => path.endsWith('/story.json'));
  return nested
    ? new LoadError(nested, 'must be at the top of the ZIP. Zip the files themselves, not the folder around them.')
    : new LoadError('story.json', 'is missing from the ZIP.');
}

function parseJson(bytes: Uint8Array): unknown {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new LoadError('story.json', 'is not UTF-8 text.');
  }
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw new LoadError('story.json', `is not valid JSON: ${(cause as Error).message}`);
  }
}

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) =>
  signature.every((byte, i) => bytes[at + i] === byte);

const SIGNATURES: Record<string, (bytes: Uint8Array) => boolean> = {
  png: (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  jpeg: (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  webp: (b) => startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8),
  ogg: (b) => startsWith(b, [0x4f, 0x67, 0x67, 0x53]),
  mp3: (b) => startsWith(b, [0x49, 0x44, 0x33]) || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0),
};

function checkAsset(path: string, bytes: Uint8Array): void {
  if (!path.startsWith('assets/')) {
    throw new LoadError(path, 'is in the wrong place. Everything except story.json goes in the assets folder.');
  }
  const extension = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const matches = Object.hasOwn(SIGNATURES, extension) ? SIGNATURES[extension] : undefined;
  if (!matches) throw new LoadError(path, 'is not a supported type. Use PNG, JPEG, WebP, MP3 or OGG.');
  if (!matches(bytes)) throw new LoadError(path, `is not really a ${extension.toUpperCase()} file.`);
}

function megabytes(bytes: number): string {
  return `${Math.round((bytes / 1024 / 1024) * 10) / 10} MB`;
}
