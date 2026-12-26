/** Formats seconds as m:ss. */
export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const plural = new Intl.PluralRules('ru');
const TRACK_WORDS = { one: 'трек', few: 'трека', many: 'треков' };

/** "1 трек", "3 трека", "5 треков". */
export function formatTrackCount(count) {
  return `${count} ${TRACK_WORDS[plural.select(count)]}`;
}