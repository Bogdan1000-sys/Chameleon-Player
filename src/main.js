import { config } from './config.js';
import { createEngine } from './engines/index.js';
import { createAddPanel } from './ui/AddPanel.js';
import { LibraryStore } from './storage/LibraryStore.js';
import { PlaylistStore } from './storage/PlaylistStore.js';
import { EntityStore } from './storage/EntityStore.js';
import { createCatalog } from './models/catalog.js';
import { search, searchTracks } from './services/search.js';
import { openSheet, closeSheet, openForm, title as sheetTitle, action } from './ui/sheet.js';
import { entityRow, renderChips } from './ui/rows.js';
import { formatTrackCount } from './ui/format.js';
import { SORT_TYPES, SORT_DIRECTIONS, parseSort, formatSort, sortTracks } from './models/sort.js';
import { exportBackup, exportEntity, readBackup, importBackup, IMPORT_MODES } from './storage/backup.js';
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
const albumStore = new EntityStore(config.albumsKey);
const authorStore = new EntityStore(config.authorsKey);
const stores = { store, playlistStore, albumStore, authorStore };
const catalog = createCatalog(store, albumStore, authorStore);
const player = new Player(createEngine());

// Navigation: the tab and the list opened on top of it (null = the tab itself)
let tab = history.state?.tab ?? 'home';
let viewId = history.state?.view ?? null; // 'all', a playlist id, 'album:<id>' or 'author:<id>'
let playingViewId = 'all'; // the list the player queue was taken from; also 'found:<query>'
let searchFilter = 'all';
let collectionFilter = 'authors';
let selected = null; // Set of track ids while selecting, otherwise null

// --- DOM references ---
const $ = (id) => document.getElementById(id);
const form = $('add-form');
const errorEl = $('form-error');
const emptyHint = $('empty-hint');
const searchInput = $('search-input');

// --- Data helpers ---
const findPlaylist = (id) => playlistStore.getAll().find((p) => p.id === id);

/** Splits a view id into { type, id }. */
function parseView(view) {
  if (view === 'all') return { type: 'all' };
  const match = /^(album|author|found):(.*)$/s.exec(view ?? '');
  return match ? { type: match[1], id: match[2] } : { type: 'playlist', id: view };
}

/** The playlist, album or author behind a view (undefined / null when it does not exist). */
function entityOf(view) {
  const { type, id } = parseView(view);
  if (type === 'album') return albumStore.find(id);
  if (type === 'author') return authorStore.find(id);
  return type === 'all' ? { name: 'Все треки' } : findPlaylist(id);
}

// Sort mode is remembered for each list separately
const sortModes = JSON.parse(localStorage.getItem(config.sortKey) ?? '{}');
const sortOf = (id) => sortModes[id] ?? 'manual';

/** Search results keep their relevance order, other lists use the chosen sorting. */
const tracksOf = (id) =>
  parseView(id).type === 'found' ? storedTracksOf(id) : sortTracks(storedTracksOf(id), sortOf(id));

function storedTracksOf(view) {
  const tracks = catalog.tracks();
  const { type, id } = parseView(view);
  if (type === 'all') return tracks;
  if (type === 'found') return searchTracks(id, tracks);
  if (type === 'author') return tracks.filter((t) => t.authorId === id);
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return (entityOf(view)?.trackIds ?? []).map((t) => byId.get(t)).filter(Boolean);
}

/** Puts new tracks into the opened playlist, album or author. */
function addToView(view, trackIds) {
  if (!view || view === 'all') return;
  const { type, id } = parseView(view);
  if (type === 'album') catalog.moveToAlbum(trackIds, id);
  else if (type === 'author') trackIds.forEach((trackId) => store.update(trackId, { authorId: id }));
  else trackIds.forEach((trackId) => playlistStore.addTrack(id, trackId));
}

