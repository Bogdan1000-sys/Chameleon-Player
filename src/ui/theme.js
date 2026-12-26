const SAMPLE_SIZE = 32;
const HUE_BINS = 24;

/** Tints the UI with the dominant hue of the current cover (sets --h / --s on :root). */
export function initCoverTheme(cover) {
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SAMPLE_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  cover.addEventListener('load', () => {
    try {
      const { h, s } = dominantColor(ctx, cover);
      const root = document.documentElement;
      root.style.setProperty('--h', h);
      root.style.setProperty('--s', `${s}%`);
      if (themeMeta) themeMeta.content = `hsl(${h}, ${s * 0.5}%, 11%)`;
    } catch {
      // Canvas is tainted (the image host sends no CORS headers): keep the current theme
    }
  });
}

function dominantColor(ctx, img) {
  ctx.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  ctx.drawImage(img, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const { data } = ctx.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const bins = Array.from({ length: HUE_BINS }, () => ({ weight: 0, x: 0, y: 0, sat: 0 }));

  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (d < 0.08) continue; // Skip near-gray pixels (this also skips black bars)

    let h;
    if (max === r) h = (g - b) / d + 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60) % 360;

    const s = d / (1 - Math.abs(max + min - 1));
    const bin = bins[Math.floor(h / (360 / HUE_BINS))];
    // Chroma as weight: vivid pixels matter more
    bin.weight += d;
    bin.x += Math.cos((h * Math.PI) / 180) * d;
    bin.y += Math.sin((h * Math.PI) / 180) * d;
    bin.sat += s * d;
  }

  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
  if (!best.weight) return { h: 0, s: 0 }; // Grayscale cover

  return {
    h: Math.round(((Math.atan2(best.y, best.x) * 180) / Math.PI + 360) % 360),
    s: Math.round(Math.min(best.sat / best.weight, 0.6) * 100),
  };
}
