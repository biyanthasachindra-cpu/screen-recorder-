// Scene-change detection + automatic frame capture helpers.
// Samples the video at a fixed step and flags frames whose 8x8 luma grid
// differs strongly from the previous sample.

export interface SceneDetectResult {
  cutTimes: number[];
  scores: number[];
}

function loadVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = url;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.addEventListener('loadedmetadata', () => resolve(video), { once: true });
    video.addEventListener('error', () => reject(new Error('Could not load media for scene analysis')), { once: true });
  });
}

function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked);
    video.currentTime = Math.min(Math.max(0, t), Math.max(0, (video.duration || 0) - 0.05));
  });
}

function lumaGrid(ctx: CanvasRenderingContext2D, size = 8): Float32Array {
  const { data } = ctx.getImageData(0, 0, 64, 36);
  const grid = new Float32Array(size * size);
  const cellW = 64 / size;
  const cellH = 36 / size;
  for (let gy = 0; gy < size; gy++) {
    for (let gx = 0; gx < size; gx++) {
      let sum = 0;
      let count = 0;
      const x0 = Math.floor(gx * cellW);
      const x1 = Math.floor((gx + 1) * cellW);
      const y0 = Math.floor(gy * cellH);
      const y1 = Math.floor((gy + 1) * cellH);
      for (let y = y0; y < y1; y += 2) {
        for (let x = x0; x < x1; x += 2) {
          const i = (y * 64 + x) * 4;
          sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          count++;
        }
      }
      grid[gy * size + gx] = count ? sum / count : 0;
    }
  }
  return grid;
}

export async function detectScenes(
  url: string,
  duration: number,
  onProgress?: (pct: number) => void,
  threshold = 21,
  stepSec = 0.5,
): Promise<SceneDetectResult> {
  const video = await loadVideo(url);
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 36;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  const cutTimes: number[] = [];
  const scores: number[] = [];
  let prev: Float32Array | null = null;
  const total = Math.max(1, Math.floor(duration / stepSec));

  for (let i = 0; i <= total; i++) {
    const t = i * stepSec;
    await seek(video, t);
    ctx.drawImage(video, 0, 0, 64, 36);
    const grid = lumaGrid(ctx);
    if (prev) {
      let diff = 0;
      for (let j = 0; j < grid.length; j++) diff += Math.abs(grid[j] - prev[j]);
      diff /= grid.length;
      scores.push(diff);
      if (diff > threshold) cutTimes.push(t);
    }
    prev = grid;
    onProgress?.(Math.round((i / total) * 100));
  }
  video.src = '';
  return { cutTimes, scores };
}

export async function captureFrameAt(url: string, t: number, width = 960): Promise<string | null> {
  const video = await loadVideo(url);
  await seek(video, t);
  const aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.round(width / aspect);
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  video.src = '';
  return canvas.toDataURL('image/png');
}
