"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, FileStack, Gauge, Images, Layers } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";
import { UploadZone } from "@/components/print/upload-zone";
import { ImageList } from "@/components/print/image-list";
import { SettingsPanel } from "@/components/print/settings-panel";
import { PreviewPanel } from "@/components/print/preview-panel";
import { DownloadPanel } from "@/components/print/download-panel";
import { usePrintStore, type ImageItem } from "@/lib/print-store";
import { packImages } from "@/lib/print-layout";
import { prepareImage } from "@/lib/image-prepare";
import { generateDemoImages } from "@/lib/demo-images";
import { pluralRu } from "@/lib/plural";

export default function Home() {
  const items = usePrintStore((s) => s.items);
  const settings = usePrintStore((s) => s.settings);
  const add = usePrintStore((s) => s.add);

  const [processing, setProcessing] = useState(false);

  const addFiles = useCallback(
    async (files: File[]) => {
      const images = files.filter(
        (f) => f.size > 0 && (f.type === "" || f.type.startsWith("image/"))
      );
      if (images.length === 0) {
        toast.error("В выборке нет изображений");
        return;
      }
      const skippedInput = files.length - images.length;

      setProcessing(true);
      try {
        const results = await Promise.all(
          images.map(async (file) => {
            try {
              return { ok: true as const, file, prepared: await prepareImage(file) };
            } catch {
              return { ok: false as const, file };
            }
          })
        );

        // защита от дубликатов (то же имя + тот же размер + те же пиксели)
        const keyOf = (i: ImageItem) =>
          `${i.name}:${i.srcBytes}:${i.pxW}x${i.pxH}`;
        const existing = new Set(items.map(keyOf));

        const newItems: ImageItem[] = [];
        const failed: string[] = [];
        let duplicates = 0;

        for (const r of results) {
          if (!r.ok) {
            failed.push(r.file.name);
            continue;
          }
          const item: ImageItem = {
            id: crypto.randomUUID(),
            name: r.file.name,
            blob: r.prepared.blob,
            mime: r.prepared.mime,
            previewUrl: URL.createObjectURL(r.prepared.blob),
            pxW: r.prepared.pxW,
            pxH: r.prepared.pxH,
            copies: 1,
            converted: r.prepared.converted,
            srcBytes: r.file.size,
          };
          const key = keyOf(item);
          if (existing.has(key)) {
            duplicates += 1;
            URL.revokeObjectURL(item.previewUrl);
            continue;
          }
          existing.add(key);
          newItems.push(item);
        }

        if (newItems.length > 0) add(newItems);

        if (newItems.length > 0) {
          toast.success(
            `Добавлено ${newItems.length} ${pluralRu(
              newItems.length,
              "изображение",
              "изображения",
              "изображений"
            )}`
          );
        }
        if (duplicates > 0) {
          toast.info(
            `Пропущено дубликатов: ${duplicates}`
          );
        }
        if (failed.length > 0) {
          toast.error(
            `Не удалось обработать: ${failed.slice(0, 4).join(", ")}${
              failed.length > 4 ? ` и ещё ${failed.length - 4}` : ""
            }`
          );
        }
        if (skippedInput > 0) {
          toast.info(
            `Пропущено файлов не-изображений: ${skippedInput}`
          );
        }
      } finally {
        setProcessing(false);
      }
    },
    [add, items]
  );

  const loadDemo = useCallback(async () => {
    setProcessing(true);
    try {
      const files = await generateDemoImages();
      await addFiles(files);
    } catch {
      toast.error("Не удалось создать примеры");
    } finally {
      setProcessing(false);
    }
  }, [addFiles]);

  // вставка изображений из буфера обмена (Ctrl+V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length > 0) {
        e.preventDefault();
        void addFiles(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  // раскладка — тем же алгоритмом, что и на сервере
  const layout = useMemo(
    () =>
      packImages(
        items.map((i) => ({
          id: i.id,
          pxW: i.pxW,
          pxH: i.pxH,
          copies: i.copies,
        })),
        settings
      ),
    [items, settings]
  );

  const urlById = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of items) map.set(i.id, i.previewUrl);
    return map;
  }, [items]);

  const totalCopies = layout.pages.reduce((sum, p) => sum + p.length, 0);
  const fillPercent = useMemo(() => {
    if (layout.pages.length === 0) return 0;
    const usedMM2 = layout.pages.reduce(
      (sum, p) => sum + p.reduce((s, it) => s + it.wMM * it.hMM, 0),
      0
    );
    const areaMM2 = layout.contentWMM * layout.contentHMM;
    return Math.round((usedMM2 / (areaMM2 * layout.pages.length)) * 100);
  }, [layout]);

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
              <Layers className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold leading-tight">
                А4 Раскладка
              </h1>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">
                изображения → листы A4 → PDF для печати
              </p>
            </div>
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,430px)_minmax(0,1fr)]">
          <div className="space-y-6">
            <UploadZone onFiles={addFiles} onDemo={loadDemo} busy={processing} />
            <ImageList settings={settings} autoScaled={layout.autoScaled} />
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary" className="gap-1.5 py-1 pl-2 pr-2.5">
                <Images className="size-3.5 text-emerald-600" />
                <span className="tabular-nums">{items.length}</span>{" "}
                {pluralRu(items.length, "изображение", "изображения", "изображений")}
              </Badge>
              <Badge variant="secondary" className="gap-1.5 py-1 pl-2 pr-2.5">
                <Copy className="size-3.5 text-emerald-600" />
                <span className="tabular-nums">{totalCopies}</span>{" "}
                {pluralRu(totalCopies, "копия", "копии", "копий")}
              </Badge>
              <Badge variant="secondary" className="gap-1.5 py-1 pl-2 pr-2.5">
                <FileStack className="size-3.5 text-emerald-600" />
                <span className="tabular-nums">{layout.pages.length}</span>{" "}
                {pluralRu(layout.pages.length, "лист", "листа", "листов")} A4
              </Badge>
              <Badge variant="secondary" className="gap-1.5 py-1 pl-2 pr-2.5">
                <Gauge className="size-3.5 text-emerald-600" />
                заполнение <span className="tabular-nums">{fillPercent}%</span>
              </Badge>
            </div>

            <SettingsPanel />
            <PreviewPanel
              layout={layout}
              settings={settings}
              urlById={urlById}
            />
            <DownloadPanel
              items={items}
              settings={settings}
              pagesCount={layout.pages.length}
            />
          </div>
        </div>
      </main>

      <footer className="mt-auto border-t bg-background">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-1.5 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:px-6">
          <p>А4 Раскладка — плотное размещение изображений на листах A4</p>
          <p>
            Лист 210×297 мм · обработка изображений в браузере · сборка PDF на
            сервере
          </p>
        </div>
      </footer>
    </div>
  );
}
