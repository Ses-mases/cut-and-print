"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePrintStore, type ImageItem } from "@/lib/print-store";
import type { LayoutSettings } from "@/lib/print-layout";
import { pluralRu } from "@/lib/plural";

interface DownloadPanelProps {
  items: ImageItem[];
  settings: LayoutSettings;
  pagesCount: number;
}

export function DownloadPanel({
  items,
  settings,
  pagesCount,
}: DownloadPanelProps) {
  const [busy, setBusy] = useState(false);
  const disabled = busy || pagesCount === 0 || items.length === 0;

  const handleDownload = async () => {
    const active = items.filter((i) => i.copies > 0);
    if (active.length === 0) {
      toast.error("У всех изображений указано 0 копий");
      return;
    }

    setBusy(true);
    try {
      const form = new FormData();
      form.append("settings", JSON.stringify(settings));
      form.append(
        "meta",
        JSON.stringify(active.map((i) => ({ id: i.id, copies: i.copies })))
      );
      for (const item of active) {
        form.append("files", item.blob, item.id);
      }

      const res = await fetch("/api/pdf", { method: "POST", body: form });
      if (!res.ok) {
        let message = `Ошибка сервера (${res.status})`;
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) message = data.error;
        } catch {
          // не JSON — оставляем стандартное сообщение
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      if (blob.size === 0) throw new Error("Пустой ответ сервера");

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `a4-raskladka-${pagesCount}-listov.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);

      toast.success(
        `PDF готов — ${pagesCount} ${pluralRu(pagesCount, "лист", "листа", "листов")}, ${formatBytes(blob.size)}`
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Не удалось собрать PDF",
        { duration: 6000 }
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        size="lg"
        disabled={disabled}
        onClick={handleDownload}
        className="w-full bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
      >
        {busy ? (
          <>
            <Loader2 className="animate-spin" />
            Собираем PDF…
          </>
        ) : (
          <>
            <FileDown />
            Скачать PDF для печати
          </>
        )}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        {pagesCount > 0
          ? `Будет собрано ${pagesCount} ${pluralRu(pagesCount, "лист", "листа", "листов")} A4`
          : "Добавьте изображения, чтобы собрать PDF"}
      </p>
    </div>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}
