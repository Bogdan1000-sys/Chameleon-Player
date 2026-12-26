import { resolveYouTube } from './YouTubeResolver.js';

/** Turns a pasted link into a Track. Facade: other sources can be added here later. */
export async function resolveUrl(url) {
  return resolveYouTube(url);
}
