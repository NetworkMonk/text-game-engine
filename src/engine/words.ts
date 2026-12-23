/** Lowercases, removes accents and punctuation, and splits into words. */
export function tokenize(text: string): string[] {
  return text
    .normalize('NFKD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '');
}

const FILLERS = new Set(['the', 'a', 'an', 'my', 'please']);

/** The words of a phrase that carry meaning. Used for input and for story names alike. */
export function keywords(text: string): string[] {
  return tokenize(text).filter((word) => !FILLERS.has(word));
}

export function sameWords(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((word, i) => word === b[i]);
}

/** Edit distance where a swap of two neighbouring letters counts as one mistake. */
export function distance(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, beforeLast[j - 2]! + 1);
      }
      row.push(best);
    }
    beforeLast = last;
    last = row;
  }
  return last[b.length]!;
}

/** Corrects a mistyped word, but only when exactly one known word is close enough. */
export function correct(word: string, known: Iterable<string>): string | undefined {
  const allowed = word.length < 4 ? 0 : word.length < 8 ? 1 : 2;
  if (allowed === 0) return undefined;
  const close = [...new Set(known)].filter((candidate) => distance(word, candidate) <= allowed);
  return close.length === 1 ? close[0] : undefined;
}

/** The nearest name to a wrong one, for "Did you mean" messages to authors. */
export function suggest(name: string, known: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestDistance = Math.max(2, Math.floor(name.length / 3)) + 1;
  for (const candidate of known) {
    const d = distance(name, candidate);
    if (d < bestDistance) {
      best = candidate;
      bestDistance = d;
    }
  }
  return best;
}

/** "lantern" becomes "the lantern". Names with a capital, such as "Mrs Ito", stay as they are. */
export function withThe(name: string): string {
  return isProper(name) ? name : `the ${name}`;
}

export function withA(name: string): string {
  if (isProper(name)) return name;
  return /^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`;
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function isProper(name: string): boolean {
  const first = name.charAt(0);
  return first !== first.toLowerCase();
}
