import { resolveUrl } from '../resolvers/index.js';
import { extractVideoId } from '../resolvers/YouTubeResolver.js';
import { extractPlaylistId, fetchPlaylistVideoIds, resolveVideos } from '../services/youtubePlaylist.js';
import { openSheet, closeSheet, title, action } from './sheet.js';

/** Splits the text by commas, spaces and line breaks; "youtu.be/..." gets the scheme. */
function parseLinks(text) {
  const links = text.split(/[\s,;]+/).filter(Boolean)
    .map((link) => (/^(www\.|m\.|music\.)?youtu/i.test(link) ? `https://${link}` : link));
  return [...new Set(links)];
}

/**
 * Bottom sheet for adding any number of videos and playlists.
 * getTargets() returns [{ view, name }]; addToView(view, ids) links tracks to a list.
 */
export function createAddPanel({ openButton, store, playlistStore, getTargets, addToView, sync }) {
  let isBusy = false;
  let draft = ''; // survives closing the sheet, keeps the links that failed

  async function addLinks(links, target, wholePlaylists, onProgress) {
    const groups = []; // [{ view, videoIds }]
    const singles = { view: target, videoIds: [] };
    const failed = [];

    for (const link of links) {
      const listId = extractPlaylistId(link);
      const videoId = extractVideoId(link);
      if (listId && (!videoId || wholePlaylists)) {
        try {
          const videoIds = await fetchPlaylistVideoIds(listId);
          // Without a chosen list every YouTube playlist becomes a new one
          let view = target;
          if (!view) {
            const name = prompt('Название плейлиста', 'Плейлист с YouTube')?.trim();
            if (!name) { failed.push(link); continue; }
            view = playlistStore.create(name).id;
          }
          groups.push({ view, videoIds });
        } catch {
          failed.push(link);
        }
      } else if (videoId) {
        singles.videoIds.push(videoId);
      } else {
        failed.push(link);
      }
    }
    groups.unshift(singles);

    // Videos that are already in the library are not downloaded or duplicated
    const known = new Map(store.getAll().map((t) => [t.youtubeId, t]));
    const all = [...new Set(groups.flatMap((g) => g.videoIds))];
    const fresh = all.filter((id) => !known.has(id));
    const added = (await resolveVideos(fresh, onProgress)).filter(Boolean);
    added.forEach((track) => known.set(track.youtubeId, track));
    store.replaceAll([...store.getAll(), ...added]);

    for (const { view, videoIds } of groups) {
      addToView(view, videoIds.map((id) => known.get(id)?.id).filter(Boolean));
    }
    sync();

    failed.push(...fresh.filter((id) => !known.has(id)).map((id) => `https://youtu.be/${id}`));
    return { added: added.length, existing: all.length - fresh.length, failed };
  }

  /** defaultView: the list opened right now, or null. */
  function open(defaultView) {
    const text = document.createElement('textarea');
    text.className = 'search add-links';
    text.placeholder = 'Ссылки на YouTube через запятую или с новой строки';
    text.setAttribute('aria-label', 'Ссылки на YouTube');
    text.value = draft;

    const info = document.createElement('p');
    info.className = 'sheet-title';

    const whole = document.createElement('input');
    whole.type = 'checkbox';
    const wholeLabel = document.createElement('label');
    wholeLabel.className = 'add-check';
    wholeLabel.append(whole, ' Загружать плейлисты целиком');

    const target = document.createElement('select');
    target.className = 'search';
    target.setAttribute('aria-label', 'Куда добавить');
    target.append(new Option('Только в библиотеку', ''), ...getTargets().map((t) => new Option(t.name, t.view)));
    target.value = defaultView && defaultView !== 'all' ? defaultView : '';

    const update = () => {
      draft = text.value;
      const links = parseLinks(draft);
      info.textContent = `Ссылок: ${links.length}`;
      // Only "watch?v=...&list=..." links are ambiguous
      wholeLabel.hidden = !links.some((l) => extractVideoId(l) && extractPlaylistId(l));
    };
    text.addEventListener('input', update);

    const paste = action('Вставить из буфера', async () => {
      try {
        const clip = await navigator.clipboard.readText();
        text.value = [text.value.trim(), clip.trim()].filter(Boolean).join('\n');
        update();
      } catch {
        info.textContent = 'Нет доступа к буферу, вставьте вручную';
      }
    });

    const submit = action('Добавить', async () => {
      const links = parseLinks(text.value);
      if (!links.length || isBusy) return;
      isBusy = true;
      submit.disabled = true;
      submit.textContent = 'Загрузка…';
      openButton.textContent = 'Загрузка…';
      try {
        const result = await addLinks(links, target.value || null, whole.checked, (done, total) => {
          submit.textContent = openButton.textContent = `Загрузка ${done}/${total}`;
        });
        draft = result.failed.join('\n');
        if (text.isConnected) closeSheet();
        const lines = [`Добавлено новых: ${result.added}`];
        if (result.existing) lines.push(`Уже были в библиотеке: ${result.existing}`);
        if (result.failed.length) lines.push(`Не удалось: ${result.failed.length} (ссылки остались в поле)`);
        // alert(lines.join('\n'));
      } catch (err) {
        alert(err.message);
      } finally {
        isBusy = false;
        submit.disabled = false;
        submit.textContent = 'Добавить';
        openButton.textContent = '+ Добавить треки';
      }
    }, 'primary');
    submit.disabled = isBusy;

    // Ctrl+Enter (Cmd+Enter on Mac) submits without reaching for the mouse
    text.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
      event.preventDefault();
      submit.click();
    });

    const form = document.createElement('div');
    form.className = 'sheet-form';
    form.append(text, info, paste, wholeLabel, target, submit);
    openSheet(title('Добавить треки'), form);
    update();
    text.focus(); // ready to paste right away
  }

  return { open };
}