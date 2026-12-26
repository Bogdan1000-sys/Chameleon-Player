/** Asks the local backend (same origin, see server.py) for a direct audio stream URL. */
export async function resolveAudioUrl(videoId) {
  const response = await fetch(`/api/audio-url/${videoId}`);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? `Ошибка локального сервера (HTTP ${response.status})`);
  return data.url;
}
