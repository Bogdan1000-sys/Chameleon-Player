import { PlayerEngine } from './PlayerEngine.js';
import { loadYouTubeApi } from './youtubeApi.js';

const POLL_MS = 250;

// YT.PlayerState values (stable API constants)
const STATE = { ENDED: 0, PLAYING: 1, PAUSED: 2 };

const ERROR_MESSAGES = {
  2: 'Некорректный идентификатор видео',
  5: 'Ошибка плеера, попробуйте ещё раз',
  100: 'Видео не найдено или приватное',
  101: 'Автор запретил встраивание видео',
  150: 'Автор запретил встраивание видео',
};

/**
 * Plays audio through the (visually hidden) YouTube IFrame player.
 * Note: load() starts playback immediately, because mobile browsers
 * may block a separate play() call made after an async step.
 */
export class YouTubeIframeEngine extends PlayerEngine {
  #mountEl;
  #player = null;        // set only when the player is ready
  #playerPromise = null; // memoized creation
  #pollTimer = null;
  #readyEmitted = false; // 'ready' is emitted once per loaded track
  #volume = 1;           // 0..1, applied as soon as the player exists

  constructor(mountEl) {
    super();
    this.#mountEl = mountEl;
  }

  async load(track, startAt = 0) {
    if (!track.youtubeId) throw new Error('У трека нет идентификатора YouTube');
    const player = await this.#ensurePlayer();
    player.setVolume(Math.round(this.#volume * 100));
    this.#readyEmitted = false;
    player.loadVideoById({ videoId: track.youtubeId, startSeconds: startAt });
  }

  play() { this.#player?.playVideo(); }
  pause() { this.#player?.pauseVideo(); }
  seek(seconds) { this.#player?.seekTo(seconds, true); }
  setVolume(value) {
    this.#volume = value;
    this.#player?.setVolume(Math.round(value * 100));
  }

  destroy() {
    this.#stopPolling();
    this.#player?.destroy();
    this.#player = null;
    this.#playerPromise = null;
  }

  #ensurePlayer() {
    this.#playerPromise ??= loadYouTubeApi().then(
      (YT) =>
        new Promise((resolve) => {
          const player = new YT.Player(this.#mountEl, {
            width: '200',
            height: '200',
            playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0 },
            events: {
              onReady: () => { this.#player = player; resolve(player); },
              onStateChange: (e) => this.#handleState(e.data),
              onError: (e) => this.emit('error', ERROR_MESSAGES[e.data] ?? 'Ошибка воспроизведения'),
            },
          });
        })
    );
    return this.#playerPromise;
  }

  #handleState(state) {
    if (state === STATE.PLAYING) {
      if (!this.#readyEmitted) {
        this.#readyEmitted = true;
        this.emit('ready', { duration: this.#player.getDuration() });
      }
      this.emit('play');
      this.#startPolling();
    } else if (state === STATE.PAUSED) {
      this.#stopPolling();
      this.emit('pause');
    } else if (state === STATE.ENDED) {
      this.#stopPolling();
      this.emit('ended');
    }
  }

  #startPolling() {
    this.#stopPolling();
    this.#pollTimer = setInterval(() => {
      this.emit('timeupdate', {
        position: this.#player.getCurrentTime(),
        duration: this.#player.getDuration(),
      });
    }, POLL_MS);
  }

  #stopPolling() {
    clearInterval(this.#pollTimer);
    this.#pollTimer = null;
  }
}