import { config } from '../config.js';
import { createPlaylist } from '../models/playlist.js';

/** Persists playlists (names and track ids) in localStorage. */
export class PlaylistStore {
  getAll() {
    try {
      return JSON.parse(localStorage.getItem(config.playlistsKey)) ?? [];
    } catch {
      return [];
    }
  }

  /** Returns the created playlist (all other methods return the updated list of playlists). */
  create(name) {
    const playlist = createPlaylist(name);
    this.#save([...this.getAll(), playlist]);
    return playlist;
  }

  /** Merges a partial update (name, coverUrl) into a playlist. */
  update(id, patch) {
    return this.#modify(id, (playlist) => { Object.assign(playlist, patch); });
  }

  remove(id) {
    return this.#save(this.getAll().filter((p) => p.id !== id));
  }

  addTrack(id, trackId) {
    return this.#modify(id, (playlist) => {
      if (!playlist.trackIds.includes(trackId)) playlist.trackIds.push(trackId);
    });
  }

  removeTrack(id, trackId) {
    return this.#modify(id, (playlist) => {
      playlist.trackIds = playlist.trackIds.filter((t) => t !== trackId);
    });
  }

  replaceAll(playlists) {
    this.#save(playlists);
  }

  reorder(id, trackIds) {
    return this.#modify(id, (playlist) => { playlist.trackIds = trackIds; });
  }

  /** Used when a track is deleted from the library. */
  removeTrackEverywhere(trackId) {
    return this.#save(
      this.getAll().map((p) => ({ ...p, trackIds: p.trackIds.filter((t) => t !== trackId) }))
    );
  }

  #modify(id, change) {
    const playlists = this.getAll();
    const target = playlists.find((p) => p.id === id);
    if (target) change(target);
    return this.#save(playlists);
  }

  #save(playlists) {
    localStorage.setItem(config.playlistsKey, JSON.stringify(playlists));
    return playlists;
  }
}
