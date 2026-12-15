"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  A4_HEIGHT_MM,
  A4_WIDTH_MM,
  type LayoutResult,
  type LayoutSettings,
  type PlacedItem,
} from "@/lib/print-layout";
import { pluralRu } from "@/lib/plural";
import { cn } from "@/lib/utils";

interface PreviewPanelProps {
  layout: LayoutResult;
  settings: LayoutSettings;
  urlById: Map<string, string>;
}

export function PreviewPanel({ layout, settings, urlById }: PreviewPanelProps) {
  const [view, setView] = useState<"single" | "grid">("single");
  const [pageIndex, setPageIndex] = useState(0);
  const pages = layout.pages;
  const current = Math.min(pageIndex, Math.max(0, pages.length - 1));

  return (
    <Card>
      <CardHeader>
        <CardTitle>Предпросмотр</CardTitle>
        <CardDescription>
          {pages.length === 0
            ? "Раскладка появится после добавления изображений"
            : `${pages.length} ${pluralRu(pages.length, "лист", "листа", "листов")} A4 · точно как в PDF`}
        </CardDescription>
        {pages.length > 0 && (
          <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
            <Tabs
              value={view}
              onValueChange={(v) => setView(v as typeof view)}
            >
              <TabsList className="h-8">
                <TabsTrigger value="single" className="px-2.5 text-xs">
                  Лист
                </TabsTrigger>
                <TabsTrigger value="grid" className="px-2.5 text-xs">
                  Все
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {pages.length === 0 ? (
          <EmptyPreview />
        ) : view === "single" ? (
          <div className="space-y-4">
            <div className="flex justify-center">
              <Sheet
                page={pages[current]}
                settings={settings}
                urlById={urlById}
                className="w-full max-w-[380px] md:max-w-[420px]"
              />
            </div>
            <div className="flex items-center justify-center gap-3">
              <Button
                variant="outline"
                size="icon"
                aria-label="Предыдущий лист"
                disabled={current === 0}
                onClick={() => setPageIndex(current - 1)}
              >
                <ChevronLeft />
              </Button>
              <p className="min-w-28 text-center text-sm text-muted-foreground tabular-nums">
                Лист {current + 1} из {pages.length} ·{" "}
                {pages[current].length}{" "}
                {pluralRu(
                  pages[current].length,
                  "изображение",
                  "изображения",
                  "изображений"
                )}
              </p>
              <Button
                variant="outline"
                size="icon"
                aria-label="Следующий лист"
                disabled={current >= pages.length - 1}
                onClick={() => setPageIndex(current + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            {pages.map((page, i) => (
              <div key={i} className="space-y-1.5">
                <button
                  type="button"
                  className="w-full cursor-pointer rounded-[3px] outline-none transition-shadow hover:shadow-lg focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  aria-label={`Открыть лист ${i + 1}`}
                  onClick={() => {
                    setPageIndex(i);
                    setView("single");
                  }}
                >
                  <Sheet
                    page={page}
                    settings={settings}
                    urlById={urlById}
                    className="w-full"
                  />
                </button>
                <p className="text-center text-xs text-muted-foreground tabular-nums">
                  Лист {i + 1} · {page.length} шт.
                </p>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function EmptyPreview() {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-10 text-center">
      <FileText className="size-10 text-muted-foreground/50" />
      <p className="text-sm text-muted-foreground">
        Добавьте изображения — здесь появится их раскладка по листам A4
      </p>
    </div>
  );
}

interface SheetProps {
  page: PlacedItem[];
  settings: LayoutSettings;
  urlById: Map<string, string>;
  className?: string;
}

/** Один лист A4 с размещёнными изображениями (в масштабе). */
function Sheet({ page, settings, urlById, className }: SheetProps) {
  const marginXPct = (settings.marginMM / A4_WIDTH_MM) * 100;
  const marginYPct = (settings.marginMM / A4_HEIGHT_MM) * 100;

  return (
    <div
      className={cn(
        "relative aspect-[210/297] overflow-hidden rounded-[3px] bg-white shadow-sm ring-1 ring-black/10 dark:ring-white/20",
        className
      )}
    >
      {/* граница области печати */}
      <div
        aria-hidden
        className="pointer-events-none absolute border border-dashed border-emerald-500/40"
        style={{
          left: `${marginXPct}%`,
          right: `${marginXPct}%`,
          top: `${marginYPct}%`,
          bottom: `${marginYPct}%`,
        }}
      />

      {page.map((item) => (
        <img
          key={`${item.imageId}:${item.copyIndex}`}
          src={urlById.get(item.imageId) ?? ""}
          alt=""
          draggable={false}
          className="absolute rounded-[1px] shadow-[0_0_0_0.5px_rgba(0,0,0,0.18)]"
          style={{
            left: `${((settings.marginMM + item.xMM) / A4_WIDTH_MM) * 100}%`,
            top: `${((settings.marginMM + item.yMM) / A4_HEIGHT_MM) * 100}%`,
            width: `${(item.wMM / A4_WIDTH_MM) * 100}%`,
            height: `${(item.hMM / A4_HEIGHT_MM) * 100}%`,
          }}
        />
      ))}
    </div>
  );
}
