/**
 * Bottom sheet with track actions: add to / remove from a playlist, delete.
 * It only builds the UI; every real action is delegated to `actions`.
 */
export function createTrackMenu(actions) {
  const backdrop = document.getElementById('sheet');
  const body = document.getElementById('sheet-body');
  let context = null; // { track, playlistId } while the sheet is open

  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) close(); // tap outside the sheet
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });

  /** playlistId: the playlist being viewed, or null when the track is opened from "All tracks". */
  function open(track, playlistId = null) {
    context = { track, playlistId };
    renderMain();
    backdrop.hidden = false;
  }

  function close() {
    backdrop.hidden = true;
    context = null;
  }

  function renderMain() {
    const { track, playlistId } = context;
    const added = new Date(track.addedAt).toLocaleString('ru', { dateStyle: 'medium', timeStyle: 'short' });
    const items = [title(track.title), title(`Добавлен: ${added}`), action('Добавить в плейлист…', renderPicker)];

    items.push(action('Переименовать', () => {
      const name = prompt('Название трека', track.title)?.trim();
      if (name) actions.renameTrack(track.id, name);
      close();
    }));

    items.push(action('Изменить исполнителя', () => {
      const artist = prompt('Исполнитель', track.artist)?.trim();
      if (artist) actions.editArtist(track.id, artist);
      close();
    }));

    if (playlistId) {
      items.push(action('Убрать из этого плейлиста', () => {
        actions.removeFromPlaylist(playlistId, track.id);
        close();
      }));
    }

    items.push(action('Удалить из библиотеки', () => {
      actions.deleteTrack(track.id);
      close();
    }, 'danger'));

    body.replaceChildren(...items);
  }

  /** Playlist picker: tapping a row toggles membership of the track. */
  function renderPicker() {
    const { track } = context;
    const rows = actions.getPlaylists().map((playlist) => {
      const isOn = playlist.trackIds.includes(track.id);
      const row = action(`${isOn ? '✓ ' : ''}${playlist.name}`, () => {
        actions.togglePlaylist(playlist.id, track.id);
        renderPicker(); // refresh the checkmarks
      });
      row.classList.toggle('is-on', isOn);
      return row;
    });

    body.replaceChildren(
      title('Добавить в плейлист'),
      ...rows,
      action('+ Новый плейлист', () => {
        actions.createPlaylistWith(track.id);
        close();
      }),
      action('‹ Назад', renderMain),
    );
  }

  /** Same sheet, used for export and import. */
  function openData() {
    body.replaceChildren(
      title('Данные'),
      action('Экспорт в файл', () => {
        actions.exportData();
        close();
      }),
      action('Импорт из файла', () => {
        actions.importData();
        close();
      }),
    );
    backdrop.hidden = false;
  }

  return { open, openData, close };
}

function title(text) {
  const el = document.createElement('p');
  el.className = 'sheet-title';
  el.textContent = text;
  return el;
}

function action(label, onClick, extraClass = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = extraClass;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
