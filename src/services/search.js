/** Fuzzy search by trigrams: tolerates typos and unfinished words. */
const THRESHOLD = 0.4; // share of the query trigrams that must be found

const normalize = (text = '') =>
  text.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Words are padded so that their beginnings weigh more; query words stay open at the end. */
function trigrams(text, closed) {
  const grams = new Set();
  for (const word of normalize(text).split(' ').filter(Boolean)) {
    const padded = closed ? `  ${word} ` : `  ${word}`;
    for (let i = 0; i + 3 <= padded.length; i++) grams.add(padded.slice(i, i + 3));
  }
  return grams;
}

function score(query, grams, text) {
  if (!grams.size) return 0;
  const target = trigrams(text, true);
  let hits = 0;
  for (const gram of grams) if (target.has(gram)) hits++;
  return hits / grams.size + (normalize(text).includes(query) ? 1 : 0);
}

/** textsOf(item) returns [main text, extra texts...]; a match in the main one ranks higher. */
export function search(query, items, textsOf) {
  const clean = normalize(query);
  const grams = trigrams(query, false);
  return items
    .map((item) => {
      const [main, ...extra] = textsOf(item);
      const full = [main, ...extra].join(' ');
      return { item, rank: Math.max(score(clean, grams, main), score(clean, grams, full) * 0.9) };
    })
    .filter((r) => r.rank >= THRESHOLD)
    .sort((a, b) => b.rank - a.rank)
    .map((r) => r.item);
}

export const searchTracks = (query, tracks) =>
  search(query, tracks, (t) => [t.title, t.artist, t.albumName]);