import { openSheet, closeSheet, title, action, divider } from './sheet.js';

/** Bottom sheet with track actions. It only builds the UI; real work is delegated to `actions`. */
export function createTrackMenu(actions) {
  /** source: the list being viewed: { type: 'all' | 'playlist' | 'album' | 'author' | 'search', id } */
  function open(track, source) {
    const main = () => {
      const added = new Date(track.addedAt).toLocaleString('ru', { dateStyle: 'medium', timeStyle: 'short' });
      const items = [
        title(track.title),
        title(`Добавлен: ${added}`),
        action('Переименовать', () => {
          const name = prompt('Название трека', track.title)?.trim();
          closeSheet();
          if (name) actions.renameTrack(track.id, name);
        }),
        divider(),
        action('Добавить в плейлист…', playlistPicker),
        action(track.albumId ? `Альбом: ${track.albumName}` : 'Добавить в альбом…', albumPicker),
        divider(),
      ];

      // For album tracks the author and the cover come from the album
      if (!track.albumId) {
        items.push(
          action('Изменить автора', authorPicker),
          action('Изменить исполнителя', () => {
            const artist = prompt('Исполнитель', track.artist)?.trim();
            closeSheet();
            if (artist) actions.editArtist(track.id, artist);
          }),
          action('Изменить обложку', () => {
            const input = prompt('Ссылка на картинку (пусто: обложка видео)', track.customCover ?? '');
            closeSheet();
            if (input === null) return; // cancelled
            const url = input.trim();
            actions.editCover(track.id, url === '""' ? '' : url);
          }),
        );
      }

      if (source.type === 'playlist') {
        items.push(action('Убрать из этого плейлиста', () => {
          closeSheet();
          actions.removeFromPlaylist(source.id, track.id);
        }));
      }

      if (source.type !== 'search') {
        items.push(action('Выбрать несколько', () => {
          closeSheet();
          actions.select(track.id);
        }));
      }

      items.push(action('Удалить из библиотеки', () => {
        closeSheet();
        actions.deleteTrack(track.id);
      }, 'danger'));
      openSheet(...items);
    };

    /** A list with check marks; tapping a row toggles it. */
    function picker(heading, items, isOn, onToggle, createLabel, onCreate) {
      const rows = items.map((item) => action(
        `${isOn(item) ? '✓ ' : ''}${item.name}`,
        () => onToggle(item, isOn(item)),
        isOn(item) ? 'is-on' : '',
      ));
      openSheet(title(heading), ...rows, action(createLabel, onCreate), action('‹ Назад', main));
    }

    function playlistPicker() {
      picker('Добавить в плейлист', actions.getPlaylists(), (p) => p.trackIds.includes(track.id), (playlist) => {
        actions.togglePlaylist(playlist.id, track.id);
        playlistPicker(); // refresh the check marks
      }, '+ Новый плейлист', () => {
        closeSheet();
        actions.createPlaylistWith(track.id);
      });
    }

    function albumPicker() {
      picker('Альбом', actions.getAlbums(), (a) => a.id === track.albumId, (album, isOn) => {
        closeSheet();
        actions.setAlbum(track.id, isOn ? null : album.id);
      }, '+ Новый альбом', () => actions.createAlbumWith(track.id));
    }

    function authorPicker() {
      picker('Автор', actions.getAuthors(), (a) => a.id === track.authorId, (author, isOn) => {
        closeSheet();
        actions.setAuthor(track.id, isOn ? null : author.id);
      }, '+ Новый автор', () => actions.createAuthorWith(track.id));
    }

    main();
  }

  /** Same sheet, used for export and import. */
  function openData() {
    openSheet(
      title('Данные'),
      action('Экспорт в файл', () => {
        closeSheet();
        actions.exportData();
      }),
      action('Импорт из файла', () => {
        closeSheet();
        actions.importData();
      }),
    );
  }

  return { open, openData };
}