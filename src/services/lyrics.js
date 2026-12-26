import { config } from '../config.js';

const API = 'https://lrclib.net/api/search';
const DURATION_TOLERANCE = 15; // seconds

/** Changes when the user renames the track or the artist, so the search runs again. */
export const lyricsKey = (track) => `${track.id}|${track.title}|${track.artist}`;

export function getCachedLyrics(track) {
  return readCache()[lyricsKey(track)] ?? null;
}

/** Returns { synced, plain, instrumental } or null when nothing suitable is found. */
export async function findLyrics(track) {
  for (const params of buildQueries(track)) {
    const response = await fetch(`${API}?${new URLSearchParams(params)}`);
    if (!response.ok) throw new Error(`Lyrics API: ${response.status}`);
    const best = pickBest(await response.json(), track.durationSec, Boolean(params.q));
    if (best) {
      const lyrics = { synced: best.syncedLyrics, plain: best.plainLyrics, instrumental: best.instrumental };
      localStorage.setItem(config.lyricsKey, JSON.stringify({ ...readCache(), [lyricsKey(track)]: lyrics }));
      return lyrics;
    }
  }
  return null;
}

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(config.lyricsKey)) ?? {};
  } catch {
    return {};
  }
}

/** Removes "(Official Video)", "[4K]" and similar noise from video titles. */
function clean(text = '') {
  return text
    .replace(/[([{【][^)\]}】]*[)\]}】]/g, ' ')
    .replace(/\b(official|music|lyrics?|video|audio|hd|4k|mv)\b/gi, ' ')
    .split('|')[0]
    .replace(/\s+/g, ' ')
    .trim();
}

/** From the most precise query to the loosest one. */
function buildQueries(track) {
  const title = clean(track.title);
  const artist = clean(track.artist.replace(/ - Topic$|VEVO$/i, ''));
  const [left, ...rest] = title.split(/\s+[-–—]\s+/);
  const queries = [];
  if (rest.length) queries.push({ track_name: rest.join(' '), artist_name: left }); // "Artist - Song"
  queries.push({ track_name: title, artist_name: artist });
  queries.push({ q: title });
  return queries;
}

/** Closest duration wins, timed lyrics are preferred. A loose query must match the duration. */
function pickBest(results, duration, isLoose) {
  const gap = (r) => (duration ? Math.abs(r.duration - duration) : 0);
  return results
    .filter((r) => r.instrumental || r.syncedLyrics || r.plainLyrics)
    .filter((r) => !isLoose || (duration && gap(r) <= DURATION_TOLERANCE))
    .sort((a, b) => Boolean(b.syncedLyrics) - Boolean(a.syncedLyrics) || gap(a) - gap(b))[0];
}