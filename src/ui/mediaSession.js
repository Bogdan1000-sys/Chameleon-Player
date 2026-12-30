/** Syncs Player state with OS media controls (lock screen, notification, media keys). */
export function setupMediaSession(player) {
  if (!('mediaSession' in navigator)) return;
  const session = navigator.mediaSession;

  const actions = {
    play: () => !player.isPlaying && player.toggle(),
    pause: () => player.isPlaying && player.toggle(),
    previoustrack: () => player.prev(),
    nexttrack: () => player.next(),
    seekto: (details) => player.seek(details.seekTime),
  };
  for (const [name, handler] of Object.entries(actions)) {
    try { session.setActionHandler(name, handler); } catch { /* action not supported */ }
  }

  // Track info and play/pause state
  let lastKey = null;
  player.onChange(() => {
    session.playbackState = player.isPlaying ? 'playing' : 'paused';

    const track = player.currentTrack;
    const key = track ? `${track.id}|${track.title}|${track.artist}|${track.customCover}` : null;
    if (key === lastKey) return;
    lastKey = key;

    session.metadata = track
      ? new MediaMetadata({
          title: track.title,
          artist: track.artist,
          artwork: [{ src: track.customCover || track.coverUrl }].filter((a) => a.src),
        })
      : null;
  });

  // Position for the lock-screen progress bar, throttled to once per second
  let lastSecond = -1;
  player.onTime(() => {
    const second = Math.floor(player.position);
    if (second === lastSecond || !(player.duration > 0)) return;
    lastSecond = second;
    try {
      session.setPositionState({
        duration: player.duration,
        position: Math.min(player.position, player.duration),
        playbackRate: 1,
      });
    } catch { /* invalid state, ignore */ }
  });
}