/** Re-reads the playing list after any change and re-renders everything. */
function sync() {
  let tracks = tracksOf(playingViewId);
  const currentId = player.currentTrack?.id;
  // The playing track left its list: keep playing it from "All tracks"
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

/** Calls onOk only for a link that really opens as a picture. */
function checkImage(url, onOk) {
  const image = new Image();
  image.onload = onOk;
  image.onerror = () => alert('Не удалось загрузить картинку по этой ссылке');
  image.src = url;
}

// --- Albums and authors ---
/** Creates (album = null) or edits an album; onSaved gets its id. */
function albumForm(album, onSaved) {
  openForm(album ? 'Изменить альбом' : 'Новый альбом', [
    { name: 'name', label: 'Название', value: album?.name, required: true },
    { name: 'author', label: 'Автор', value: authorStore.find(album?.authorId)?.name, options: authorStore.getAll().map((a) => a.name) },
    { name: 'coverUrl', label: 'Ссылка на обложку', value: album?.coverUrl },
  ], ({ name, author, coverUrl }) => {
    if (!name) return;
    const fields = { name, authorId: catalog.ensureAuthor(author), coverUrl };
    const id = album ? album.id : albumStore.create({ ...fields, trackIds: [] }).id;
    if (album) albumStore.update(id, fields);
    onSaved?.(id);
    sync();
  });
}

function authorForm(author, onSaved) {
  openForm(author ? 'Изменить автора' : 'Новый автор', [
    { name: 'name', label: 'Имя', value: author?.name, required: true },
    { name: 'imageUrl', label: 'Ссылка на картинку', value: author?.imageUrl },
  ], (fields) => {
    if (!fields.name) return;
    const id = author ? author.id : authorStore.create(fields).id;
    if (author) authorStore.update(id, fields);
    onSaved?.(id);
    sync();
  });
}

function playlistForm(playlist) {
  openForm('Изменить плейлист', [
    { name: 'name', label: 'Название', value: playlist.name, required: true },
    { name: 'coverUrl', label: 'Ссылка на обложку', value: playlist.coverUrl },
  ], ({ name, coverUrl }) => {
    if (!name) return;
    const save = (patch) => {
      playlistStore.update(playlist.id, patch);
      sync();
    };
    save({ name });
    if (coverUrl) checkImage(coverUrl, () => save({ coverUrl }));
    else save({ coverUrl }); // an empty field removes the cover
  });
}

/** "⋮" of a playlist, album or author: in the header or on a home tile. */
function openViewMenu(view) {
  const { type, id } = parseView(view);
  const entity = entityOf(view);
  const edit = () => {
    if (type === 'album') return albumForm(entity);
    if (type === 'author') return authorForm(entity);
    playlistForm(entity);
  };
  const exportIt = () => {
    closeSheet();
    exportEntity(stores, catalog.tracks(), type, id);
  };
  const remove = () => {
    closeSheet();
    // if (!confirm(`Удалить «${entity.name}»? Треки останутся в библиотеке.`)) return;
    if (type === 'album') albumStore.remove(id);
    else if (type === 'author') catalog.removeAuthor(id);
    else playlistStore.remove(id);
    sync();
    if (view === viewId) history.back(); // the deleted list was open
  };
  openSheet(
    sheetTitle(entity.name),
    action('Изменить', edit),
    action('Экспортировать', exportIt),
    action('Удалить', remove, 'danger')
  );
}

// --- UI components ---
const home = createHome($('home'), {
  onOpen: openView,
  onMenu: openViewMenu,
  onCreate: () => { if (askNewPlaylist()) renderAll(); },
});

const menu = createTrackMenu({
  getPlaylists: () => playlistStore.getAll(),
  select(trackId) {
    selected = new Set([trackId]);
    renderAll();
  },
  getAlbums: () => albumStore.getAll(),
  getAuthors: () => authorStore.getAll(),
  setAlbum(trackId, albumId) {
    catalog.moveToAlbum([trackId], albumId);
    sync();
  },
  setAuthor(trackId, authorId) {
    // Unlinking leaves the original artist name of the video
    store.update(trackId, { authorId });
    sync();
  },
  createAlbumWith: (trackId) => albumForm(null, (id) => catalog.moveToAlbum([trackId], id)),
  createAuthorWith: (trackId) => authorForm(null, (authorId) => store.update(trackId, { authorId })),
  renameTrack(trackId, title) {
    store.update(trackId, { title });
    sync();
  },
  editArtist(trackId, artist) {
    store.update(trackId, { artist, authorId: null });
    sync();
  },  
  editCover(trackId, url) {
    const save = () => {
      store.update(trackId, { customCover: url }); // the original coverUrl is kept
      sync();
    };
    if (url) checkImage(url, save);
    else save();
  },
  exportData: () => exportBackup(stores),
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
    catalog.moveToAlbum([trackId], null);
    sync();
  },
});

