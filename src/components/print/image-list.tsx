"use client";

import { Minus, Plus, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { usePrintStore, type ImageItem } from "@/lib/print-store";
import {
  computePrintSizeMM,
  formatMM,
  type LayoutSettings,
} from "@/lib/print-layout";

interface ImageListProps {
  settings: LayoutSettings;
  autoScaled: Record<string, { wMM: number; hMM: number }>;
}

export function ImageList({ settings, autoScaled }: ImageListProps) {
  const items = usePrintStore((s) => s.items);
  const setCopies = usePrintStore((s) => s.setCopies);
  const remove = usePrintStore((s) => s.remove);
  const clear = usePrintStore((s) => s.clear);

  if (items.length === 0) return null;

  return (
    <section aria-label="Загруженные изображения" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          Изображения
          <Badge variant="secondary" className="tabular-nums">
            {items.length}
          </Badge>
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={clear}
          className="text-muted-foreground hover:text-destructive"
        >
          <Trash2 />
          Очистить
        </Button>
      </div>

      <ul className="nice-scrollbar max-h-[420px] space-y-2 overflow-y-auto pr-1">
        {items.map((item) => (
          <ImageRow
            key={item.id}
            item={item}
            settings={settings}
            scaled={autoScaled[item.id]}
            onCopies={(n) => setCopies(item.id, n)}
            onRemove={() => remove(item.id)}
          />
        ))}
      </ul>
    </section>
  );
}

interface ImageRowProps {
  item: ImageItem;
  settings: LayoutSettings;
  scaled?: { wMM: number; hMM: number };
  onCopies: (n: number) => void;
  onRemove: () => void;
}

function ImageRow({ item, settings, scaled, onCopies, onRemove }: ImageRowProps) {
  const natural = computePrintSizeMM(item.pxW, item.pxH, settings);
  const final = scaled ?? natural;

  const changeCopies = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 3);
    onCopies(digits === "" ? 0 : Number(digits));
  };

  return (
    <li className="flex items-center gap-3 rounded-lg border bg-card p-3 transition-shadow hover:shadow-sm">
      <img
        src={item.previewUrl}
        alt=""
        className="size-14 shrink-0 rounded-md border object-cover"
        draggable={false}
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={item.name}>
          {item.name}
        </p>
        <p
          className="truncate text-xs text-muted-foreground tabular-nums"
          title={`${item.pxW}×${item.pxH} px → ${formatMM(final.wMM)}×${formatMM(final.hMM)} мм`}
        >
          {item.pxW}×{item.pxH} px → {formatMM(final.wMM)}×{formatMM(final.hMM)}{" "}
          мм
        </p>
        {scaled ? (
          <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
            <TriangleAlert className="size-3 shrink-0" />
            Уменьшено — не влезало на лист целиком
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="flex items-center rounded-md border">
          <button
            type="button"
            aria-label="Уменьшить количество копий"
            className="flex size-8 items-center justify-center rounded-l-md transition-colors hover:bg-accent disabled:opacity-40"
            disabled={item.copies <= 0}
            onClick={() => onCopies(item.copies - 1)}
          >
            <Minus className="size-3.5" />
          </button>
          <input
            value={item.copies === 0 ? "" : item.copies}
            onChange={(e) => changeCopies(e.target.value)}
            onBlur={(e) => changeCopies(e.target.value || "1")}
            inputMode="numeric"
            placeholder="0"
            aria-label={`Количество копий: ${item.name}`}
            className="h-8 w-10 border-x bg-transparent text-center text-sm tabular-nums outline-none"
          />
          <button
            type="button"
            aria-label="Увеличить количество копий"
            className="flex size-8 items-center justify-center rounded-r-md transition-colors hover:bg-accent disabled:opacity-40"
            disabled={item.copies >= 999}
            onClick={() => onCopies(item.copies + 1)}
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        <Button
          variant="ghost"
          size="icon"
          aria-label={`Удалить ${item.name}`}
          title="Удалить изображение"
          className="size-8 text-muted-foreground hover:text-destructive"
          onClick={onRemove}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </li>
  );
}
