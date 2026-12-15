/** Recadre le selfie en carré de 200 px et le compresse en JPEG (moins de 50 Ko). */
export async function compressSelfie(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const size = 200;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const side = Math.min(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  for (const q of [0.8, 0.65, 0.5, 0.35]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length < 68_000) return url;
  }
  return canvas.toDataURL('image/jpeg', 0.2);
}
