/**
 * POST /api/pdf — сборка PDF для печати.
 *
 * Принимает multipart/form-data:
 *   settings — JSON настроек раскладки (mode, targetMM, marginMM, gapMM)
 *   meta     — JSON: [{ id, copies }] — изображения и число копий
 *   files    — PNG/JPEG файлы, имя каждого файла = id из meta
 *
 * Раскладка вычисляется тем же детерминированным алгоритмом, что и
 * в предпросмотре на клиенте, поэтому PDF совпадает с предпросмотром.
 */

import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, type PDFImage } from "pdf-lib";
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  MM_TO_PT,
  packImages,
  sanitizeSettings,
  type LayoutSettings,
} from "@/lib/print-layout";
import { sniffImageType } from "@/lib/image-format";

export const runtime = "nodejs";

const MAX_FILES = 200;
const MAX_COPIES_PER_IMAGE = 999;
const MAX_TOTAL_COPIES = 1000;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_TOTAL_BYTES = 60 * 1024 * 1024;

interface MetaEntry {
  id: string;
  copies: number;
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: NextRequest) {
  try {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return bad("Некорректный запрос (ожидается multipart/form-data)");
    }

    // --- настройки ---
    let rawSettings: unknown;
    let rawMeta: unknown;
    try {
      rawSettings = JSON.parse(String(form.get("settings") ?? "null"));
      rawMeta = JSON.parse(String(form.get("meta") ?? "null"));
    } catch {
      return bad("Некорректные настройки раскладки");
    }
    const settings: LayoutSettings = sanitizeSettings(
      rawSettings as Partial<LayoutSettings> | null
    );

    // --- метаданные изображений ---
    if (!Array.isArray(rawMeta) || rawMeta.length === 0) {
      return bad("Список изображений пуст");
    }
    if (rawMeta.length > MAX_FILES) {
      return bad(`Слишком много изображений (максимум ${MAX_FILES})`);
    }
    const meta: MetaEntry[] = [];
    for (const entry of rawMeta) {
      if (
        !entry ||
        typeof entry !== "object" ||
        typeof (entry as MetaEntry).id !== "string" ||
        (entry as MetaEntry).id.length === 0 ||
        (entry as MetaEntry).id.length > 100
      ) {
        return bad("Некорректный список изображений");
      }
      const copies = Math.floor(Number((entry as MetaEntry).copies));
      if (
        !Number.isFinite(copies) ||
        copies < 0 ||
        copies > MAX_COPIES_PER_IMAGE
      ) {
        return bad(
          `Некорректное число копий (допустимо 0–${MAX_COPIES_PER_IMAGE})`
        );
      }
      meta.push({ id: (entry as MetaEntry).id, copies });
    }

    // --- файлы ---
    const files = form
      .getAll("files")
      .filter((f): f is File => f instanceof File);
    if (files.length !== meta.length) {
      return bad("Файлы не соответствуют списку изображений");
    }
    const fileById = new Map<string, File>();
    let totalBytes = 0;
    for (const f of files) {
      if (f.size === 0) return bad(`Файл «${f.name}» пуст`);
      if (f.size > MAX_FILE_BYTES) {
        return bad(`Файл «${f.name}» больше 15 МБ`, 413);
      }
      totalBytes += f.size;
      fileById.set(f.name, f);
    }
    if (totalBytes > MAX_TOTAL_BYTES) {
      return bad("Суммарный размер изображений превышает 60 МБ", 413);
    }

    for (const m of meta) {
      if (!fileById.has(m.id)) {
        return bad(`Нет файла для изображения ${m.id}`);
      }
    }

    const active = meta.filter((m) => m.copies > 0);
    if (active.length === 0) {
      return bad("Все количества копий равны нулю");
    }
    const totalCopies = active.reduce((sum, m) => sum + m.copies, 0);
    if (totalCopies > MAX_TOTAL_COPIES) {
      return bad(
        `Слишком много копий всего (${totalCopies} > ${MAX_TOTAL_COPIES})`
      );
    }

    // --- встраиваем изображения ---
    const pdf = await PDFDocument.create();
    pdf.setTitle("Раскладка изображений на листах A4");
    pdf.setCreator("A4 Раскладка");
    pdf.setProducer("a4-layout");

    const embedded = new Map<string, PDFImage>();
    for (const m of active) {
      const file = fileById.get(m.id);
      if (!file) continue;
      const buffer = await file.arrayBuffer();
      const kind = sniffImageType(buffer);
      if (!kind) {
        return bad(
          `Формат файла «${file.name}» не поддерживается (нужен PNG или JPEG)`
        );
      }
      try {
        const bytes = new Uint8Array(buffer);
        const img =
          kind === "png"
            ? await pdf.embedPng(bytes)
            : await pdf.embedJpg(bytes);
        embedded.set(m.id, img);
      } catch {
        return bad(`Не удалось обработать файл «${file.name}»`);
      }
    }

    // --- раскладка (тот же алгоритм, что и в предпросмотре) ---
    const layout = packImages(
      active.map((m) => ({
        id: m.id,
        pxW: embedded.get(m.id)?.width ?? 0,
        pxH: embedded.get(m.id)?.height ?? 0,
        copies: m.copies,
      })),
      settings
    );

    if (layout.pages.length === 0 || layout.dropped.length > 0) {
      return bad("Не удалось разместить изображения на листах");
    }

    // --- отрисовка страниц ---
    for (const pageItems of layout.pages) {
      const page = pdf.addPage([
        A4_WIDTH_MM * MM_TO_PT,
        A4_HEIGHT_MM * MM_TO_PT,
      ]);
      for (const item of pageItems) {
        const img = embedded.get(item.imageId);
        if (!img) continue;
        page.drawImage(img, {
          x: (settings.marginMM + item.xMM) * MM_TO_PT,
          y:
            (A4_HEIGHT_MM - settings.marginMM - item.yMM - item.hMM) *
            MM_TO_PT,
          width: item.wMM * MM_TO_PT,
          height: item.hMM * MM_TO_PT,
        });
      }
    }

    const pdfBytes = await pdf.save();
    const filename = `a4-raskladka-${layout.pages.length}-listov.pdf`;

    return new NextResponse(
      new Blob([pdfBytes], { type: "application/pdf" }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.error("PDF generation error:", err);
    return bad("Внутренняя ошибка сервера при сборке PDF", 500);
  }
}