const trackList = createTrackList($('track-list'), {
  onToggle: (trackId) => {
    if (!selected.delete(trackId)) selected.add(trackId);
    renderAll();
  },
  onPlay: (index) => {
    playingViewId = viewId;
    player.playFrom(tracksOf(viewId), index);
  },
  onMenu: (trackId) => openTrackMenu(trackId, parseView(viewId)),
  onReorder: (ids) => {
    const { type, id } = parseView(viewId);
    if (type === 'all') store.reorder(ids);
    else if (type === 'album') albumStore.update(id, { trackIds: ids });
    else if (type === 'playlist') playlistStore.reorder(id, ids);
    sync();
  },
});

function openTrackMenu(trackId, source) {
  menu.open(catalog.tracks().find((t) => t.id === trackId), source);
}

const foundList = createTrackList($('search-tracks'), {
  onPlay: (index) => {
    const query = searchInput.value.trim();
    // Without a query the list shows recent tracks: play the tapped one from "All tracks"
    playingViewId = query ? `found:${query}` : 'all';
    const tracks = tracksOf(playingViewId);
    player.playFrom(tracks, tracks.findIndex((t) => t.id === shownFound[index].id));
  },
  onMenu: (trackId) => openTrackMenu(trackId, { type: 'search' }),
});
let shownFound = []; // tracks currently listed on the search page

// --- Selecting several tracks ---
/** Selected ids in the order they are shown. */
const selectedIds = () => tracksOf(viewId).map((t) => t.id).filter((id) => selected.has(id));

function finishSelection() {
  selected = null;
  sync();
}

function addSelected() {
  const ids = selectedIds();
  const addTo = (view) => {
    closeSheet();
    addToView(view, ids);
    finishSelection();
  };
  const rows = [
    ...playlistStore.getAll().map((p) => action(`Плейлист: ${p.name}`, () => addTo(p.id))),
    ...albumStore.getAll().map((a) => action(`Альбом: ${a.name}`, () => addTo(`album:${a.id}`))),
    ...authorStore.getAll().map((a) => action(`Автор: ${a.name}`, () => addTo(`author:${a.id}`))),
  ];
  openSheet(
    sheetTitle(`Добавить треки: ${ids.length}`),
    ...rows,
    action('+ Новый плейлист', () => {
      const playlist = askNewPlaylist();
      if (playlist) addTo(playlist.id);
    }),
    action('+ Новый альбом', () => albumForm(null, (id) => addTo(`album:${id}`))),
    action('+ Новый автор', () => authorForm(null, (id) => addTo(`author:${id}`))),
  );
}

function deleteSelected() {
  const ids = selectedIds();
  const { type, id } = parseView(viewId);
  const items = [sheetTitle(`Выбрано треков: ${ids.length}`)];
  if (type === 'playlist') {
    items.push(action('Убрать из этого плейлиста', () => {
      closeSheet();
      ids.forEach((trackId) => playlistStore.removeTrack(id, trackId));
      finishSelection();
    }));
  }
  items.push(action('Удалить из библиотеки', () => {
    closeSheet();
    store.replaceAll(store.getAll().filter((t) => !ids.includes(t.id)));
    ids.forEach((trackId) => playlistStore.removeTrackEverywhere(trackId));
    catalog.moveToAlbum(ids, null);
    finishSelection();
  }, 'danger'));
  openSheet(...items);
}

$('select-start').addEventListener('click', () => {
  selected = new Set();
  renderAll();
});
$('select-cancel').addEventListener('click', () => {
  selected = null;
  renderAll();
});
$('select-all').addEventListener('click', () => {
  const ids = tracksOf(viewId).map((t) => t.id);
  selected = new Set(selected.size === ids.length ? [] : ids); // a second tap clears
  renderAll();
});
$('select-add').addEventListener('click', addSelected);
$('select-delete').addEventListener('click', deleteSelected);

// --- Export and import ---
const importInput = $('import-file');
$('data-menu').addEventListener('click', () => menu.openData());
importInput.addEventListener('change', async () => {
  const file = importInput.files[0];
  importInput.value = ''; // so the same file can be picked again
  if (!file) return;
  errorEl.textContent = '';
  try {
    const data = await readBackup(file);
    // A single playlist / album / author file must not wipe the whole library
    const modes = Object.entries(IMPORT_MODES).filter(([mode]) => !(data.isPartial && mode === 'replace'));
    openSheet(
      sheetTitle('Как импортировать?'),
      ...modes.map(([mode, label]) =>
        action(label, () => runImport(data, mode), mode === 'replace' ? 'danger' : '')),
    );
  } catch (err) {
    errorEl.textContent = err.message;
  }
});

