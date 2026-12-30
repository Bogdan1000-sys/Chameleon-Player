import { formatTrackCount } from './format.js';

/** Home screen: a wide "All tracks" tile and playlist tiles in two columns. */
export function createHome(container, { onOpen, onCreate, onMenu }) {
  container.addEventListener('click', (event) => {
    const more = event.target.closest('.tile-more');
    if (more) return onMenu(more.dataset.view);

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
        ...playlists.map(buildPlaylistTile),
        buildCreateTile(),
      ];
      tiles.forEach((node) => {
        const tile = node.querySelector('.tile') ?? node; // playlist tiles are wrapped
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

/** A button cannot hold another button, so "⋮" sits next to the tile in a wrapper. */
function buildPlaylistTile({ id, name, trackIds, coverUrl }) {
  const wrap = document.createElement('div');
  wrap.className = 'tile-wrap';

  const tile = buildTile({ view: id, name, count: trackIds.length });
  if (coverUrl) {
    tile.classList.add('has-cover');
    tile.style.setProperty('--cover', `url(${JSON.stringify(coverUrl)})`);
  }

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'tile-more';
  more.dataset.view = id;
  more.setAttribute('aria-label', `Действия с плейлистом «${name}»`);
  more.textContent = '⋮';

  wrap.append(tile, more);
  return wrap;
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
  hint.textContent = 'Нажмите «Добавить треки», чтобы начать';
  return hint;
}