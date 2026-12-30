import { PlayerEngine } from './PlayerEngine.js';

const TICK_MS = 250;

/** Fake engine: simulates playback with a timer. Used to build and debug the UI. */
export class MockEngine extends PlayerEngine {
  #timer = null;
  #position = 0;
  #duration = 0;

  async load(track, startAt = 0) {
    this.#stopTimer();
    this.#position = startAt;
    this.#duration = track.durationSec || 180; // unknown duration -> 3 min
    this.emit('ready', { duration: this.#duration });
    this.#emitTime();
  }

  play() {
    if (this.#timer) return;
    this.#timer = setInterval(() => this.#tick(), TICK_MS);
    this.emit('play');
  }

  pause() {
    this.#stopTimer();
    this.emit('pause');
  }

  seek(seconds) {
    this.#position = Math.min(Math.max(0, seconds), this.#duration);
    this.#emitTime();
  }

  setVolume() {} // no sound in the mock

  destroy() { this.#stopTimer(); }

  #tick() {
    this.#position += TICK_MS / 1000;
    if (this.#position >= this.#duration) {
      this.#position = this.#duration;
      this.#stopTimer();
      this.#emitTime();
      this.emit('ended');
      return;
    }
    this.#emitTime();
  }

  #emitTime() {
    this.emit('timeupdate', { position: this.#position, duration: this.#duration });
  }

  #stopTimer() {
    clearInterval(this.#timer);
    this.#timer = null;
  }
}
