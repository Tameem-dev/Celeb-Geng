// Shrinks photos in the browser before upload: phone photos are often 3–8 MB, but 1600 px wide at good JPEG
// quality looks the same on the site and is ~200–500 KB. Uploads are faster and the database stays small.
// PDFs, GIFs (may be animated) and files the browser can't read are sent unchanged.
const MAX_SIDE = 1600;
const SMALL_ENOUGH = 400 * 1024;

export async function shrinkImage(file) {
  if (!(file instanceof Blob) || !/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type)) return file;
  let bmp;
  try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch { return file; } // e.g. HEIC on a browser that can't decode it: the server will say if it's unsupported
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= SMALL_ENOUGH && file.type !== 'image/heic' && file.type !== 'image/heif') return file;
    const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    // PNGs may be see-through (e.g. a logo): keep transparency with WEBP; photos become JPEG.
    const keepAlpha = file.type === 'image/png';
    if (!keepAlpha) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    ctx.drawImage(bmp, 0, 0, w, h);
    const type = keepAlpha ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise((res) => canvas.toBlob(res, type, 0.85));
    // Some browsers can't make WEBP and return PNG instead; only use the result if it's actually smaller.
    if (!blob || blob.size >= file.size || (keepAlpha && blob.type !== 'image/webp')) return file;
    const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], (file.name || 'image').replace(/\.[^.]+$/, '') + '.' + ext, { type: blob.type });
  } finally {
    bmp.close?.();
  }
}
