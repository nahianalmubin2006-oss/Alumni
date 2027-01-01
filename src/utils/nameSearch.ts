// Spellings people still use for places whose official spelling changed.
const SPELLINGS: Array<[RegExp, string]> = [
  [/\bchattogram\b/g, 'chittagong'],
  [/\bcumilla\b/g, 'comilla'],
  [/\bjessore\b/g, 'jashore'],
  [/\bbarisal\b/g, 'barishal'],
  [/\bbogra\b/g, 'bogura'],
  [/\bvarsity\b/g, 'university'],
];

const plain = (text: string) =>
  SPELLINGS.reduce(
    (value, [from, to]) => value.replace(from, to),
    text.toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()
  );

const initials = (text: string) =>
  plain(text.replace(/\(.*?\)/g, ' ')).split(' ').filter((word) => !['and', 'of', 'the', 'for', 'in'].includes(word)).map((word) => word[0]).join('');

/**
 * Finds names the way people type them: short forms (BUP, CSE), any word order
 * ("Dhaka University") and unfinished words ("professional"). Best matches come first.
 */
export function searchNames(names: string[], query: string, shortOf: (name: string) => string = () => ''): string[] {
  const q = plain(query);
  if (!q) return names;
  const words = q.split(' ').filter((word) => !['and', 'of', 'the'].includes(word));
  return names
    .map((name, index) => {
      const full = plain(name);
      const short = plain(shortOf(name));
      const parts = `${full} ${short}`.split(' ');
      const rank =
        short === q ? 0
          : initials(name) === q ? 1
            : words.length === full.split(' ').filter((part) => !['and', 'of', 'the'].includes(part)).length && words.every((word) => full.split(' ').includes(word)) ? 1.5
            : full.startsWith(q) ? 2
              : words.every((word) => parts.some((part) => part.startsWith(word))) ? 3
                : words.every((word) => full.includes(word)) ? 4 : -1;
      return { name, rank, index };
    })
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ name }) => name);
}
