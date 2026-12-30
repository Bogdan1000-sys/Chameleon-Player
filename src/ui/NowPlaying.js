import { formatTime } from './format.js';
import { initCoverTheme } from './theme.js';

const REPEAT_LABELS = { off: 'Повтор выключен', all: 'Повтор очереди', one: 'Повтор трека' };
const DEFAULT_VOLUME = 1;

/** Mini player <-> full player: cover, title, faders and control buttons. */
export function createNowPlaying(player) {
  const $ = (id) => document.getElementById(id);
  const now = $('now');
  const el = {
    cover: $('cover'), title: $('title'), artist: $('artist'), error: $('error'),
    seek: $('seek'), volume: $('volume'), current: $('current'), duration: $('duration'),
    toggle: $('toggle'), shuffle: $('shuffle'), repeat: $('repeat'),
  };

  let isSeeking = false;     // while the user drags the seek fader, timeupdate must not move it
  let shownTrackId = null;   // avoids reloading the cover on every state change

  initCoverTheme(el.cover);
  setupExpandCollapse();
  setupControls();
  setupVolume();

  // --- Mini <-> full. A history entry makes the Android "back" button collapse the player ---
  function setupExpandCollapse() {
    $('expand').addEventListener('click', () => {
      now.classList.add('expanded');
      history.pushState({ player: true }, '');
    });
    $('collapse').addEventListener('click', () => history.back());
    window.addEventListener('popstate', (e) => {
      now.classList.toggle('expanded', Boolean(e.state?.player));
    });
  }

  function setupControls() {
    el.toggle.addEventListener('click', () => player.toggle());
    $('prev').addEventListener('click', () => player.prev());
    $('next').addEventListener('click', () => player.next());
    el.shuffle.addEventListener('click', () => player.toggleShuffle());
    el.repeat.addEventListener('click', () => player.cycleRepeat());

    el.seek.addEventListener('input', () => {
      isSeeking = true;
      el.current.textContent = formatTime(Number(el.seek.value));
      paint(el.seek);
    });
    el.seek.addEventListener('change', () => {
      player.seek(Number(el.seek.value));
      isSeeking = false;
    });
  }

  function setupVolume() {
    // iOS ignores programmatic volume, so the fader is useless there
    const probe = new Audio();
    probe.volume = 0.5;
    if (probe.volume !== 0.5) el.volume.hidden = true;

    el.volume.value = DEFAULT_VOLUME * 100;
    paint(el.volume);
    player.setVolume(DEFAULT_VOLUME);
    el.volume.addEventListener('input', () => {
      player.setVolume(Number(el.volume.value) / 100);
      paint(el.volume);
    });
  }

  /** Loads the cover. CORS mode lets theme.js read pixels; without CORS the image still shows. */
  function setCover(url) {
    el.cover.crossOrigin = 'anonymous';
    el.cover.onerror = () => {
      el.cover.onerror = null;
      el.cover.removeAttribute('crossorigin');
      el.cover.src = url;
    };
    el.cover.src = url;
  }

  return {
    /** Track info and button states. Called on structural changes. */
    renderState() {
      const track = player.currentTrack;
      now.hidden = !track;
      if (!track) {
        shownTrackId = null;
        now.classList.remove('expanded');
        return;
      }

      const key = `${track.id}|${track.title}|${track.artist}|${track.customCover}`;
      if (key !== shownTrackId) {
        shownTrackId = key;
        el.title.textContent = track.title;
        el.artist.textContent = track.artist;
        
        // YouTube thumbnails are zoomed to hide black bars, a custom picture is not
        el.cover.classList.toggle('custom', Boolean(track.customCover));
        const cover = track.customCover || track.coverUrl;
        if (cover) setCover(cover);
      }

      el.error.textContent = player.error ?? '';
      el.toggle.classList.toggle('is-playing', player.isPlaying);
      el.toggle.setAttribute('aria-label', player.isPlaying ? 'Пауза' : 'Играть');
      el.shuffle.classList.toggle('is-active', player.shuffle);
      el.shuffle.setAttribute('aria-pressed', player.shuffle);
      el.repeat.classList.toggle('is-active', player.repeat !== 'off');
      el.repeat.classList.toggle('is-one', player.repeat === 'one');
      el.repeat.setAttribute('aria-label', REPEAT_LABELS[player.repeat]);
    },

    /** Seek fader and time labels. Called on every timeupdate. */
    renderTime() {
      if (isSeeking) return;
      el.seek.max = player.duration || 0;
      el.seek.value = player.position;
      paint(el.seek);
      el.current.textContent = formatTime(player.position);
      el.duration.textContent = formatTime(player.duration);
    },
  };
}

/** Updates the filled part of a fader (--p is 0..1). */
function paint(input) {
  const min = Number(input.min);
  const range = Number(input.max) - min;
  input.style.setProperty('--p', range ? (input.value - min) / range : 0);
}