function runImport(data, mode) {
  closeSheet();
  if (mode === 'replace' && !confirm('Стереть все треки, плейлисты, альбомы и авторов и взять их из файла?')) return;
  const added = importBackup(data, mode, stores);
  // The saved sort modes have changed
  for (const key of Object.keys(sortModes)) delete sortModes[key];
  Object.assign(sortModes, JSON.parse(localStorage.getItem(config.sortKey) ?? '{}'));
  sync();
  alert(`Импорт завершён.`); //  Новых треков: ${added}
}

// --- Sorting: type and direction ---
const sortSelect = $('sort');
const directionSelect = $('sort-direction');
const toOptions = (labels) => Object.entries(labels).map(([value, label]) => new Option(label, value));
sortSelect.append(...toOptions(SORT_TYPES));
directionSelect.append(...toOptions(SORT_DIRECTIONS));

function saveSort() {
  sortModes[viewId] = formatSort({ type: sortSelect.value, direction: directionSelect.value });
  localStorage.setItem(config.sortKey, JSON.stringify(sortModes));
  sync();
}
sortSelect.addEventListener('change', saveSort);
directionSelect.addEventListener('change', saveSort);
const nowPlaying = createNowPlaying(player);
createLyrics($('lyrics'), player, {
  onOffset: (trackId, lyricsOffset) => store.update(trackId, { lyricsOffset }),
});

const SEARCH_FILTERS = { all: 'Всё', tracks: 'Треки', authors: 'Авторы', albums: 'Альбомы', playlists: 'Плейлисты' };
const COLLECTION_FILTERS = { authors: 'Авторы', albums: 'Альбомы' };

const authorRow = (author, tracks) => entityRow({
  view: `author:${author.id}`, name: author.name, image: author.imageUrl, isRound: true,
  info: formatTrackCount(tracks.filter((t) => t.authorId === author.id).length),
});
const albumRow = (album) => entityRow({
  view: `album:${album.id}`, name: album.name, image: album.coverUrl,
  info: [authorStore.find(album.authorId)?.name, formatTrackCount(album.trackIds.length)].filter(Boolean).join(' · '),
});

function renderSearch() {
  const query = searchInput.value.trim();
  const tracks = catalog.tracks();
  const wants = (kind) => searchFilter === 'all' || searchFilter === kind;
  const find = (items) => search(query, items, (item) => [item.name]);
  renderChips($('search-chips'), SEARCH_FILTERS, searchFilter);

  const rows = [];
  if (query) {
    if (wants('authors')) rows.push(...find(authorStore.getAll()).map((a) => authorRow(a, tracks)));
    if (wants('albums')) rows.push(...find(albumStore.getAll()).map(albumRow));
    if (wants('playlists')) {
      rows.push(...find(playlistStore.getAll()).map((p) => entityRow({
        view: p.id, name: p.name, image: p.coverUrl, info: `Плейлист · ${formatTrackCount(p.trackIds.length)}`,
      })));
    }
  }
  $('search-entities').replaceChildren(...rows);

  // An empty query shows the recently added tracks
  shownFound = !query ? sortTracks(tracks, 'date:desc').slice(0, 10) : wants('tracks') ? searchTracks(query, tracks) : [];
  foundList.render(shownFound, player.currentTrack?.id, false);
  $('search-empty').textContent = query
    ? (rows.length || shownFound.length ? '' : 'Ничего не найдено')
    : (shownFound.length ? 'Недавно добавленные' : 'Здесь пока пусто');
}

function renderCollection() {
  renderChips($('collection-chips'), COLLECTION_FILTERS, collectionFilter);
  const tracks = catalog.tracks();
  const rows = collectionFilter === 'authors'
    ? authorStore.getAll().map((a) => authorRow(a, tracks))
    : albumStore.getAll().map(albumRow);
  if (!rows.length) {
    const hint = document.createElement('p');
    hint.className = 'empty-hint';
    hint.textContent = collectionFilter === 'authors' ? 'Нажмите «+», чтобы создать автора' : 'Нажмите «+», чтобы создать альбом';
    rows.push(hint);
  }
  $('collection-list').replaceChildren(...rows);
}

