"use client";

import * as React from "react";
import { useRef, useState } from "react";
import { ImagePlus, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface UploadZoneProps {
  onFiles: (files: File[]) => void;
  onDemo: () => void;
  busy: boolean;
}

export function UploadZone({ onFiles, onDemo, busy }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (busy) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    if (files.length) onFiles(files);
  };

  return (
    <section
      aria-label="Загрузка изображений"
      className="space-y-3"
      onDragEnter={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          dragging
            ? "border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30"
            : "border-border hover:border-emerald-500/60 hover:bg-accent/40",
          busy && "cursor-wait opacity-70"
        )}
      >
        {busy ? (
          <Loader2 className="size-8 animate-spin text-emerald-600" />
        ) : (
          <ImagePlus className="size-8 text-emerald-600" />
        )}
        <span className="space-y-1">
          <span className="block text-sm font-medium">
            Перетащите изображения сюда
          </span>
          <span className="block text-xs text-muted-foreground">
            или нажмите, чтобы выбрать файлы на компьютере
          </span>
          <span className="block text-xs text-muted-foreground">
            PNG, JPG, WebP, GIF, SVG · до 200 файлов · вставка из буфера (Ctrl+V)
          </span>
        </span>
      </button>

      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Для каждого изображения укажите число копий
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={onDemo}
          disabled={busy}
          title="Добавить демонстрационные изображения"
        >
          <Sparkles />
          Примеры
        </Button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
    </section>
  );
}
