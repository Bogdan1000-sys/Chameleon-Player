import { generateId } from './track.js';

/**
 * @typedef {Object} Playlist
 * @property {string} id
 * @property {string} name
 * @property {string} [coverUrl]  Link to a custom cover, empty or missing = no cover
 * @property {string[]} trackIds   Ids of library tracks, in playlist order
 */

/** Creates an empty playlist. Tracks themselves live in the library, not here. */
export function createPlaylist(name) {
  return { id: generateId(), name, trackIds: [] };
}
