import { requireValue } from '../_shared/validation.ts';

const png = [137, 80, 78, 71, 13, 10, 26, 10];
const maxPixels = 50_000_000;
const dimensions = (width: number, height: number) => width > 0 && height > 0 && width <= 12000 && height <= 12000 && width * height <= maxPixels;
const crcTable = new Uint32Array(256).map((_, byte) => {
  let crc = byte;
  for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  return crc >>> 0;
});
function isPng(bytes: Uint8Array) {
  if (!png.every((byte, i) => bytes[i] === byte) || bytes.length < 45) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let hasData = false;
  for (let i = 8; i + 12 <= bytes.length;) {
    const size = view.getUint32(i);
    const end = i + 8 + size;
    if (end + 4 > bytes.length) return false;
    const type = view.getUint32(i + 4);
    if (i === 8 && (type !== 0x49484452 || size !== 13 || !dimensions(view.getUint32(i + 8), view.getUint32(i + 12)))) return false;
    let crc = 0xffffffff;
    for (let at = i + 4; at < end; at++) crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[at]) & 255];
    if (((crc ^ 0xffffffff) >>> 0) !== view.getUint32(end)) return false;
    if (type === 0x49444154 && size) hasData = true; // IDAT
    if (type === 0x49454e44) return hasData && size === 0 && end + 4 === bytes.length; // IEND
    i = end + 4;
  }
  return false;
}
function isJpeg(bytes: Uint8Array) {
  const length = bytes.length;
  if (length < 20 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[length - 2] !== 255 || bytes[length - 1] !== 217) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, length);
  let hasFrame = false;
  for (let i = 2; i + 4 < length;) {
    if (bytes[i++] !== 255) return false;
    while (bytes[i] === 255) i++;
    const marker = bytes[i++];
    if (i + 2 > length) return false;
    const size = view.getUint16(i);
    if (size < 2 || i + size > length - 2) return false;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      hasFrame = size >= 11 && dimensions(view.getUint16(i + 5), view.getUint16(i + 3));
    }
    if (marker === 0xda) return hasFrame && i + size < length - 2; // start of scan
    i += size;
  }
  return false;
}
function isPdf(bytes: Uint8Array) {
  const decoder = new TextDecoder();
  return /^%PDF-(1\.[0-7]|2\.0)[\r\n]/.test(decoder.decode(bytes.subarray(0, 12))) &&
    /startxref\s+\d+\s+%%EOF\s*$/.test(decoder.decode(bytes.subarray(-2048)));
}
export async function readFile(file: unknown, kind: string) {
  requireValue(file instanceof File && file.size > 0, 'Selecciona un archivo.');
  requireValue(file.size <= (kind === 'logo' ? 5 : 10) * 1024 * 1024, 'El archivo supera el tamaño máximo permitido.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (isPng(bytes)) return { bytes, ext: 'png', type: 'image/png' };
  if (isJpeg(bytes)) return { bytes, ext: 'jpg', type: 'image/jpeg' };
  if (kind === 'receipt' && isPdf(bytes)) return { bytes, ext: 'pdf', type: 'application/pdf' };
  throw new Error(kind === 'receipt' ? 'Usa un comprobante PDF, PNG o JPG válido.' : 'Usa una imagen PNG o JPG válida. SVG no está habilitado.');
}
