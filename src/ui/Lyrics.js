import { findLyrics, getCachedLyrics, lyricsKey } from '../services/lyrics.js';

const NOT_FOUND = 'Не удалось найти текст, попробуйте переименовать трек или изменить исполнителя';
const OFFSET_STEP = 0.5; // seconds
const MANUAL_SCROLL_PAUSE = 4000; // ms without auto-scroll after the user touches the text

// SVG instead of text symbols: phones draw "▶" as an emoji
const PLAY_ICON = '<svg viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';

/** Lyrics block of the full player. Timed lyrics follow the track, a tap on a line seeks. */
export function createLyrics(container, player, { onOffset }) {
  let shownKey = null;
  let lines = []; // [{ time, el }], only for timed lyrics
  let active = -1;
  let box = null;
  let touchedAt = 0;

  let playButton = null; // visible only in full screen

  // Offset of the timed lyrics for this video: positive means the text comes later
  let picking = false; // waiting for a tap on the line that is sounding now
  let offsetLabel = null;
  let pickButton = null;
  const offset = () => player.currentTrack?.lyricsOffset ?? 0;

  function showOffset() {
    const value = offset();
    offsetLabel.textContent = `${value > 0 ? '+' : ''}${value.toFixed(1)} с`;
    pickButton.textContent = picking ? 'Нажмите строку' : 'По строке';
    pickButton.classList.toggle('is-active', picking);
  }

  function setOffset(value) {
    const track = player.currentTrack;
    track.lyricsOffset = Math.round(value * 10) / 10;
    onOffset(track.id, track.lyricsOffset);
    showOffset();
    lines[active]?.el.classList.remove('active');
    active = -1;
    touchedAt = 0;
    highlight();
  }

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
          if (!picking) return player.seek(Math.max(0, time + offset()));
          picking = false;
          setOffset(player.position - time);
        });
      }
      box.append(el);
    }
    picking = false;
    container.replaceChildren(buildBar(Boolean(synced)), box, buildPlayButton());
    highlight();
  }

  function buildOffsetControls() {
    const group = document.createElement('div');
    group.className = 'lyrics-offset';
    const add = (label, hint, onClick) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.setAttribute('aria-label', hint);
      button.addEventListener('click', onClick);
      group.append(button);
      return button;
    };
    add('−', 'Текст раньше', () => setOffset(offset() - OFFSET_STEP));
    offsetLabel = add('', 'Сбросить сдвиг', () => setOffset(0));
    add('+', 'Текст позже', () => setOffset(offset() + OFFSET_STEP));
    pickButton = add('', 'Синхронизировать по строке', () => {
      picking = !picking;
      showOffset();
    });
    showOffset();
    return group;
  }

  function buildBar(isTimed) {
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
    if (isTimed) name.after(buildOffsetControls());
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
    const index = lines.findLastIndex((line) => line.time + offset() <= player.position + 0.2);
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