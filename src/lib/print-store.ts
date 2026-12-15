/**
 * Глобальное состояние сервиса: список изображений, количество копий
 * и настройки раскладки.
 */

import { create } from "zustand";
import {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  type LayoutSettings,
} from "./print-layout";

export interface ImageItem {
  id: string;
  name: string;
  /** Файл для печати (всегда PNG или JPEG) */
  blob: Blob;
  mime: "image/png" | "image/jpeg";
  /** URL для предпросмотра */
  previewUrl: string;
  /** Размер в пикселях */
  pxW: number;
  pxH: number;
  /** Количество копий */
  copies: number;
  /** true — файл был перекодирован (иной формат, EXIF или слишком большой размер) */
  converted: boolean;
  /** Размер исходного файла, байт */
  srcBytes: number;
}

interface PrintStore {
  items: ImageItem[];
  settings: LayoutSettings;
  add: (items: ImageItem[]) => void;
  remove: (id: string) => void;
  clear: () => void;
  setCopies: (id: string, copies: number) => void;
  updateSettings: (patch: Partial<LayoutSettings>) => void;
}

const MAX_COPIES = 999;

export const usePrintStore = create<PrintStore>((set) => ({
  items: [],
  settings: DEFAULT_SETTINGS,

  add: (newItems) =>
    set((s) => ({
      items: [...s.items, ...newItems],
    })),

  remove: (id) =>
    set((s) => {
      const item = s.items.find((i) => i.id === id);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return { items: s.items.filter((i) => i.id !== id) };
    }),

  clear: () =>
    set((s) => {
      for (const i of s.items) URL.revokeObjectURL(i.previewUrl);
      return { items: [] };
    }),

  setCopies: (id, copies) =>
    set((s) => ({
      items: s.items.map((i) =>
        i.id === id
          ? {
              ...i,
              copies: Math.max(
                0,
                Math.min(MAX_COPIES, Math.floor(Number(copies) || 0))
              ),
            }
          : i
      ),
    })),

  updateSettings: (patch) =>
    set((s) => ({
      settings: sanitizeSettings({ ...s.settings, ...patch }),
    })),
}));
