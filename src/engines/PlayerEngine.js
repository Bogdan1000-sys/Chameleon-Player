/**
 * Base class (contract) for all playback engines.
 *
 * Events:
 *   'ready'      { duration }            track is loaded, duration (sec) is known
 *   'play' | 'pause' | 'ended'
 *   'timeupdate' { position, duration }
 *   'error'      string                  human-readable message
 */
export class PlayerEngine {
  #listeners = new Map();

  on(event, handler) {
    if (!this.#listeners.has(event)) this.#listeners.set(event, new Set());
    this.#listeners.get(event).add(handler);
    return () => this.#listeners.get(event).delete(handler); // unsubscribe
  }

  emit(event, payload) {
    this.#listeners.get(event)?.forEach((handler) => handler(payload));
  }

  // --- Methods every engine must implement ---
  async load(track) { throw new Error('load() not implemented'); }
  play() { throw new Error('play() not implemented'); }
  pause() { throw new Error('pause() not implemented'); }
  seek(seconds) { throw new Error('seek() not implemented'); }
  setVolume(value) { throw new Error('setVolume() not implemented'); } // 0..1
  destroy() {}
}
