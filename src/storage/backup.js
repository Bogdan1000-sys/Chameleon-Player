import { config } from '../config.js';
import { formatSort, parseSort } from '../models/sort.js';

const APP_ID = 'flamich-player';

function download(data, fileName) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = `${fileName}-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const readSort = () => JSON.parse(localStorage.getItem(config.sortKey) ?? '{}');

/** Saves the library and playlists to a JSON file. */
export function exportBackup({ store, playlistStore, albumStore, authorStore }) {
  download({
    app: APP_ID,
    version: 1,
    tracks: store.getAll(), // array order is the manual order
    playlists: playlistStore.getAll(),
    albums: albumStore.getAll(),
    authors: authorStore.getAll(),
    sort: readSort(),
  }, 'player-backup');
}

/**
 * Saves one playlist, album or author with everything it needs: tracks, albums and authors.
 * `catalogTracks` are tracks with album and author data applied.
 */
export function exportEntity({ store, playlistStore, albumStore, authorStore }, catalogTracks, type, id) {
  const source = { playlist: playlistStore, album: albumStore, author: authorStore }[type];
  const entity = source.getAll().find((item) => item.id === id);

  const ids = new Set(type === 'author'
    ? catalogTracks.filter((t) => t.authorId === id).map((t) => t.id)
    : entity.trackIds);
  const tracks = store.getAll().filter((t) => ids.has(t.id));

  // Other albums of these tracks are included partially: only the exported tracks
  const albums = albumStore.getAll().flatMap((album) => {
    if ((type === 'album' && album.id === id) || (type === 'author' && album.authorId === id)) return [album];
    const trackIds = album.trackIds.filter((t) => ids.has(t));
    return trackIds.length ? [{ ...album, trackIds, isPartial: true }] : [];
  });
  const authorIds = new Set([...tracks, ...albums].map((item) => item.authorId));
  if (type === 'author') authorIds.add(id);

  const viewId = type === 'playlist' ? id : `${type}:${id}`;
  const sort = readSort();

  download({
    app: APP_ID,
    version: 1,
    isPartial: true,
    tracks,
    playlists: type === 'playlist' ? [entity] : [],
    albums,
    authors: authorStore.getAll().filter((a) => authorIds.has(a.id)),
    sort: sort[viewId] ? { [viewId]: sort[viewId] } : {},
  }, `player-${type}-${entity.name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}`);
}

export const IMPORT_MODES = {
  add: 'Добавить (только новое)',
  update: 'Обновить (новое и замена совпадающих)',
  replace: 'Переписать (стереть всё текущее)',
};

/** Reads and validates a backup file; nothing is changed yet. */
export async function readBackup(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    data = null;
  }
  if (data?.app !== APP_ID || !Array.isArray(data.tracks) || !Array.isArray(data.playlists)) {
    throw new Error('Это не файл резервной копии плеера');
  }
  return data;
}

const hasId = (item, field) => typeof item?.id === 'string' && typeof item[field] === 'string';
const asList = (value) => (Array.isArray(value) ? value : []);

/**
 * Merges lists of objects. New items are appended, matching ones are overwritten only with `overwrite`.
 * Returns the list and a map "id in the file -> id in the result".
 */
function merge(current, incoming, overwrite, isSame = (a, b) => a.id === b.id) {
  const items = [...current];
  const ids = new Map();
  for (const source of incoming) {
    const index = items.findIndex((item) => isSame(item, source));
    if (index < 0) items.push(source);
    else if (overwrite) items[index] = { ...items[index], ...source, id: items[index].id };
    ids.set(source.id, index < 0 ? source.id : items[index].id);
  }
  return { items, ids };
}

/** Puts `ids` first in the given order, the rest keep their places after them. */
function reorder(items, ids) {
  const rank = new Map(ids.map((id, i) => [id, i]));
  const rankOf = (item) => rank.get(item.id) ?? Number.MAX_SAFE_INTEGER;
  return items.sort((a, b) => rankOf(a) - rankOf(b));
}

/** mode: one of IMPORT_MODES. Returns the number of new tracks. */
export function importBackup(data, mode, { store, playlistStore, albumStore, authorStore }) {
  const isReplace = mode === 'replace';
  const overwrite = mode === 'update';
  const current = (source) => (isReplace ? [] : source.getAll());

  const oldTracks = current(store);
  // The same video added separately on another device counts as the same track
  const tracks = merge(
    oldTracks,
    data.tracks.filter((t) => hasId(t, 'title')),
    overwrite,
    (a, b) => a.id === b.id || Boolean(b.youtubeId && a.youtubeId === b.youtubeId),
  );
  const authors = merge(
    current(authorStore),
    asList(data.authors).filter((a) => hasId(a, 'name')),
    overwrite,
    (a, b) => a.id === b.id || a.name.toLowerCase() === b.name.toLowerCase(),
  );
  const authorId = (id) => authors.ids.get(id) ?? id;
  const added = tracks.items.length - oldTracks.length;

  // Lists (playlists and albums): translate track ids, then merge
  const mapList = (list) => ({
    ...list,
    trackIds: asList(list.trackIds).map((id) => tracks.ids.get(id)).filter(Boolean),
    ...(list.authorId && { authorId: authorId(list.authorId) }),
  });
  const mergeLists = (store_, incoming) => {
    const old = current(store_);
    const source = incoming.filter((l) => hasId(l, 'name')).map(mapList);
    const result = merge(old, source, overwrite).items;
    // A partially exported album must not lose the tracks that were not in the file
    for (const list of source.filter((l) => l.isPartial)) {
      const target = result.find((l) => l.id === list.id);
      const before = old.find((l) => l.id === list.id)?.trackIds ?? [];
      target.trackIds = [...new Set([...before, ...list.trackIds])];
      delete target.isPartial;
    }
    if (mode === 'add') {
      // Existing lists only get the new tracks appended
      for (const list of source) {
        const target = result.find((l) => l.id === list.id);
        target.trackIds = [...new Set([...target.trackIds, ...list.trackIds])];
        if (!target.coverUrl && list.coverUrl) target.coverUrl = list.coverUrl; // fill a missing cover
      }
    }
    return { result, source };
  };

  const playlists = mergeLists(playlistStore, data.playlists).result;
  const albums = mergeLists(albumStore, asList(data.albums));
  // A track belongs to one album: in "update" the file wins, in "add" the current album does
  const owner = new Map();
  const first = overwrite ? albums.source : current(albumStore);
  for (const album of [...first, ...albums.result]) {
    for (const id of album.trackIds) if (!owner.has(id)) owner.set(id, album.id);
  }
  for (const album of albums.result) {
    album.trackIds = [...new Set(album.trackIds)].filter((id) => owner.get(id) === album.id);
  }

  const fileOrder = data.tracks.map((t) => tracks.ids.get(t?.id)).filter(Boolean);
  const libraryTracks = tracks.items.map((t) => (t.authorId ? { ...t, authorId: authorId(t.authorId) } : t));
  store.replaceAll(mode === 'add' || data.isPartial ? libraryTracks : reorder(libraryTracks, fileOrder));
  playlistStore.replaceAll(playlists);
  albumStore.replaceAll(albums.result);
  authorStore.replaceAll(authors.items);

  const sort = isReplace ? {} : JSON.parse(localStorage.getItem(config.sortKey) ?? '{}');
  for (const [viewId, value] of Object.entries(data.sort ?? {})) {
    if (mode !== 'add' || !(viewId in sort)) sort[viewId] = formatSort(parseSort(value));
  }
  localStorage.setItem(config.sortKey, JSON.stringify(sort));
  return added;
}