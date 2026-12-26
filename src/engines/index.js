import { config } from '../config.js';
import { MockEngine } from './MockEngine.js';
import { YouTubeIframeEngine } from './YouTubeIframeEngine.js';
import { AudioStreamEngine } from './AudioStreamEngine.js';

/** Engine factory: the only place that knows which engines exist. */
export function createEngine() {
  switch (config.engine) {
    case 'mock': return new MockEngine();
    case 'youtube-iframe': return new YouTubeIframeEngine(document.getElementById('yt-mount'));
    case 'audio-stream': return new AudioStreamEngine();
    default: throw new Error(`Unknown engine: ${config.engine}`);
  }
}
