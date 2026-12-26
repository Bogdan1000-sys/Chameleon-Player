import { createTrack } from '../models/track.js';

const VIDEO_ID_PATTERN = /^[\w-]{11}$/;

/** Extracts the 11-char video id from watch / youtu.be / shorts / embed / live links. */
export function extractVideoId(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }

  // Accept only YouTube hosts
  if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(parsed.hostname)) return null;

  let id = null;
  if (parsed.hostname === 'youtu.be') {
    id = parsed.pathname.slice(1);
  } else if (parsed.pathname === '/watch') {
    id = parsed.searchParams.get('v');
  } else {
    id = parsed.pathname.match(/^\/(?:shorts|embed|live)\/([^/?]+)/)?.[1];
  }
  return VIDEO_ID_PATTERN.test(id ?? '') ? id : null;
}

/** Fetches title / author / thumbnail via the public oEmbed endpoint (no API key). */
async function fetchOembed(videoId) {
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const response = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(watchUrl)}&format=json`
  );
  // oEmbed answers 401/404 for private, removed or non-embeddable videos
  if (!response.ok) throw new Error('Видео не найдено или его нельзя встроить');
  return response.json();
}

export async function resolveYouTube(url) {
  const videoId = extractVideoId(url);
  if (!videoId) throw new Error('Это не ссылка на видео YouTube');

  const meta = await fetchOembed(videoId);
  return createTrack({
    source: 'youtube',
    sourceUrl: url,
    youtubeId: videoId,
    title: meta.title,
    artist: meta.author_name,
    durationSec: 0, // oEmbed has no duration, the engine reports it on first play
    coverUrl: meta.thumbnail_url,
    preferredEngine: 'youtube-iframe',
  });
}
