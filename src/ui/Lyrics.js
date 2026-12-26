import { findLyrics, getCachedLyrics, lyricsKey } from '../services/lyrics.js';

const NOT_FOUND = 'Не удалось найти текст, попробуйте переименовать трек или изменить исполнителя';
const MANUAL_SCROLL_PAUSE = 4000; // ms without auto-scroll after the user touches the text

// SVG instead of text symbols: phones draw "▶" as an emoji
const PLAY_ICON = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';

/** Lyrics block of the full player. Timed lyrics follow the track, a tap on a line seeks. */
export function createLyrics(container, player) {
  let shownKey = null;
  let lines = []; // [{ time, el }], only for timed lyrics
  let active = -1;
  let box = null;
  let touchedAt = 0;

  let playButton = null; // visible only in full screen

  const isFull = () => container.classList.contains('full');

  function applyFull(value) {
    container.classList.toggle('full', value);
    active = -1; // the box size changed: scroll to the current line again
    touchedAt = 0;
    highlight();
  }
  // A history entry makes the Android "back" button leave full screen
  window.addEventListener('popstate', (event) => applyFull(Boolean(event.state?.lyrics)));

  function syncPlayButton() {
    if (playButton) playButton.innerHTML = player.isPlaying ? PAUSE_ICON : PLAY_ICON;
  }

  player.onChange(() => {
    syncPlayButton();
    const track = player.currentTrack;
    const key = track ? lyricsKey(track) : null;
    if (key === shownKey) return;
    shownKey = key;
    lines = [];
    active = -1;
    const cached = track && getCachedLyrics(track);
    // Nothing to show full screen for the new track: go back to the player
    if (!cached && isFull()) history.back();
    if (!track) return container.replaceChildren();
    if (cached) show(cached);
    else showButton(track);
  });
  player.onTime(highlight);

  function showButton(track) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'lyrics-load';
    button.textContent = 'Загрузить текст';
    button.addEventListener('click', async () => {
      const key = lyricsKey(track);
      button.disabled = true;
      button.textContent = 'Ищем…';
      try {
        const lyrics = await findLyrics(track);
        if (key !== shownKey) return; // the track has changed meanwhile
        if (lyrics) show(lyrics);
        else showMessage(NOT_FOUND);
      } catch {
        if (key !== shownKey) return;
        button.disabled = false;
        button.textContent = 'Нет связи, попробовать ещё раз';
      }
    });
    container.replaceChildren(button);
  }

  function showMessage(text) {
    const message = document.createElement('p');
    message.className = 'lyrics-message';
    message.textContent = text;
    container.replaceChildren(message);
  }

  function show({ synced, plain, instrumental }) {
    if (instrumental) return showMessage('Это инструментальный трек, текста нет');

    box = document.createElement('div');
    box.className = synced ? 'lyrics-box synced' : 'lyrics-box';
    for (const type of ['pointerdown', 'wheel']) {
      box.addEventListener(type, () => { touchedAt = Date.now(); }, { passive: true });
    }

    // textContent: the text comes from an external source
    for (const raw of (synced || plain).split('\n')) {
      const match = synced && raw.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
      if (synced && !match) continue;
      const el = document.createElement('p');
      el.textContent = (match ? match[3] : raw) || '♪';
      if (match) {
        const time = Number(match[1]) * 60 + Number(match[2]);
        lines.push({ time, el });
        el.addEventListener('click', () => {
          touchedAt = 0;
          player.seek(time);
        });
      }
      box.append(el);
    }
    container.replaceChildren(buildBar(), box, buildPlayButton());
    highlight();
  }

  function buildBar() {
    const bar = document.createElement('div');
    bar.className = 'lyrics-bar';
    const name = document.createElement('span');
    name.textContent = `${player.currentTrack.title} · ${player.currentTrack.artist}`;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.setAttribute('aria-label', 'Текст на весь экран');
    toggle.addEventListener('click', () => {
      if (isFull()) return history.back();
      history.pushState({ player: true, lyrics: true }, '');
      applyFull(true);
    });
    bar.append(name, toggle);
    return bar;
  }

  function buildPlayButton() {
    playButton = document.createElement('button');
    playButton.type = 'button';
    playButton.className = 'lyrics-play';
    playButton.setAttribute('aria-label', 'Играть или пауза');
    playButton.addEventListener('click', () => player.toggle());
    syncPlayButton();
    return playButton;
  }

  function highlight() {
    const index = lines.findLastIndex((line) => line.time <= player.position + 0.2);
    if (index === active) return;
    lines[active]?.el.classList.remove('active');
    active = index;
    const line = lines[index]?.el;
    line?.classList.add('active');
    // Scroll only the lyrics box, not the whole player
    if (line && Date.now() - touchedAt > MANUAL_SCROLL_PAUSE) {
      box.scrollTo({ top: line.offsetTop - box.clientHeight / 3, behavior: 'smooth' });
    }
  }
}