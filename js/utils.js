/**
 * RESQ AI — Frontend Utilities (Pure Vanilla JS)
 * Includes XSS-safe escaping, real JPEG EXIF GPS extraction, and download helpers.
 */

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function announce(message) {
  const el = document.getElementById('live-announcer');
  if (el) {
    el.textContent = '';
    requestAnimationFrame(() => {
      el.textContent = message;
    });
  }
}

export function formatTimestamp(iso) {
  if (!iso) return 'N/A';
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return String(iso);
  }
}

export function severityBadgeClass(level) {
  const val = String(level || '').toLowerCase();
  if (val === 'critical' || val === 'severe') return 'badge-critical';
  if (val === 'high' || val === 'moderate') return 'badge-high';
  if (val === 'medium' || val === 'possible') return 'badge-medium';
  if (val === 'low' || val === 'no_visible_damage' || val === 'safe' || val === 'approved') return 'badge-safe';
  return 'badge-neutral';
}

export function triggerDownload(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function getImageDimensions(dataUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Pure-JS JPEG EXIF GPS Parser.
 * Reads APP1 (0xFFE1) TIFF IFD0 -> GPSInfo IFD pointer (0x8825) to extract
 * actual embedded GPS coordinates if present. Returns null if not found.
 */
export async function extractExifGpsFromFile(file) {
  if (!file || !['image/jpeg', 'image/jpg'].includes(file.type.toLowerCase())) {
    return null;
  }

  try {
    const slice = await file.slice(0, 128 * 1024).arrayBuffer();
    const view = new DataView(slice);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return null;
    }

    let offset = 2;
    while (offset + 4 < view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;

      if (marker === 0xffe1) {
        const header =
          String.fromCharCode(view.getUint8(offset + 2)) +
          String.fromCharCode(view.getUint8(offset + 3)) +
          String.fromCharCode(view.getUint8(offset + 4)) +
          String.fromCharCode(view.getUint8(offset + 5));
        if (header !== 'Exif') return null;

        const tiffStart = offset + 8;
        const littleEndian = view.getUint16(tiffStart, false) === 0x4949;
        const ifd0Offset = tiffStart + view.getUint32(tiffStart + 4, littleEndian);
        const gpsIfdPointer = findTagValue(view, tiffStart, ifd0Offset, 0x8825, littleEndian);
        if (!gpsIfdPointer) return null;

        const gpsStart = tiffStart + gpsIfdPointer;
        const latRef = readAsciiTag(view, tiffStart, gpsStart, 0x0001, littleEndian);
        const latDms = readRational3Tag(view, tiffStart, gpsStart, 0x0002, littleEndian);
        const lonRef = readAsciiTag(view, tiffStart, gpsStart, 0x0003, littleEndian);
        const lonDms = readRational3Tag(view, tiffStart, gpsStart, 0x0004, littleEndian);

        if (!latDms || !lonDms) return null;

        let lat = latDms[0] + latDms[1] / 60 + latDms[2] / 3600;
        let lon = lonDms[0] + lonDms[1] / 60 + lonDms[2] / 3600;
        if (latRef === 'S') lat = -lat;
        if (lonRef === 'W') lon = -lon;

        if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
          return { latitude: Number(lat.toFixed(6)), longitude: Number(lon.toFixed(6)) };
        }
        return null;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else {
        const size = view.getUint16(offset, false);
        offset += size;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function findTagValue(view, tiffStart, ifdOffset, targetTag, littleEndian) {
  if (ifdOffset + 2 > view.byteLength) return null;
  const entries = view.getUint16(ifdOffset, littleEndian);
  for (let i = 0; i < entries; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    const tag = view.getUint16(entryOffset, littleEndian);
    if (tag === targetTag) {
      return view.getUint32(entryOffset + 8, littleEndian);
    }
  }
  return null;
}

function readAsciiTag(view, tiffStart, ifdOffset, targetTag, littleEndian) {
  if (ifdOffset + 2 > view.byteLength) return null;
  const entries = view.getUint16(ifdOffset, littleEndian);
  for (let i = 0; i < entries; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    if (view.getUint16(entryOffset, littleEndian) === targetTag) {
      return String.fromCharCode(view.getUint8(entryOffset + 8)).trim();
    }
  }
  return null;
}

function readRational3Tag(view, tiffStart, ifdOffset, targetTag, littleEndian) {
  if (ifdOffset + 2 > view.byteLength) return null;
  const entries = view.getUint16(ifdOffset, littleEndian);
  for (let i = 0; i < entries; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;
    if (view.getUint16(entryOffset, littleEndian) === targetTag) {
      const valOffset = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
      if (valOffset + 24 > view.byteLength) return null;
      const out = [];
      for (let r = 0; r < 3; r++) {
        const num = view.getUint32(valOffset + r * 8, littleEndian);
        const den = view.getUint32(valOffset + r * 8 + 4, littleEndian);
        out.push(den ? num / den : 0);
      }
      return out;
    }
  }
  return null;
}
