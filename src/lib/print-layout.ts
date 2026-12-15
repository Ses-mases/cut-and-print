/**
 * Общая библиотека раскладки изображений на листах A4.
 *
 * Используется и на клиенте (предпросмотр), и на сервере (сборка PDF),
 * поэтому алгоритм полностью детерминирован: одинаковые входные данные
 * всегда дают одинаковую раскладку.
 */

/** Ширина листа A4, мм */
export const A4_WIDTH_MM = 210;
/** Высота листа A4, мм */
export const A4_HEIGHT_MM = 297;
/** Перевод миллиметров в типографские пункты (1 мм = 72 / 25.4 pt) */
export const MM_TO_PT = 72 / 25.4;
/** DPI, используемый в режиме «оригинальный размер» */
export const NATURAL_DPI = 300;

/** Режим задания печатного размера изображения */
export type SizeMode = "height" | "width" | "natural";

export interface LayoutSettings {
  /** Режим задания печатного размера */
  mode: SizeMode;
  /** Целевой размер в мм (для режимов height / width) */
  targetMM: number;
  /** Отступ от краёв листа, мм */
  marginMM: number;
  /** Зазор между изображениями, мм */
  gapMM: number;
}

export const DEFAULT_SETTINGS: LayoutSettings = {
  mode: "height",
  targetMM: 50,
  marginMM: 10,
  gapMM: 2,
};

/** Ограничение настроек разумными пределами (защита и на клиенте, и на сервере) */
export function sanitizeSettings(
  raw: Partial<LayoutSettings> | null | undefined
): LayoutSettings {
  const s: Partial<LayoutSettings> = { ...raw };
  const clamp = (v: unknown, min: number, max: number, fallback: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };
  const mode: SizeMode =
    s.mode === "width" || s.mode === "natural" || s.mode === "height"
      ? s.mode
      : "height";
  return {
    mode,
    targetMM: clamp(s.targetMM, 5, 297, DEFAULT_SETTINGS.targetMM),
    marginMM: clamp(s.marginMM, 0, 40, DEFAULT_SETTINGS.marginMM),
    gapMM: clamp(s.gapMM, 0, 20, DEFAULT_SETTINGS.gapMM),
  };
}

/** Входное изображение для раскладки */
export interface ImageInput {
  id: string;
  /** Размер в пикселях */
  pxW: number;
  pxH: number;
  /** Количество копий */
  copies: number;
}

/** Размещённое изображение на листе */
export interface PlacedItem {
  imageId: string;
  copyIndex: number;
  /** Координаты от верхнего левого угла области печати (без полей), мм */
  xMM: number;
  yMM: number;
  wMM: number;
  hMM: number;
}

export interface LayoutResult {
  /** Страницы с размещёнными изображениями */
  pages: PlacedItem[][];
  /** id → итоговый размер, если изображение пришлось уменьшить, чтобы влезло */
  autoScaled: Record<string, { wMM: number; hMM: number }>;
  /** Изображения, которые не удалось разместить (не должно происходить) */
  dropped: { imageId: string; copyIndex: number }[];
  /** Размер области печати, мм */
  contentWMM: number;
  contentHMM: number;
}

/** Печатный размер изображения в мм согласно настройкам */
export function computePrintSizeMM(
  pxW: number,
  pxH: number,
  settings: LayoutSettings
): { wMM: number; hMM: number } {
  if (!Number.isFinite(pxW) || !Number.isFinite(pxH) || pxW <= 0 || pxH <= 0) {
    return { wMM: 0, hMM: 0 };
  }
  const aspect = pxW / pxH;
  if (settings.mode === "height") {
    return { wMM: settings.targetMM * aspect, hMM: settings.targetMM };
  }
  if (settings.mode === "width") {
    return { wMM: settings.targetMM, hMM: settings.targetMM / aspect };
  }
  // natural: печатный размер при 300 DPI
  return {
    wMM: (pxW / NATURAL_DPI) * 25.4,
    hMM: (pxH / NATURAL_DPI) * 25.4,
  };
}

/** Форматирование размера в мм (для UI) */
export function formatMM(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    maximumFractionDigits: 1,
  }).format(Math.round(value * 10) / 10);
}

const EPS = 1e-6;

interface FreeRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Бин-пакинг MaxRects (без поворота, эвристика Best Short Side Fit).
 * Классический алгоритм плотной упаковки прямоугольников.
 */
class MaxRectsBin {
  private free: FreeRect[];

  constructor(w: number, h: number) {
    this.free = [{ x: 0, y: 0, w, h }];
  }

  /** Пытается разместить прямоугольник; возвращает координаты или null. */
  insert(w: number, h: number): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestShort = Infinity;
    let bestLong = Infinity;

    for (const f of this.free) {
      if (w <= f.w + EPS && h <= f.h + EPS) {
        const leftoverW = f.w - w;
        const leftoverH = f.h - h;
        const shortSide = Math.min(leftoverW, leftoverH);
        const longSide = Math.max(leftoverW, leftoverH);
        if (
          shortSide < bestShort - EPS ||
          (Math.abs(shortSide - bestShort) <= EPS && longSide < bestLong - EPS)
        ) {
          best = { x: f.x, y: f.y };
          bestShort = shortSide;
          bestLong = longSide;
        }
      }
    }

    if (!best) return null;
    this.splitFreeRects({ x: best.x, y: best.y, w, h });
    return best;
  }

  /** Разрезает все свободные прямоугольники размещённой областью. */
  private splitFreeRects(used: FreeRect) {
    const next: FreeRect[] = [];
    for (const f of this.free) {
      const parts = splitFreeRect(f, used);
      for (const p of parts) {
        if (p.w > EPS && p.h > EPS) next.push(p);
      }
    }
    this.free = pruneContained(next);
  }
}

