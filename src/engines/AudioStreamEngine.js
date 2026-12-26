import { PlayerEngine } from './PlayerEngine.js';
import { resolveAudioUrl } from '../services/localServerClient.js';

/**
 * Plays audio through a regular <audio> element fed with a direct stream URL.
 * Unlike the YouTube iframe, it keeps playing with the screen locked and lets
 * the browser show lock-screen controls (Media Session).
 */
export class AudioStreamEngine extends PlayerEngine {
  #audio = new Audio();
  #loadToken = 0; // guards against out-of-order async loads

  constructor() {
    super();
    this.#bindAudioEvents();
  }

  async load(track, startAt = 0) {
    if (!track.youtubeId) throw new Error('У трека нет идентификатора YouTube');
    const token = ++this.#loadToken;
    this.#audio.pause();

    const url = await resolveAudioUrl(track.youtubeId);
    if (token !== this.#loadToken) return; // a newer load has superseded this one
    this.#audio.src = url;
    if (startAt) this.#audio.currentTime = startAt;
  }

  play() {
    this.#audio.play().catch((err) => {
      if (err.name === 'AbortError') return; // interrupted by a new load, not an error
      this.emit('error', err.name === 'NotAllowedError'
        ? 'Браузер заблокировал автозапуск, нажмите «Играть»'
        : 'Ошибка воспроизведения');
    });
  }

  pause() { this.#audio.pause(); }
  seek(seconds) { this.#audio.currentTime = seconds; }
  setVolume(value) { this.#audio.volume = value; }

  destroy() {
    this.#loadToken++;
    this.#audio.pause();
    this.#audio.removeAttribute('src');
    this.#audio.load();
  }

  #bindAudioEvents() {
    const audio = this.#audio;
    audio.preload = 'auto';

    audio.addEventListener('loadedmetadata', () => this.emit('ready', { duration: audio.duration }));
    audio.addEventListener('playing', () => this.emit('play'));
    audio.addEventListener('pause', () => this.emit('pause'));
    audio.addEventListener('ended', () => this.emit('ended'));
    audio.addEventListener('timeupdate', () =>
      this.emit('timeupdate', {
        position: audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      })
    );
    audio.addEventListener('error', () => this.emit('error', 'Не удалось загрузить аудиопоток'));
  }
}