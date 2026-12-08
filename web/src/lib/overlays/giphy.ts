// Sticker / GIF search via Giphy — the user supplies their own API key
// (stored in localStorage, same pattern as the Gemini key). No key, no calls:
// the Shapes tab works fully offline without one.
// Docs: Giphy public API (stickers endpoint). Clean-room client; no Giphy code or assets.

export function readGiphyKey(): string {
  try {
    return localStorage.getItem('framecast.giphyKey') ?? '';
  } catch {
    return '';
  }
}

export function writeGiphyKey(key: string): void {
  try {
    if (key.trim()) localStorage.setItem('framecast.giphyKey', key.trim());
    else localStorage.removeItem('framecast.giphyKey');
  } catch {
    /* private mode — ignore */
  }
}

export interface GiphySticker {
  id: string;
  title: string;
  previewUrl: string; // small fixed height — for the picker grid
  url: string; // fixed height (~200px) GIF used as the overlay source
  width: number;
  height: number;
}

interface GiphyImageRendition {
  url?: string;
  width?: string;
  height?: string;
}

interface GiphyApiObject {
  id?: string;
  title?: string;
  images?: {
    fixed_height_small?: GiphyImageRendition;
    fixed_height?: GiphyImageRendition;
    downsized_small?: GiphyImageRendition;
  };
}

export class GiphyError extends Error {
  constructor(
    message: string,
    readonly kind: 'NO_KEY' | 'INVALID_KEY' | 'RATE_LIMIT' | 'NETWORK' | 'BAD_RESPONSE',
  ) {
    super(message);
    this.name = 'GiphyError';
  }
}

export async function searchGiphyStickers(query: string, limit = 30): Promise<GiphySticker[]> {
  const key = readGiphyKey();
  if (!key) throw new GiphyError('Add your Giphy API key first (free at developers.giphy.com)', 'NO_KEY');
  const q = query.trim();
  if (!q) return [];
  let resp: Response;
  try {
    resp = await fetch(
      `https://api.giphy.com/v1/stickers/search?api_key=${encodeURIComponent(key)}&q=${encodeURIComponent(q)}&limit=${limit}&rating=g`,
    );
  } catch {
    throw new GiphyError('Network error reaching Giphy — check your connection', 'NETWORK');
  }
  if (resp.status === 401 || resp.status === 403) {
    throw new GiphyError('Giphy rejected the API key — check it above and try again', 'INVALID_KEY');
  }
  if (resp.status === 429) {
    throw new GiphyError('Giphy rate limit reached — wait a minute and try again', 'RATE_LIMIT');
  }
  if (!resp.ok) throw new GiphyError(`Giphy returned HTTP ${resp.status}`, 'BAD_RESPONSE');
  const json = (await resp.json()) as { data?: GiphyApiObject[] };
  const out: GiphySticker[] = [];
  for (const obj of json.data ?? []) {
    const small = obj.images?.fixed_height_small ?? obj.images?.downsized_small ?? obj.images?.fixed_height;
    const full = obj.images?.fixed_height ?? small;
    if (!full?.url || !small?.url || !obj.id) continue;
    out.push({
      id: obj.id,
      title: obj.title || 'sticker',
      previewUrl: small.url,
      url: full.url,
      width: Number(full.width) || 220,
      height: Number(full.height) || 200,
    });
  }
  return out;
}