function splitFreeRect(f: FreeRect, u: FreeRect): FreeRect[] {
  // Нет пересечения — прямоугольник остаётся целиком
  if (
    u.x >= f.x + f.w - EPS ||
    u.x + u.w <= f.x + EPS ||
    u.y >= f.y + f.h - EPS ||
    u.y + u.h <= f.y + EPS
  ) {
    return [f];
  }
  const parts: FreeRect[] = [];
  if (u.y > f.y + EPS) {
    parts.push({ x: f.x, y: f.y, w: f.w, h: u.y - f.y }); // сверху
  }
  if (u.y + u.h < f.y + f.h - EPS) {
    parts.push({ x: f.x, y: u.y + u.h, w: f.w, h: f.y + f.h - (u.y + u.h) }); // снизу
  }
  if (u.x > f.x + EPS) {
    parts.push({ x: f.x, y: f.y, w: u.x - f.x, h: f.h }); // слева
  }
  if (u.x + u.w < f.x + f.w - EPS) {
    parts.push({ x: u.x + u.w, y: f.y, w: f.x + f.w - (u.x + u.w), h: f.h }); // справа
  }
  return parts;
}

/** Удаляет свободные прямоугольники, полностью содержащиеся в других. */
function pruneContained(rects: FreeRect[]): FreeRect[] {
  const res: FreeRect[] = [];
  for (let i = 0; i < rects.length; i++) {
    const a = rects[i];
    let contained = false;
    for (let j = 0; j < rects.length; j++) {
      if (i === j) continue;
      const b = rects[j];
      const same =
        Math.abs(a.x - b.x) <= EPS &&
        Math.abs(a.y - b.y) <= EPS &&
        Math.abs(a.w - b.w) <= EPS &&
        Math.abs(a.h - b.h) <= EPS;
      const inside =
        b.x <= a.x + EPS &&
        b.y <= a.y + EPS &&
        b.x + b.w >= a.x + a.w - EPS &&
        b.y + b.h >= a.y + a.h - EPS;
      // при полном совпадении оставляем прямоугольник с большим индексом
      if (inside && (!same || i < j)) {
        contained = true;
        break;
      }
    }
    if (!contained) res.push(a);
  }
  return res;
}

/**
 * Главная функция: размещает изображения (с учётом копий) на листах A4.
 *
 * - слишком большие изображения автоматически пропорционально уменьшаются
 *   до области печати;
 * - изображения сортируются по убыванию высоты (для плотной «полочной»
 *   укладки), затем упаковываются алгоритмом MaxRects;
 * - зазор между изображениями учитывается при упаковке (виртуально
 *   «приписывается» справа и снизу каждого прямоугольника).
 */
export function packImages(
  images: ImageInput[],
  settings: LayoutSettings
): LayoutResult {
  const margin = settings.marginMM;
  const gap = settings.gapMM;
  const contentW = Math.max(0, A4_WIDTH_MM - margin * 2);
  const contentH = Math.max(0, A4_HEIGHT_MM - margin * 2);

  const autoScaled: Record<string, { wMM: number; hMM: number }> = {};
  const sized: {
    imageId: string;
    copyIndex: number;
    wMM: number;
    hMM: number;
  }[] = [];

  for (const img of images) {
    const copies = Math.max(0, Math.floor(Number(img.copies) || 0));
    if (copies <= 0) continue;

    let { wMM, hMM } = computePrintSizeMM(img.pxW, img.pxH, settings);
    if (wMM <= 0 || hMM <= 0) continue;

    // Автоуменьшение, если не влезает на пустой лист
    if (wMM > contentW + EPS || hMM > contentH + EPS) {
      const k = Math.min(contentW / wMM, contentH / hMM);
      wMM *= k;
      hMM *= k;
      autoScaled[img.id] = { wMM, hMM };
    }

    for (let c = 0; c < copies; c++) {
      sized.push({ imageId: img.id, copyIndex: c, wMM, hMM });
    }
  }

  // Стабильная сортировка: высокие сверху, при равной высоте — широкие вперед
  const sorted = [...sized].sort((a, b) => {
    if (Math.abs(b.hMM - a.hMM) > EPS) return b.hMM - a.hMM;
    return b.wMM - a.wMM;
  });

  const pages: PlacedItem[][] = [];
  const dropped: { imageId: string; copyIndex: number }[] = [];
  let remaining = sorted;

  while (remaining.length > 0) {
    // «Виртуальный» бин шире на один зазор: тогда последний столбец/строка
    // может использовать всю ширину области печати
    const bin = new MaxRectsBin(contentW + gap, contentH + gap);
    const placedPage: PlacedItem[] = [];
    const next: typeof remaining = [];

    for (const item of remaining) {
      const node = bin.insert(item.wMM + gap, item.hMM + gap);
      if (node) {
        placedPage.push({
          imageId: item.imageId,
          copyIndex: item.copyIndex,
          xMM: node.x,
          yMM: node.y,
          wMM: item.wMM,
          hMM: item.hMM,
        });
      } else {
        next.push(item);
      }
    }

    if (placedPage.length === 0) {
      // Страховка от бесконечного цикла (не должно происходить)
      dropped.push(
        ...next.map((i) => ({ imageId: i.imageId, copyIndex: i.copyIndex }))
      );
      break;
    }

    pages.push(placedPage);
    remaining = next;
  }

  return {
    pages,
    autoScaled,
    dropped,
    contentWMM: contentW,
    contentHMM: contentH,
  };
}
