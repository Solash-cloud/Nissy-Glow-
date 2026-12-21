const MAX_UPLOAD_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB hard ceiling for mobile stability

const BLOCKED_EXTENSIONS =
  /\.(svg|svgz|html?|xhtml|js|mjs|cjs|ts|tsx|jsx|php\d?|phtml|asp|aspx|jsp|apk|xapk|aab|dex|exe|msi|dll|bat|cmd|ps1|sh|vbs|vbe|wsf|scr|jar|zip|rar|7z|tar|gz|pdf|xml)$/i;

const ALLOWED_IMAGE_EXTENSIONS = /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i;

const DANGEROUS_TEXT_PATTERNS = [
  '<script',
  '<svg',
  '<!doctype',
  '<html',
  '<?php',
  'javascript:',
  'onerror=',
  'onload=',
];

function startsWithBytes(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i++) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
  const end = Math.min(bytes.length, start + len);
  let out = '';
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function hasValidRasterMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;

  // JPEG: FF D8 FF
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) return true;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return true;

  // GIF87a / GIF89a
  const header6 = readAscii(bytes, 0, 6);
  if (header6 === 'GIF87a' || header6 === 'GIF89a') return true;

  // WEBP: RIFF....WEBP
  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') return true;

  // BMP: BM
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return true;

  // HEIC / HEIF / AVIF / Motion Photo: ISO Base Media File Format ('ftyp' at byte 4)
  if (readAscii(bytes, 4, 4) === 'ftyp') {
    const brand = readAscii(bytes, 8, 4).toLowerCase();
    if (
      brand === 'avif' ||
      brand === 'avis' ||
      brand === 'heic' ||
      brand === 'heif' ||
      brand === 'heix' ||
      brand === 'hevc' ||
      brand === 'hevx' ||
      brand === 'heim' ||
      brand === 'heis' ||
      brand === 'hevm' ||
      brand === 'hevs' ||
      brand === 'mif1' ||
      brand === 'msf1' ||
      brand === 'mp41' ||
      brand === 'mp42'
    ) {
      return true;
    }
  }

  return false;
}

const BINARY_POLYGLOT_PATTERNS = [
  '<script',
  '<!doctype',
  '<html',
  '<?php',
];

function hasExecutableOrContainerSignature(bytes: Uint8Array): boolean {
  // Windows PE/EXE ('MZ'), Linux ELF ('\x7FELF'), ZIP/APK/JAR ('PK\x03\x04'), PDF ('%PDF-')
  if (startsWithBytes(bytes, [0x4d, 0x5a])) return true;
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) return true;
  if (startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) return true;
  if (readAscii(bytes, 0, 5) === '%PDF-') return true;
  return false;
}

function hasMaliciousSignature(bytes: Uint8Array, isKnownRaster: boolean): boolean {
  if (hasExecutableOrContainerSignature(bytes)) return true;

  const textSample = readAscii(bytes, 0, Math.min(bytes.length, 512)).toLowerCase();
  if (BINARY_POLYGLOT_PATTERNS.some((sig) => textSample.includes(sig))) {
    return true;
  }

  // Genuine PNG/JPEG files (e.g., AI/camera exports) often embed C2PA/XMP chunks containing '<svg' icons.
  // Those are stripped cleanly when re-encoded via canvas, so only block '<svg'/event attrs when NOT a valid raster header.
  if (!isKnownRaster) {
    return DANGEROUS_TEXT_PATTERNS.some((sig) => textSample.includes(sig));
  }
  return false;
}

export function isHeifImageBytes(bytes: Uint8Array, file?: Pick<File, 'name' | 'type'>): boolean {
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
    const brand = readAscii(bytes, 8, 4).toLowerCase();
    if (
      brand === 'heic' ||
      brand === 'heif' ||
      brand === 'heix' ||
      brand === 'hevc' ||
      brand === 'hevx' ||
      brand === 'heim' ||
      brand === 'heis' ||
      brand === 'hevm' ||
      brand === 'hevs' ||
      brand === 'mif1' ||
      brand === 'msf1'
    ) {
      return true;
    }
  }
  const meta = `${file?.name || ''} ${file?.type || ''}`.toLowerCase();
  return meta.includes('heic') || meta.includes('heif');
}

