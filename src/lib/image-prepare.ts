/**
 * Клиентская подготовка изображений перед раскладкой:
 * - декодирование (с учётом EXIF-ориентации);
 * - приведение к PNG/JPEG (pdf-lib умеет встраивать только их);
 * - уменьшение гигантских изображений (больше 2480 px по стороне)
 *   для разумного размера итогового PDF.
 */

import { jpegExifOrientation, sniffImageType } from "./image-format";

export interface PreparedImage {
  /** Готовый к печати файл (всегда PNG или JPEG) */
  blob: Blob;
  mime: "image/png" | "image/jpeg";
  /** Размер в пикселях */
  pxW: number;
  pxH: number;
  /** true — файл был перекодирован/уменьшен */
  converted: boolean;
}

/** Максимальная сторона изображения (≈300 DPI по ширине A4) */
export const MAX_IMAGE_DIM = 2480;

type DecodedSource = ImageBitmap | HTMLImageElement;

interface Decoded {
  source: DecodedSource;
  w: number;
  h: number;
  dispose: () => void;
}

async function decodeBlob(blob: Blob): Promise<Decoded | null> {
  // 1) createImageBitmap — быстрый путь, учитывает EXIF-ориентацию
  try {
    const bmp = await createImageBitmap(blob);
    if (bmp.width > 0 && bmp.height > 0) {
      return {
        source: bmp,
        w: bmp.width,
        h: bmp.height,
        dispose: () => bmp.close(),
      };
    }
    bmp.close();
  } catch {
    // пробуем запасной путь
  }

  // 2) <img> — на случай, если createImageBitmap не поддерживает формат (SVG и т.п.)
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.decoding = "async";
  const loaded = await new Promise<boolean>((resolve) => {
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = url;
  });
  if (loaded && img.naturalWidth > 0 && img.naturalHeight > 0) {
    return {
      source: img,
      w: img.naturalWidth,
      h: img.naturalHeight,
      dispose: () => URL.revokeObjectURL(url),
    };
  }
  URL.revokeObjectURL(url);
  return null;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: "image/png" | "image/jpeg",
  quality?: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), mime, quality);
  });
}

/**
 * Готовит файл к печати. Бросает исключение, если формат не поддерживается
 * браузером (например, HEIC).
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
  const buffer = await file.arrayBuffer();
  const kind = sniffImageType(buffer);
  const orientation = kind === "jpeg" ? jpegExifOrientation(buffer) : 1;

  const decoded = await decodeBlob(file);
  if (!decoded) {
    throw new Error(
      "не удалось декодировать изображение (формат не поддерживается браузером)"
    );
  }

  try {
    const { source, w, h } = decoded;
    const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(w, h));
    const needsResize = scale < 1;
    // Перекодируем, если формат не PNG/JPEG, картинку надо уменьшить
    // или JPEG повёрнут по EXIF (pdf-lib не применяет EXIF сам)
    const needsReencode =
      !kind || needsResize || (kind === "jpeg" && orientation !== 1);

    if (!needsReencode) {
      return {
        blob: file,
        mime: kind === "jpeg" ? "image/jpeg" : "image/png",
        pxW: w,
        pxH: h,
        converted: false,
      };
    }

    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas недоступен");

    const outMime: "image/png" | "image/jpeg" =
      kind === "jpeg" ? "image/jpeg" : "image/png";
    if (outMime === "image/jpeg") {
      // JPEG не поддерживает прозрачность — заливаем белым
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, targetW, targetH);

    const blob = await canvasToBlob(
      canvas,
      outMime,
      outMime === "image/jpeg" ? 0.92 : undefined
    );
    if (!blob || blob.size === 0) throw new Error("не удалось перекодировать");

    return {
      blob,
      mime: outMime,
      pxW: targetW,
      pxH: targetH,
      converted: true,
    };
  } finally {
    decoded.dispose();
  }
}
