import { formatTime } from './format.js';
import { enableDragReorder } from './dragReorder.js';

/**
 * Renders the queue as rows with thumbnails. Uses event delegation,
 * so re-rendering does not require re-attaching listeners.
 */
export function createTrackList(listEl, { onPlay, onMenu, onReorder, onToggle }) {
  const drag = enableDragReorder(listEl, { onDrop: onReorder });

  listEl.addEventListener('click', (event) => {
    const item = event.target.closest('li');
    if (!item || event.target.closest('.handle')) return;

    if (listEl.classList.contains('selecting')) onToggle(item.dataset.id);
    else if (event.target.closest('.more')) onMenu(item.dataset.id);
    else onPlay(Number(item.dataset.index));
  });

  return {
    /** selected: a Set of ids in selection mode, otherwise null. */
    render(tracks, currentId, isDraggable, selected = null) {
      if (drag.isDragging()) return; // do not rebuild rows under the finger
      listEl.classList.toggle('selecting', Boolean(selected));
      const items = tracks.map((track, index) => {
        const item = buildItem(track, index, track.id === currentId, isDraggable && !selected);
        if (selected) markSelectable(item, selected.has(track.id));
        return item;
      });
      listEl.replaceChildren(...items);
    },
  };
}

/** Replaces the handle / number with a check mark and hides "⋮". */
function markSelectable(item, isSelected) {
  const check = document.createElement('span');
  check.className = 'number check';
  check.textContent = isSelected ? '✓' : '';
  item.firstElementChild.replaceWith(check);
  item.querySelector('.more').remove();
  item.classList.toggle('is-selected', isSelected);
  item.querySelector('.track').setAttribute('aria-pressed', String(isSelected));
}

/** Small 16:9 thumbnail (no black bars, unlike hqdefault). */
function thumbUrl(track) {
  if (track.customCover) return track.customCover;
  return track.youtubeId
    ? `https://i.ytimg.com/vi/${track.youtubeId}/mqdefault.jpg`
    : track.coverUrl;
}

function buildItem(track, index, isCurrent, isDraggable) {
  const li = document.createElement('li');
  li.dataset.id = track.id;
  li.dataset.index = index;

  const main = document.createElement('button');
  main.type = 'button';
  main.className = 'track';
  if (isCurrent) main.setAttribute('aria-current', 'true');

  const url = thumbUrl(track);
  if (url) {
    const thumb = document.createElement('img');
    thumb.className = 'thumb';
    thumb.loading = 'lazy'; // off-screen thumbnails are not downloaded
    thumb.decoding = 'async';
    thumb.alt = '';
    thumb.src = url;
    main.append(thumb);
  }

  // textContent: titles come from external sources
  const text = document.createElement('div');
  text.className = 'text';
  const name = document.createElement('div');
  name.textContent = track.title;
  const info = document.createElement('span');
  info.textContent = [track.artist, track.durationSec && formatTime(track.durationSec)]
    .filter(Boolean)
    .join(' · ');
  text.append(name, info);
  main.append(text);

  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'more';
  more.setAttribute('aria-label', `Действия с треком «${track.title}»`);
  more.textContent = '⋮';

  li.append(main, more);

  if (isDraggable) {
    const handle = document.createElement('span');
    handle.className = 'handle';
    handle.setAttribute('aria-hidden', 'true');
    handle.textContent = '≡';
    li.prepend(handle);
  } else {
    const number = document.createElement('span');
    number.className = 'number';
    number.textContent = index + 1;
    li.prepend(number);
  }
  
  return li;
}