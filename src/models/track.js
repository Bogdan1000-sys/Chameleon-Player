/**
 * @typedef {Object} Track
 * @property {string} id
 * @property {'youtube'} source
 * @property {string} sourceUrl      Original link pasted by the user
 * @property {string} title
 * @property {string} artist
 * @property {number} durationSec
 * @property {string} [coverUrl]     Remote URL only, the image is never stored
 * @property {string} [youtubeId]    YouTube video id used for playback
 * @property {'youtube-iframe'|'audio-stream'} [preferredEngine]
 * @property {number} addedAt        Unix timestamp (ms)
 */

/** Creates a Track with generated id and timestamp. Contains no audio data. */
export function createTrack(fields) {
  return { id: generateId(), addedAt: Date.now(), ...fields };
}

/** randomUUID() exists only in secure contexts (https/localhost); fall back on plain http over LAN. */
export function generateId() {
  return crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
