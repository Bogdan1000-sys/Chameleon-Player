let apiPromise = null;

/** Loads the YouTube IFrame API script once and resolves with the global YT object. */
export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);

  apiPromise ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);

    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => {
      apiPromise = null; // allow a retry
      reject(new Error('Failed to load the YouTube API'));
    };
    document.head.append(script);
  });
  return apiPromise;
}
