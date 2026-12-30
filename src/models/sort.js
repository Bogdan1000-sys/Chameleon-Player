export const SORT_TYPES = {
  manual: 'Свой порядок',
  date: 'По дате добавления',
  title: 'По названию',
  artist: 'По автору',
  album: 'По альбому',
  duration: 'По длительности',
};

export const SORT_DIRECTIONS = {
  asc: 'По возрастанию',
  desc: 'По убыванию',
};

// Values saved by the previous version
const LEGACY = { newest: 'date:desc', oldest: 'date:asc' };

const byText = (a = '', b = '') => a.localeCompare(b, 'ru', { numeric: true });

// All comparators are ascending
const COMPARATORS = {
  date: (a, b) => a.addedAt - b.addedAt,
  title: (a, b) => byText(a.title, b.title),
  artist: (a, b) => byText(a.artist, b.artist) || byText(a.title, b.title),
  duration: (a, b) => (a.durationSec || 0) - (b.durationSec || 0),
};

/** Tracks without an album always go last; inside an album its own order is kept. */
const byAlbum = (a, b, sign) =>
  Boolean(b.albumId) - Boolean(a.albumId)
  || sign * byText(a.albumName, b.albumName)
  || byText(a.albumId ?? '', b.albumId ?? '')
  || a.albumPosition - b.albumPosition;

/** Turns a stored value ("title:desc") into { type, direction }. Unknown values mean manual order. */
export function parseSort(value = 'manual') {
  const [type, direction] = String(LEGACY[value] ?? value).split(':');
  return {
    type: Object.hasOwn(SORT_TYPES, type) ? type : 'manual',
    direction: direction === 'desc' ? 'desc' : 'asc',
  };
}

export const formatSort = ({ type, direction }) => `${type}:${direction}`;

/** Returns tracks in the chosen order; 'manual' keeps the stored one. */
export function sortTracks(tracks, value) {
  const { type, direction } = parseSort(value);
  if (type === 'manual') return tracks;
  const sign = direction === 'desc' ? -1 : 1;
  return [...tracks].sort((a, b) =>
    type === 'album' ? byAlbum(a, b, sign) : sign * COMPARATORS[type](a, b));
}