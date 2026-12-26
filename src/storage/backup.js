import { config } from '../config.js';
import { SORT_MODES } from '../models/sort.js';

const APP_ID = 'flamich-player';

/** Saves the library and playlists to a JSON file. */
export function exportBackup(store, playlistStore) {
  const data = {
    app: APP_ID,
    version: 1,
    tracks: store.getAll(), // array order is the manual order
    playlists: playlistStore.getAll(),
    sort: JSON.parse(localStorage.getItem(config.sortKey) ?? '{}'),
  };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = `player-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Merges a backup into the current data: nothing is removed, the order is taken from the file. */
export async function importBackup(file, store, playlistStore) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  if (data?.app !== APP_ID || !Array.isArray(data.tracks) || !Array.isArray(data.playlists)) {
    throw new Error('Это не файл резервной копии плеера');
  }

  const tracks = store.getAll();
  const idMap = new Map(); // id in the file -> id in the library
  let added = 0;
  for (const track of data.tracks) {
    if (typeof track?.id !== 'string' || typeof track.title !== 'string') continue;
    // The same video added separately on another device counts as the same track
    const existing = tracks.find((t) => t.id === track.id || (track.youtubeId && t.youtubeId === track.youtubeId));
    if (!existing) {
      tracks.push(track);
      added++;
    }
    idMap.set(track.id, existing?.id ?? track.id);
  }

  const playlists = playlistStore.getAll();
  for (const source of data.playlists) {
    if (typeof source?.id !== 'string' || typeof source.name !== 'string' || !Array.isArray(source.trackIds)) continue;
    let target = playlists.find((p) => p.id === source.id);
    if (!target) playlists.push((target = { id: source.id, name: source.name, trackIds: [] }));
    const ids = source.trackIds.map((id) => idMap.get(id)).filter(Boolean);
    target.trackIds = [...new Set([...ids, ...target.trackIds])]; // file order first
  }

  // Manual order of "All tracks": as in the file, tracks missing there go last
  const rank = new Map([...idMap.values()].map((id, i) => [id, i]));
  const rankOf = (track) => rank.get(track.id) ?? Number.MAX_SAFE_INTEGER;
  tracks.sort((a, b) => rankOf(a) - rankOf(b));

  const sort = JSON.parse(localStorage.getItem(config.sortKey) ?? '{}');
  for (const [viewId, mode] of Object.entries(data.sort ?? {})) {
    if (Object.hasOwn(SORT_MODES, mode)) sort[viewId] = mode;
  }
  localStorage.setItem(config.sortKey, JSON.stringify(sort));

  store.replaceAll(tracks);
  playlistStore.replaceAll(playlists);
  return added;
}