import { config } from './config.js';
import { createEngine } from './engines/index.js';
import { resolveUrl } from './resolvers/index.js';
import { extractVideoId } from './resolvers/YouTubeResolver.js';
import { extractPlaylistId, fetchPlaylistVideoIds, resolveVideos } from './services/youtubePlaylist.js';
import { LibraryStore } from './storage/LibraryStore.js';
import { PlaylistStore } from './storage/PlaylistStore.js';
import { SORT_MODES, sortTracks } from './models/sort.js';
import { exportBackup, importBackup } from './storage/backup.js';
import { Player } from './state/Player.js';
import { createHome } from './ui/Home.js';
import { createTrackList } from './ui/TrackList.js';
import { createTrackMenu } from './ui/TrackMenu.js';
import { createNowPlaying } from './ui/NowPlaying.js';
import { createLyrics } from './ui/Lyrics.js';
import { setupMediaSession } from './ui/mediaSession.js';
import { setupWakeLock } from './ui/wakeLock.js';

const store = new LibraryStore();
const playlistStore = new PlaylistStore();
const player = new Player(createEngine());

// null = home screen, 'all' = all tracks, otherwise a playlist id
let viewId = history.state?.view ?? null;
let playingViewId = 'all'; // the list the player queue was taken from

// --- DOM references ---
const $ = (id) => document.getElementById(id);
const form = $('add-form');
const input = $('url-input');
const addButton = $('add-btn');
const errorEl = $('form-error');
const emptyHint = $('empty-hint');

// --- Data helpers ---
const findPlaylist = (id) => playlistStore.getAll().find((p) => p.id === id);

// Sort mode is remembered for each list separately
const sortModes = JSON.parse(localStorage.getItem(config.sortKey) ?? '{}');
const sortOf = (id) => sortModes[id] ?? 'manual';

const tracksOf = (id) => sortTracks(storedTracksOf(id), sortOf(id));

function storedTracksOf(id) {
  const tracks = store.getAll();
  if (id === 'all') return tracks;
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return (findPlaylist(id)?.trackIds ?? []).map((t) => byId.get(t)).filter(Boolean);
}

/** Re-reads the playing list after any change and re-renders everything. */
function sync() {
  let tracks = tracksOf(playingViewId);
  const currentId = player.currentTrack?.id;
  // The playing track left its playlist: keep playing it from "All tracks"
  if (currentId && !tracks.some((t) => t.id === currentId)) {
    playingViewId = 'all';
    tracks = tracksOf('all');
  }
  player.setQueue(tracks); // triggers renderAll
}

function askNewPlaylist() {
  const name = prompt('Название плейлиста')?.trim();
  return name ? playlistStore.create(name) : null;
}

// --- UI components ---
const home = createHome($('home'), {
  onOpen: openView,
  onCreate: () => { if (askNewPlaylist()) renderAll(); },
});

const menu = createTrackMenu({
  getPlaylists: () => playlistStore.getAll(),
  renameTrack(trackId, title) {
    store.update(trackId, { title });
    sync();
  },
  editArtist(trackId, artist) {
    store.update(trackId, { artist });
    sync();
  },  
  exportData: () => exportBackup(store, playlistStore),
  importData: () => importInput.click(),
  togglePlaylist(playlistId, trackId) {
    const has = findPlaylist(playlistId).trackIds.includes(trackId);
    playlistStore[has ? 'removeTrack' : 'addTrack'](playlistId, trackId);
    sync();
  },
  removeFromPlaylist(playlistId, trackId) {
    playlistStore.removeTrack(playlistId, trackId);
    sync();
  },
  createPlaylistWith(trackId) {
    const playlist = askNewPlaylist();
    if (!playlist) return;
    playlistStore.addTrack(playlist.id, trackId);
    sync();
  },
  deleteTrack(trackId) {
    store.remove(trackId);
    playlistStore.removeTrackEverywhere(trackId);
    sync();
  },
});

const trackList = createTrackList($('track-list'), {
  onPlay: (index) => {
    playingViewId = viewId;
    player.playFrom(tracksOf(viewId), index);
  },
  onMenu: (trackId) => {
    const track = store.getAll().find((t) => t.id === trackId);
    menu.open(track, viewId === 'all' ? null : viewId);
  },
  onReorder: (ids) => {
    if (viewId === 'all') store.reorder(ids);
    else if (viewId) playlistStore.reorder(viewId, ids);
    sync();
  },
});

// --- Export and import ---
const importInput = $('import-file');
$('data-menu').addEventListener('click', () => menu.openData());
importInput.addEventListener('change', async () => {
  const file = importInput.files[0];
  importInput.value = ''; // so the same file can be picked again
  if (!file) return;
  errorEl.textContent = '';
  try {
    const added = await importBackup(file, store, playlistStore);
    Object.assign(sortModes, JSON.parse(localStorage.getItem(config.sortKey) ?? '{}'));
    sync();
    alert(`Импорт завершён. Новых треков: ${added}`);
  } catch (err) {
    errorEl.textContent = err.message;
  }
});

const sortSelect = $('sort');
sortSelect.append(...Object.entries(SORT_MODES).map(([value, label]) => new Option(label, value)));
sortSelect.addEventListener('change', () => {
  sortModes[viewId] = sortSelect.value;
  localStorage.setItem(config.sortKey, JSON.stringify(sortModes));
  sync();
});
const nowPlaying = createNowPlaying(player);
createLyrics($('lyrics'), player);

