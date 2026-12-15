/**
 * Генератор демо-изображений (canvas) — чтобы можно было опробовать сервис
 * без своих файлов. Разные пропорции, чтобы раскладка выглядела наглядно.
 */

export interface DemoSpec {
  label: string;
  w: number;
  h: number;
  from: string;
  to: string;
}

const SPECS: DemoSpec[] = [
  { label: "01", w: 840, h: 1188, from: "#047857", to: "#34d399" },
  { label: "02", w: 1188, h: 840, from: "#b45309", to: "#fbbf24" },
  { label: "03", w: 1000, h: 1000, from: "#be123c", to: "#fb7185" },
  { label: "04", w: 900, h: 600, from: "#0f766e", to: "#5eead4" },
  { label: "05", w: 600, h: 900, from: "#6d28d9", to: "#c4b5fd" },
  { label: "06", w: 1200, h: 675, from: "#a16207", to: "#fde68a" },
];

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/png");
  });
}

/** Рисует один пример и возвращает его как PNG-файл. */
async function makeDemoImage(spec: DemoSpec): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = spec.w;
  canvas.height = spec.h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas недоступен");

  const gradient = ctx.createLinearGradient(0, 0, spec.w, spec.h);
  gradient.addColorStop(0, spec.from);
  gradient.addColorStop(1, spec.to);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, spec.w, spec.h);

  // крупный номер
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const fontSize = Math.round(Math.min(spec.w, spec.h) * 0.42);
  ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
  ctx.fillText(spec.label, spec.w / 2, spec.h / 2);

  // подпись с размером
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  const small = Math.max(16, Math.round(Math.min(spec.w, spec.h) * 0.045));
  ctx.font = `500 ${small}px system-ui, sans-serif`;
  ctx.fillText(
    `пример · ${spec.w}×${spec.h}`,
    spec.w / 2,
    spec.h - Math.max(18, small * 1.4)
  );

  // тонкая рамка
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = Math.max(2, Math.round(Math.min(spec.w, spec.h) * 0.006));
  ctx.strokeRect(0, 0, spec.w, spec.h);

  const blob = await canvasToBlob(canvas);
  if (!blob) throw new Error("не удалось создать пример");
  return new File([blob], `Пример ${spec.label}.png`, { type: "image/png" });
}

/** Возвращает набор демо-файлов. */
export async function generateDemoImages(): Promise<File[]> {
  return Promise.all(SPECS.map(makeDemoImage));
}
