function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length >= 4 &&
    bytes[0] === 0x50 && bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) ||
      (bytes[2] === 0x05 && bytes[3] === 0x06) ||
      (bytes[2] === 0x07 && bytes[3] === 0x08));
}

function hasZipEntry(bytes: Uint8Array, expectedName: string): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const searchStart = Math.max(0, bytes.length - 65_557);
  let endRecord = -1;
  for (let offset = bytes.length - 22; offset >= searchStart; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      endRecord = offset;
      break;
    }
  }
  if (endRecord < 0) return false;

  const entryCount = view.getUint16(endRecord + 10, true);
  let entryOffset = view.getUint32(endRecord + 16, true);
  if (entryCount > 4096 || entryOffset >= bytes.length) return false;

  const decoder = new TextDecoder();
  for (let index = 0; index < entryCount; index += 1) {
    if (entryOffset + 46 > bytes.length || view.getUint32(entryOffset, true) !== 0x02014b50) {
      return false;
    }
    const nameLength = view.getUint16(entryOffset + 28, true);
    const extraLength = view.getUint16(entryOffset + 30, true);
    const commentLength = view.getUint16(entryOffset + 32, true);
    const nameStart = entryOffset + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > bytes.length) return false;
    if (decoder.decode(bytes.subarray(nameStart, nameEnd)).toLowerCase() === expectedName) return true;
    entryOffset = nameEnd + extraLength + commentLength;
  }
  return false;
}

function hasFtypBrand(bytes: Uint8Array, brands: readonly string[]): boolean {
  if (bytes.length < 16 || ascii(bytes, 4, 8) !== 'ftyp') return false;
  if (brands.includes(ascii(bytes, 8, 12))) return true;
  for (let offset = 16; offset + 4 <= Math.min(bytes.length, 64); offset += 4) {
    if (brands.includes(ascii(bytes, offset, offset + 4))) return true;
  }
  return false;
}

export function hasAllowedFileSignature(extension: string, bytes: Uint8Array): boolean {
  switch (extension) {
    case 'pdf':
      return ascii(bytes, 0, 5) === '%PDF-';
    case 'jpg':
    case 'jpeg':
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case 'png':
      return bytes.length >= 8 &&
        bytes[0] === 0x89 && ascii(bytes, 1, 4) === 'PNG' &&
        bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
    case 'gif':
      return ['GIF87a', 'GIF89a'].includes(ascii(bytes, 0, 6));
    case 'webp':
      return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP';
    case 'bmp':
      return ascii(bytes, 0, 2) === 'BM';
    case 'tif':
    case 'tiff':
      return bytes.length >= 4 &&
        ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0) ||
          (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0 && bytes[3] === 0x2a));
    case 'avif':
      return hasFtypBrand(bytes, ['avif', 'avis']);
    case 'heic':
    case 'heif':
      return hasFtypBrand(bytes, ['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1']);
    case 'doc':
    case 'xls':
      return bytes.length >= 8 &&
        bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0 &&
        bytes[4] === 0xa1 && bytes[5] === 0xb1 && bytes[6] === 0x1a && bytes[7] === 0xe1;
    case 'docx':
      return isZip(bytes) && hasZipEntry(bytes, 'word/document.xml');
    case 'xlsx':
      return isZip(bytes) && hasZipEntry(bytes, 'xl/workbook.xml');
    case 'mp4':
    case 'm4v':
    case 'mov':
    case '3gp':
      return hasFtypBrand(bytes, ['isom', 'iso2', 'mp41', 'mp42', 'avc1', 'M4V ', 'qt  ', '3gp4', '3gp5']);
    case 'webm':
    case 'mkv':
      return bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 &&
        bytes[2] === 0xdf && bytes[3] === 0xa3;
    case 'avi':
      return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'AVI ';
    default:
      return false;
  }
}
