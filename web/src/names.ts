/** Compare names the way people write them: without accents, in any order, with initials. */

const PARTICLES = new Set(["de", "da", "do", "dos", "das", "e"]);

/** Write a text in small letters without accents or punctuation. */
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replaceAll(/[\p{M}ºª]/gu, "")
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function parts(name: string): string[] {
  return fold(name)
    .split(" ")
    .filter((part) => part && !PARTICLES.has(part));
}

/** Tell whether two words differ by at most one letter. */
function oneApart(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length > 1) {
    return false;
  }
  const start = [...short].findIndex((letter, index) => letter !== long[index]);
  if (start === -1) {
    return true;
  }
  const same = long.length === short.length ? start + 1 : start;
  return short.slice(same) === long.slice(start + 1);
}

function wordScore(a: string, b: string): number {
  if (a === b) {
    return 1;
  }
  if (a.length === 1 || b.length === 1) {
    return a[0] === b[0] ? 0.8 : 0;
  }
  return Math.min(a.length, b.length) >= 4 && oneApart(a, b) ? 0.85 : 0;
}

/** Find the best partner for each word. Each word of the longer name counts only once. */
function pairUp(short: readonly string[], long: readonly string[]): number {
  const free = [...long];
  return short.reduce((total, word) => {
    const scores = free.map((other) => wordScore(word, other));
    const best = Math.max(0, ...scores);
    if (best > 0) {
      free.splice(scores.indexOf(best), 1);
    }
    return total + best;
  }, 0);
}

/** Say from 0 to 1 how alike two names are. Only the same words give 1. */
export function likeness(first: string, second: string): number {
  const [short, long] = [parts(first), parts(second)].sort((a, b) => a.length - b.length) as [
    string[],
    string[],
  ];
  if (short.length === 0) {
    return 0;
  }
  const score = pairUp(short, long) / short.length;
  // A single word, or words left over, cannot make anybody sure.
  const limit = short.length === long.length ? 1 : short.length === 1 ? 0.5 : 0.9;
  return Math.min(score, limit);
}
