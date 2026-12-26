import { config } from '../config.js';

/** Persists track metadata in localStorage. Audio is never stored. */
export class LibraryStore {
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(config.storageKey)) ?? [];
    } catch {
      return [];
    }
  }

  add(track) {
    const tracks = this.getAll();
    tracks.push(track);
    this.#save(tracks);
    return tracks;
  }

  remove(trackId) {
    const tracks = this.getAll().filter((t) => t.id !== trackId);
    this.#save(tracks);
    return tracks;
  }

  replaceAll(tracks) {
    this.#save(tracks);
  }

  /** Saves a new manual order. */
  reorder(ids) {
    const byId = new Map(this.getAll().map((t) => [t.id, t]));
    this.#save(ids.map((id) => byId.get(id)).filter(Boolean));
  }

  /** Merges a partial update into a stored track. */
  update(trackId, patch) {
    const tracks = this.getAll().map((t) => (t.id === trackId ? { ...t, ...patch } : t));
    this.#save(tracks);
    return tracks;
  }

  #save(tracks) {
    localStorage.setItem(config.storageKey, JSON.stringify(tracks));
  }
}
