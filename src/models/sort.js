export const SORT_MODES = {
  manual: 'Свой порядок',
  newest: 'Сначала новые',
  oldest: 'Сначала старые',
  title: 'По названию',
  artist: 'По автору',
  duration: 'По длительности',
};

const byText = (a = '', b = '') => a.localeCompare(b, 'ru', { numeric: true });

const COMPARATORS = {
  newest: (a, b) => b.addedAt - a.addedAt,
  oldest: (a, b) => a.addedAt - b.addedAt,
  title: (a, b) => byText(a.title, b.title),
  artist: (a, b) => byText(a.artist, b.artist) || byText(a.title, b.title),
  duration: (a, b) => (a.durationSec || 0) - (b.durationSec || 0),
};

/** Returns tracks in the chosen order; 'manual' keeps the stored one. */
export function sortTracks(tracks, mode) {
  return COMPARATORS[mode] ? [...tracks].sort(COMPARATORS[mode]) : tracks;
}