function renderAll() {
  // The opened playlist, album or author may no longer exist
  if (viewId && !entityOf(viewId)) viewId = null;

  const isRoot = viewId === null;
  form.hidden = isRoot && tab !== 'home';
  $('home').hidden = !(isRoot && tab === 'home');
  $('search-page').hidden = !(isRoot && tab === 'search');
  $('collection-page').hidden = !(isRoot && tab === 'library');
  $('view-header').hidden = isRoot;
  $('sort-bar').hidden = isRoot || Boolean(selected);
  $('select-bar').hidden = isRoot || !selected;
  $('track-list').hidden = isRoot;
  $('view-albums').hidden = true;
  emptyHint.hidden = true;
  for (const button of $('tabs').children) button.classList.toggle('is-active', button.dataset.tab === tab);

  if (!isRoot) renderView();
  else if (tab === 'search') renderSearch();
  else if (tab === 'library') renderCollection();
  else {
    home.render({
      totalTracks: store.getAll().length,
      playlists: playlistStore.getAll(),
      playingViewId: player.currentTrack ? playingViewId : null,
    });
  }
  nowPlaying.renderState();
  nowPlaying.renderTime();
}

function renderView() {
  const { type: kind, id } = parseView(viewId);
  const tracks = tracksOf(viewId);
  $('view-title').textContent = entityOf(viewId).name;
  $('view-menu').hidden = kind === 'all';

  const { type, direction } = parseSort(sortOf(viewId));
  sortSelect.value = type;
  directionSelect.value = direction;
  directionSelect.disabled = type === 'manual'; // manual order has no direction
  trackList.render(tracks, player.currentTrack?.id, type === 'manual' && kind !== 'author', selected);
  if (selected) {
    $('select-count').textContent = `✓ ${selected.size}`;
    $('select-add').disabled = $('select-delete').disabled = !selected.size;
  }

  if (kind === 'author') {
    const albums = albumStore.getAll().filter((a) => a.authorId === id);
    $('view-albums').replaceChildren(...albums.map(albumRow));
    $('view-albums').hidden = !albums.length;
  }
  emptyHint.textContent = kind === 'all'
    ? 'Нажмите «Добавить треки», чтобы начать'
    : 'Здесь пока нет треков. Добавьте их кнопкой выше или через ⋮ у трека';
  emptyHint.hidden = tracks.length > 0;
}

// --- Navigation. History entries make the Android "back" button return ---
function navigate(nextTab, view) {
  selected = null;
  tab = nextTab;
  viewId = view;
  history.pushState({ tab, view }, '');
  renderAll();
}
function openView(view) {
  navigate(tab, view);
}

window.addEventListener('popstate', (event) => {
  closeSheet();
  if (event.state?.player) return; // full player, handled by NowPlaying
  selected = null;
  tab = event.state?.tab ?? 'home';
  viewId = event.state?.view ?? null;
  renderAll();
});

$('back').addEventListener('click', () => history.back());
$('view-menu').addEventListener('click', () => openViewMenu(viewId));
$('tabs').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (button && (button.dataset.tab !== tab || viewId)) navigate(button.dataset.tab, null);
});
for (const id of ['search-entities', 'collection-list', 'view-albums']) {
  $(id).addEventListener('click', (event) => {
    const row = event.target.closest('.entity');
    if (row) openView(row.dataset.view);
  });
}
searchInput.addEventListener('input', renderSearch);
$('search-chips').addEventListener('click', (event) => {
  searchFilter = event.target.dataset.value ?? searchFilter;
  renderSearch();
});
$('collection-chips').addEventListener('click', (event) => {
  collectionFilter = event.target.dataset.value ?? collectionFilter;
  renderCollection();
});
$('create-entity').addEventListener('click', () => {
  if (collectionFilter === 'authors') authorForm(null);
  else albumForm(null);
});

// --- Adding tracks by links ---
const addPanel = createAddPanel({
  openButton: $('add-open'),
  store,
  playlistStore,
  addToView,
  sync,
  getTargets: () => [
    ...playlistStore.getAll().map((p) => ({ view: p.id, name: `Плейлист: ${p.name}` })),
    ...albumStore.getAll().map((a) => ({ view: `album:${a.id}`, name: `Альбом: ${a.name}` })),
    ...authorStore.getAll().map((a) => ({ view: `author:${a.id}`, name: `Автор: ${a.name}` })),
  ],
});
$('add-open').addEventListener('click', () => addPanel.open(viewId));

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
  const has = (id) => id && tracksOf(id).some((t) => t.id === resume.trackId);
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