function renderAll() {
  // The opened playlist may no longer exist
  if (viewId && viewId !== 'all' && !findPlaylist(viewId)) viewId = null;

  const isHome = viewId === null;
  $('home').hidden = !isHome;
  $('view-header').hidden = isHome;
  $('track-list').hidden = isHome;
  emptyHint.hidden = true;

  if (isHome) {
    home.render({
      totalTracks: store.getAll().length,
      playlists: playlistStore.getAll(),
      playingViewId: player.currentTrack ? playingViewId : null,
    });
  } else {
    const tracks = tracksOf(viewId);
    $('view-title').textContent = viewId === 'all' ? 'Все треки' : findPlaylist(viewId).name;
    $('delete-playlist').hidden = viewId === 'all';
    sortSelect.value = sortOf(viewId);
    trackList.render(tracks, player.currentTrack?.id, sortOf(viewId) === 'manual');
    emptyHint.textContent = viewId === 'all'
      ? 'Вставьте ссылку, чтобы добавить первый трек'
      : 'В плейлисте пусто. Добавьте треки по ссылке или через ⋮ во «Всех треках»';
    emptyHint.hidden = tracks.length > 0;
  }
  nowPlaying.renderState();
  nowPlaying.renderTime();
}

// --- Navigation. History entries make the Android "back" button return home ---
function openView(id) {
  viewId = id;
  history.pushState({ view: id }, '');
  renderAll();
}

window.addEventListener('popstate', (event) => {
  menu.close();
  if (event.state?.player) return; // full player, handled by NowPlaying
  viewId = event.state?.view ?? null;
  renderAll();
});

$('back').addEventListener('click', () => history.back());
$('delete-playlist').addEventListener('click', () => {
  if (!confirm('Удалить плейлист? Треки останутся в библиотеке.')) return;
  playlistStore.remove(viewId);
  sync();
  history.back();
});

// --- Adding a whole YouTube playlist ---
async function addPlaylist(listId, targetId) {
  let target = targetId && targetId !== 'all' ? findPlaylist(targetId) : null;
  const name = target ? null : prompt('Название плейлиста', 'Плейлист с YouTube')?.trim();
  if (!target && !name) return false; // cancelled

  addButton.textContent = '…';
  const ids = await fetchPlaylistVideoIds(listId);

  // Videos that are already in the library are not downloaded or duplicated
  const known = new Map(store.getAll().map((t) => [t.youtubeId, t]));
  const fresh = ids.filter((id) => !known.has(id));
  const resolved = await resolveVideos(fresh, (done, total) => {
    addButton.textContent = `${done}/${total}`;
  });
  const added = resolved.filter(Boolean);
  added.forEach((track) => known.set(track.youtubeId, track));

  const trackIds = ids.map((id) => known.get(id)?.id).filter(Boolean);
  if (!trackIds.length) throw new Error('В плейлисте нет доступных видео');

  store.replaceAll([...store.getAll(), ...added]);
  target ??= playlistStore.create(name);
  trackIds.forEach((id) => playlistStore.addTrack(target.id, id));
  sync();
  alert(`Готово. Треков из плейлиста: ${trackIds.length}, недоступных: ${ids.length - trackIds.length}`);
  return true;
}

// --- Adding a track by link (inside a playlist it also goes into that playlist) ---
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorEl.textContent = '';
  addButton.disabled = true; // resolving takes a network round trip
  const targetId = viewId; // the user may navigate away while resolving
  const url = input.value.trim();
  try {
    const listId = extractPlaylistId(url);
    // A "watch?v=...&list=..." link points to both a video and a playlist
    if (listId && (!extractVideoId(url) || confirm('Добавить весь плейлист? «Отмена» добавит только это видео'))) {
      if (!(await addPlaylist(listId, targetId))) return;
    } else {
      const track = await resolveUrl(url);
      store.add(track);
      if (targetId && targetId !== 'all') playlistStore.addTrack(targetId, track.id);
      sync();
    }
    input.value = '';
  } catch (err) {
    errorEl.textContent = err.message;
  } finally {
    addButton.disabled = false;
    addButton.textContent = 'Добавить';
  }
});

// --- Last played track and position ---
// Read before the player subscriptions below start overwriting it
const resume = JSON.parse(localStorage.getItem(config.resumeKey) ?? 'null');
let savedSecond = -1;

function saveResume() {
  const track = player.currentTrack;
  if (!track) return localStorage.removeItem(config.resumeKey);
  const data = { trackId: track.id, position: player.position, viewId: playingViewId };
  localStorage.setItem(config.resumeKey, JSON.stringify(data));
}

function restoreResume() {
  if (!resume) return;
  const has = (id) => tracksOf(id).some((t) => t.id === resume.trackId);
  playingViewId = has(resume.viewId) ? resume.viewId : 'all';
  const tracks = tracksOf(playingViewId);
  const index = tracks.findIndex((t) => t.id === resume.trackId);
  if (index >= 0) player.restore(tracks, index, resume.position);
}

// --- Wiring ---
player.onTrackUpdate((track) => store.update(track.id, { durationSec: track.durationSec }));
player.onChange(renderAll);                  // structural changes: queue, play state, modes
player.onTime(nowPlaying.renderTime);        // frequent updates: position only
player.onChange(saveResume);
player.onTime(() => {
  const second = Math.floor(player.position);
  if (second === savedSecond) return; // at most one write per second of playback
  savedSecond = second;
  saveResume();
});

setupMediaSession(player);
// The iframe engine stops with the screen off, so keep the screen on while playing.
// The audio-stream engine plays in the background and does not need it.
if (config.engine === 'youtube-iframe') setupWakeLock(player);

sync();
restoreResume();