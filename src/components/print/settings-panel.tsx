"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { usePrintStore } from "@/lib/print-store";

export function SettingsPanel() {
  const settings = usePrintStore((s) => s.settings);
  const update = usePrintStore((s) => s.updateSettings);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Параметры раскладки</CardTitle>
        <CardDescription>
          Размер изображений и отступы на листе
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="space-y-2">
          <Label htmlFor="size-mode">Печатный размер изображений</Label>
          <Select
            value={settings.mode}
            onValueChange={(v) => update({ mode: v as typeof settings.mode })}
          >
            <SelectTrigger id="size-mode" className="w-full">
              <SelectValue placeholder="Режим" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="height">Единая высота</SelectItem>
              <SelectItem value="width">Единая ширина</SelectItem>
              <SelectItem value="natural">
                Оригинальный размер (300 DPI)
              </SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            {settings.mode === "height" &&
              "Все изображения масштабируются к одной высоте, ширина — по пропорции."}
            {settings.mode === "width" &&
              "Все изображения масштабируются к одной ширине, высота — по пропорции."}
            {settings.mode === "natural" &&
              "Размер как при печати в 300 DPI (пиксели переводятся в миллиметры)."}
          </p>
        </div>

        {settings.mode !== "natural" && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <Label htmlFor="target-size">
                {settings.mode === "height" ? "Высота" : "Ширина"}
              </Label>
              <span className="font-medium tabular-nums">
                {settings.targetMM} мм
              </span>
            </div>
            <Slider
              id="target-size"
              min={15}
              max={150}
              step={1}
              value={[settings.targetMM]}
              onValueChange={([v]) => update({ targetMM: v })}
              aria-label="Целевой размер, мм"
            />
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <Label htmlFor="margin-size">Отступ от краёв листа</Label>
            <span className="font-medium tabular-nums">
              {settings.marginMM} мм
            </span>
          </div>
          <Slider
            id="margin-size"
            min={0}
            max={25}
            step={1}
            value={[settings.marginMM]}
            onValueChange={([v]) => update({ marginMM: v })}
            aria-label="Отступ от краёв листа, мм"
          />
          <p className="text-xs text-muted-foreground">
            Большинству принтеров нужно поле 5–10 мм по краю листа.
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <Label htmlFor="gap-size">Зазор между изображениями</Label>
            <span className="font-medium tabular-nums">
              {new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 })
                .format(settings.gapMM)}{" "}
              мм
            </span>
          </div>
          <Slider
            id="gap-size"
            min={0}
            max={10}
            step={0.5}
            value={[settings.gapMM]}
            onValueChange={([v]) => update({ gapMM: v })}
            aria-label="Зазор между изображениями, мм"
          />
          <p className="text-xs text-muted-foreground">
            0 мм — вплотную друг к другу. Небольшой зазор удобен при резке.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
