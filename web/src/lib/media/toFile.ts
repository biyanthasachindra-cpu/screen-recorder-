// Turn a clip's blob: URL back into a File.
//
// Clips store only a sourceUrl (a blob URL created at import time); the File
// itself is not kept in project state. Fetching the URL gives the same bytes
// back, which is what the backend needs for upload.

export async function blobUrlToFile(url: string | null | undefined, name: string): Promise<File | null> {
  if (!url) return null;
  if (!url.startsWith('blob:') && !url.startsWith('data:')) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const ext = blob.type.includes('png')
      ? '.png'
      : blob.type.includes('jpeg') || blob.type.includes('jpg')
        ? '.jpg'
        : blob.type.includes('webp')
          ? '.webp'
          : '.mp4';
    return new File([blob], `${name}${ext}`, { type: blob.type || 'video/mp4' });
  } catch {
    return null;
  }
}
