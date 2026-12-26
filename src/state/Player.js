/**
 * Player state: queue, current track, modes and engine control.
 * UI subscribes via onChange (structural), onTime (position) and onTrackUpdate (metadata).
 */
export class Player {
  #engine;
  #resumeAt = null; // saved position of a restored track that is not loaded into the engine yet
  #handlers = new Set();
  #timeHandlers = new Set();        // separate set: time updates are frequent
  #trackUpdateHandlers = new Set();

  queue = [];
  index = -1;
  isPlaying = false;
  position = 0;
  duration = 0;
  shuffle = false;
  repeat = 'off'; // 'off' | 'all' | 'one'
  error = null;

  constructor(engine) {
    this.#engine = engine;
    engine.on('ready', ({ duration }) => this.#handleReady(duration));
    engine.on('play', () => this.#update({ isPlaying: true }));
    engine.on('pause', () => this.#update({ isPlaying: false }));
    engine.on('ended', () => this.#handleEnded());
    engine.on('timeupdate', ({ position, duration }) => {
      this.position = position;
      this.duration = duration;
      this.#timeHandlers.forEach((h) => h()); // no full re-render
    });
    engine.on('error', (message) => this.#update({ isPlaying: false, error: message }));
  }

  onChange(handler) { this.#handlers.add(handler); }
  onTime(handler) { this.#timeHandlers.add(handler); }
  onTrackUpdate(handler) { this.#trackUpdateHandlers.add(handler); }

  get currentTrack() { return this.queue[this.index] ?? null; }

  setQueue(tracks) {
    const currentId = this.currentTrack?.id;
    this.queue = tracks;
    this.index = currentId ? tracks.findIndex((t) => t.id === currentId) : -1;

    // The playing track was removed: stop playback
    if (currentId && this.index === -1) {
      this.#engine.pause();
      this.#resumeAt = null;
      this.position = 0;
      this.duration = 0;
    }
    this.#notify();
  }

  /** Switches to another list and plays from it, without pausing in between. */
  playFrom(tracks, index) {
    this.queue = tracks;
    return this.playAt(index);
  }

  /** Shows the last track paused at its position; loading waits for the user to press play. */
  restore(tracks, index, position) {
    const { durationSec } = tracks[index];
    const start = durationSec && position >= durationSec - 1 ? 0 : position;
    this.queue = tracks;
    this.index = index;
    this.#resumeAt = this.position = start;
    this.duration = durationSec;
    this.#notify();
  }

  async playAt(index, startAt = 0) {
    const track = this.queue[index];
    if (!track) return;

    this.index = index;
    this.#resumeAt = null;
    this.position = startAt;
    this.duration = track.durationSec;
    this.error = null;
    this.#notify();

    try {
      await this.#engine.load(track, startAt);
      this.#engine.play();
    } catch (err) {
      this.#update({ isPlaying: false, error: err.message });
    }
  }

  toggle() {
    if (!this.currentTrack) return this.playAt(0);
    if (this.#resumeAt !== null) return this.playAt(this.index, this.#resumeAt);
    // Track finished: restart instead of "playing" at the end
    if (this.duration > 0 && this.position >= this.duration) return this.playAt(this.index);
    this.isPlaying ? this.#engine.pause() : this.#engine.play();
  }

  toggleShuffle() { this.#update({ shuffle: !this.shuffle }); }

  cycleRepeat() {
    const order = ['off', 'all', 'one'];
    this.#update({ repeat: order[(order.indexOf(this.repeat) + 1) % order.length] });
  }

  next() {
    if (this.queue.length === 0) return;
    if (this.shuffle && this.queue.length > 1) return this.playAt(this.#randomIndexExceptCurrent());
    if (this.index + 1 < this.queue.length) return this.playAt(this.index + 1);
    if (this.repeat === 'all') return this.playAt(0);
  }

  prev() {
    // Restart the track if it has been playing for a while
    if (this.position > 3 || this.index <= 0) return this.seek(0);
    this.playAt(this.index - 1);
  }

  seek(seconds) {
    if (this.#resumeAt === null) return this.#engine.seek(seconds);
    this.#resumeAt = this.position = seconds; // nothing is loaded yet
    this.#timeHandlers.forEach((h) => h());
  }
  setVolume(value) { this.#engine.setVolume(value); } // 0..1

  // --- Internals ---

  /** Stores the real duration once the engine knows it. */
  #handleReady(duration) {
    const track = this.currentTrack;
    const seconds = Math.round(duration);
    if (!track || seconds <= 0 || track.durationSec === seconds) return;

    track.durationSec = seconds;
    this.#trackUpdateHandlers.forEach((h) => h(track));
    this.#notify();
  }

  #handleEnded() {
    this.#update({ isPlaying: false }); // engine stopped by itself
    if (this.repeat === 'one') return this.playAt(this.index);
    this.next();
  }

  #randomIndexExceptCurrent() {
    let i;
    do { i = Math.floor(Math.random() * this.queue.length); } while (i === this.index);
    return i;
  }

  #update(patch) {
    Object.assign(this, patch);
    this.#notify();
  }

  #notify() { this.#handlers.forEach((h) => h()); }
}