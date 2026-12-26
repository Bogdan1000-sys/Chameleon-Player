import { formatTrackCount } from './format.js';

/** Home screen: a wide "All tracks" tile and playlist tiles in two columns. */
export function createHome(container, { onOpen, onCreate }) {
  container.addEventListener('click', (event) => {
    const tile = event.target.closest('.tile');
    if (!tile) return;

    if (tile.dataset.action === 'create') onCreate();
    else onOpen(tile.dataset.view);
  });

  return {
    /** playingViewId: the tile of the list that is playing right now is highlighted (or null). */
    render({ totalTracks, playlists, playingViewId }) {
      const tiles = [
        buildTile({ view: 'all', name: 'Все треки', count: totalTracks, isWide: true }),
        ...playlists.map((p) => buildTile({ view: p.id, name: p.name, count: p.trackIds.length })),
        buildCreateTile(),
      ];
      tiles.forEach((tile) => {
        if (tile.dataset.view === playingViewId) tile.setAttribute('aria-current', 'true');
      });

      if (totalTracks === 0) tiles.push(buildHint());
      container.replaceChildren(...tiles);
    },
  };
}

function buildTile({ view, name, count, isWide = false }) {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = isWide ? 'tile tile-wide' : 'tile';
  tile.dataset.view = view;

  // textContent: playlist names are typed by the user
  const nameEl = document.createElement('span');
  nameEl.className = 'tile-name';
  nameEl.textContent = name;
  const countEl = document.createElement('span');
  countEl.className = 'tile-count';
  countEl.textContent = formatTrackCount(count);

  tile.append(nameEl, countEl);
  return tile;
}

function buildCreateTile() {
  const tile = document.createElement('button');
  tile.type = 'button';
  tile.className = 'tile tile-create';
  tile.dataset.action = 'create';
  tile.textContent = '+ Новый плейлист';
  return tile;
}

function buildHint() {
  const hint = document.createElement('p');
  hint.className = 'empty-hint tile-hint';
  hint.textContent = 'Вставьте ссылку выше, чтобы добавить первый трек';
  return hint;
}
