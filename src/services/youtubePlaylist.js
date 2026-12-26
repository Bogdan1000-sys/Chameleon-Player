import { loadYouTubeApi } from '../engines/youtubeApi.js';
import { resolveUrl } from '../resolvers/index.js';

const TIMEOUT_MS = 15000;
const PARALLEL = 4; // simultaneous metadata requests

/** Returns the "list" parameter of a YouTube link, or null. */
export function extractPlaylistId(url) {
  let parsed;
  try { parsed = new URL(url); } catch { return null; }
  if (!/(^|\.)(youtube\.com|youtu\.be)$/.test(parsed.hostname)) return null;
  return parsed.searchParams.get('list');
}

/** Reads video ids through a temporary hidden player, so the current playback is not touched. */
export async function fetchPlaylistVideoIds(listId) {
  const YT = await loadYouTubeApi();
  const host = document.createElement('div');
  const mount = document.createElement('div');
  host.className = 'yt-host';
  host.append(mount);
  document.body.append(host);

  let player;
  let poll;
  let timeout;
  try {
    return await new Promise((resolve, reject) => {
      const fail = () => reject(new Error('Не удалось открыть плейлист. Он должен быть открытым или по ссылке'));
      timeout = setTimeout(fail, TIMEOUT_MS);
      player = new YT.Player(mount, {
        width: '200',
        height: '200',
        events: {
          onReady: () => {
            player.cuePlaylist({ listType: 'playlist', list: listId });
            poll = setInterval(() => {
              const ids = player.getPlaylist();
              if (ids?.length) resolve(ids);
            }, 250);
          },
          onError: fail,
        },
      });
    });
  } finally {
    clearInterval(poll);
    clearTimeout(timeout);
    player?.destroy();
    host.remove();
  }
}

/** Resolves metadata for every id, keeping the order. Unavailable videos become null. */
export async function resolveVideos(ids, onProgress) {
  const tracks = new Array(ids.length).fill(null);
  let next = 0;
  let done = 0;

  async function worker() {
    while (next < ids.length) {
      const i = next++;
      try {
        tracks[i] = await resolveUrl(`https://www.youtube.com/watch?v=${ids[i]}`);
      } catch { /* removed or private video */ }
      onProgress(++done, ids.length);
    }
  }

  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return tracks;
}