export function detectRasterMimeFromBytes(bytes: Uint8Array, fallbackMime = 'image/jpeg'): string {
  if (bytes.length >= 3 && startsWithBytes(bytes, [0xff, 0xd8, 0xff])) return 'image/jpeg';
  if (bytes.length >= 8 && startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return 'image/png';
  }
  if (bytes.length >= 6) {
    const head6 = readAscii(bytes, 0, 6);
    if (head6 === 'GIF87a' || head6 === 'GIF89a') return 'image/gif';
  }
  if (bytes.length >= 12 && readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    return 'image/webp';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  return fallbackMime || 'image/jpeg';
}

export function inspectAndValidateImageBytes(file: File, headerBytes: Uint8Array): void {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    throw new Error('El archivo seleccionado está vacío o no es válido.');
  }
  if (file.size > MAX_UPLOAD_IMAGE_BYTES) {
    throw new Error('La imagen supera el límite seguro de 15 MB. Elige una fotografía más ligera.');
  }

  const rawName = (file.name || '').trim();
  if (/[\u202A-\u202E\u2066-\u2069\u0000-\u001F]/.test(rawName)) {
    throw new Error('El nombre del archivo contiene caracteres no permitidos por seguridad.');
  }

  const lowerName = rawName.toLowerCase();
  if (BLOCKED_EXTENSIONS.test(lowerName)) {
    throw new Error('Por seguridad, solo se permiten fotografías JPG, PNG, WEBP, GIF o HEIC.');
  }

  const mime = (file.type || '').toLowerCase();
  const isNeutralBinaryMime =
    !mime || mime === 'application/octet-stream' || mime === 'binary/octet-stream';
  if (
    !isNeutralBinaryMime &&
    (mime.includes('svg') ||
      mime.includes('html') ||
      mime.includes('xml') ||
      mime.includes('javascript') ||
      !mime.startsWith('image/'))
  ) {
    throw new Error('Formato no permitido. Selecciona una imagen JPG, PNG o WEBP válida.');
  }

  if (isNeutralBinaryMime && lowerName.includes('.') && !ALLOWED_IMAGE_EXTENSIONS.test(lowerName)) {
    throw new Error('Selecciona un archivo de imagen válido (JPG, PNG, WEBP, GIF o HEIC).');
  }

  const sample = headerBytes.subarray(0, 512);
  const validRaster = hasValidRasterMagicBytes(sample);
  if (hasMaliciousSignature(sample, validRaster) || !validRaster) {
    throw new Error(
      'El archivo fue bloqueado por verificación de seguridad porque no corresponde a una imagen válida.'
    );
  }
}

/**
 * Inspects an uploaded file on the device before decoding or uploading:
 * - Blocks executables, APKs, ZIPs, PDFs, SVGs, HTML, and spoofed double-extension filenames.
 * - Verifies genuine binary image magic bytes and rejects oversized files (> 15 MB).
 */
export async function inspectAndValidateImageFile(file: File): Promise<void> {
  if (!file || typeof file.size !== 'number' || file.size <= 0) {
    throw new Error('El archivo seleccionado está vacío o no es válido.');
  }
  const headerSlice = file.slice(0, 512);
  const buffer = await headerSlice.arrayBuffer();
  inspectAndValidateImageBytes(file, new Uint8Array(buffer));
}

/**
 * Sanitizes external links (e.g. Facebook / Instagram) to block javascript:, data:, vbscript:, or insecure schemes.
 */
export function sanitizeExternalUrl(rawUrl?: string | null): string {
  const value = sanitizePlainText(rawUrl || '', 500).trim();
  if (!value) return '';
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

/**
 * Sanitizes image sources before rendering in <img>, rejecting javascript:, vbscript:, and SVG data URIs.
 */
export function sanitizeImageSrc(rawSrc?: string | null): string {
  const value = sanitizePlainText(rawSrc || '', 450000).trim();
  if (!value) return '';

  if (
    value.startsWith('ngmedia://') ||
    value.startsWith('ngproof://') ||
    value.startsWith('ngcmedia://')
  ) {
    return /^ng(c?media|proof):\/\/[a-zA-Z0-9_-]{3,128}$/.test(value) ? value : '';
  }

  if (value.startsWith('/uploads/')) {
    return value.replace('/uploads/', '/catalog-images/');
  }

  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }

  if (value.startsWith('data:image/')) {
    return /^data:image\/(?:jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(value)
      ? value
      : '';
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizePhoneHref(rawPhone?: string | null): string {
  const cleaned = String(rawPhone || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('+')
    ? `+${cleaned.slice(1).replace(/\+/g, '')}`
    : cleaned.replace(/\+/g, '');
}

export function sanitizePlainText(value: string, maxLength = 2000): string {
  return String(value || '')
    .replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '')
    .slice(0, maxLength);
}
