/**
 * Albums and authors on top of the library.
 * Album: { id, name, authorId, coverUrl, trackIds }. Author: { id, name, imageUrl }.
 * Album data is applied when tracks are read, so removing a track from an album restores it.
 */
export function createCatalog(store, albumStore, authorStore) {
  /** Library tracks with the artist and cover taken from their album or author. */
  function tracks() {
    const authors = new Map(authorStore.getAll().map((a) => [a.id, a]));
    const albumOf = new Map(albumStore.getAll().flatMap((a) => a.trackIds.map((id) => [id, a])));
    return store.getAll().map((track) => {
      const album = albumOf.get(track.id);
      const author = authors.get(album?.authorId || track.authorId);
      return {
        ...track,
        albumId: album?.id ?? null,
        albumName: album?.name ?? '',
        albumPosition: album?.trackIds.indexOf(track.id) ?? 0,
        authorId: author?.id ?? null,
        artist: author?.name ?? track.artist,
        customCover: album?.coverUrl || track.customCover,
      };
    });
  }

  /** A track belongs to one album at most; albumId = null just takes it out. */
  function moveToAlbum(trackIds, albumId) {
    const moved = new Set(trackIds);
    albumStore.replaceAll(albumStore.getAll().map((album) => {
      const kept = album.trackIds.filter((id) => !moved.has(id));
      if (album.id !== albumId) return { ...album, trackIds: kept };
      const added = trackIds.filter((id) => !album.trackIds.includes(id));
      return { ...album, trackIds: [...album.trackIds, ...added] };
    }));
  }

  /** Returns the id of the author with this name, creating one if needed (null for an empty name). */
  function ensureAuthor(name) {
    if (!name) return null;
    const found = authorStore.getAll().find((a) => a.name.toLowerCase() === name.toLowerCase());
    return (found ?? authorStore.create({ name, imageUrl: '' })).id;
  }

  function removeAuthor(authorId) {
    authorStore.remove(authorId);
    albumStore.replaceAll(albumStore.getAll().map((a) => (a.authorId === authorId ? { ...a, authorId: null } : a)));
    store.replaceAll(store.getAll().map((t) => (t.authorId === authorId ? { ...t, authorId: null } : t)));
  }

  return { tracks, moveToAlbum, ensureAuthor, removeAuthor };
}