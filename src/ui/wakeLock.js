/** Keeps the screen on while music plays, so the browser does not suspend playback. */
export function setupWakeLock(player) {
  if (!('wakeLock' in navigator)) return;

  let lock = null;
  let isRequesting = false;

  async function acquire() {
    if (lock || isRequesting) return;
    isRequesting = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } catch {
      /* denied (e.g. battery saver), ignore */
    } finally {
      isRequesting = false;
    }
  }

  player.onChange(() => {
    if (player.isPlaying) acquire();
    else lock?.release();
  });

  // The browser drops the lock when the tab is hidden: take it again on return
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && player.isPlaying) acquire();
  });
}
