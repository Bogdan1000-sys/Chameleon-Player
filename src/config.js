// Central app configuration.
export const config = {
  // 'youtube-iframe': works anywhere, but stops when the screen is locked
  // 'audio-stream':   background playback, needs server.py with yt-dlp (see README)
  // 'mock':           fake timer for UI debugging
  engine: 'youtube-iframe',
  storageKey: 'player.library.v1',
  albumsKey: 'player.albums.v1',
  authorsKey: 'player.authors.v1',
  playlistsKey: 'player.playlists.v1',
  sortKey: 'player.sort.v1',
  resumeKey: 'player.resume.v1',
  lyricsKey: 'player.lyrics.v1',
};