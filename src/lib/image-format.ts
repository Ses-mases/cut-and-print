/**
 * Определение формата изображения по магическим байтам.
 * Используется и на клиенте, и на сервере (PDF собирается только из PNG/JPEG).
 */

export type SniffedImageType = "png" | "jpeg";

/** Возвращает "png" / "jpeg", если буфер начинается с соответствующей сигнатуры. */
export function sniffImageType(buffer: ArrayBuffer): SniffedImageType | null {
  if (buffer.byteLength < 8) return null;
  const b = new Uint8Array(buffer, 0, 8);
  if (b[0] === 0xff && b[1] === 0xd8) return "jpeg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    return "png";
  }
  return null;
}

/**
 * Читает значение EXIF-ориентации из JPEG (1, если метаданных нет).
 * Ориентация ≠ 1 означает, что браузер «доворачивает» картинку при показе,
 * а значит файл надо перекодировать, иначе PDF будет повёрнут неверно.
 */
export function jpegExifOrientation(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (buffer.byteLength < 4 || view.getUint16(0) !== 0xffd8) return 1;

  let offset = 2;
  while (offset + 4 < view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return 1;
    const marker = view.getUint16(offset);
    offset += 2;

    // одиночные маркеры без длины
    if (
      marker === 0xffd8 ||
      marker === 0xff01 ||
      (marker >= 0xffd0 && marker <= 0xffd7)
    ) {
      continue;
    }
    if (marker === 0xffda || marker === 0xffd9) return 1; // SOS / EOI

    const size = view.getUint16(offset);
    if (size < 2) return 1;

    if (marker === 0xffe1 && offset + 8 < view.byteLength) {
      // APP1: проверяем "Exif\0\0"
      const exif =
        view.getUint32(offset + 2) === 0x45786966 &&
        view.getUint16(offset + 6) === 0x0000;
      if (exif) {
        const tiff = offset + 8;
        if (tiff + 8 > view.byteLength) return 1;
        const little = view.getUint16(tiff) === 0x4949;
        const ifdOffset = view.getUint32(tiff + 4, little);
        const ifd = tiff + ifdOffset;
        if (ifd + 2 > view.byteLength) return 1;
        const count = view.getUint16(ifd, little);
        for (let i = 0; i < count; i++) {
          const entry = ifd + 2 + i * 12;
          if (entry + 12 > view.byteLength) return 1;
          if (view.getUint16(entry, little) === 0x0112) {
            return view.getUint16(entry + 8, little) || 1;
          }
        }
      }
    }
    offset += size - 2;
  }
  return 1;
}
