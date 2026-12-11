import { LayerAnimationType, SvgLayer } from "../types/editor";

export interface LayerMotionResult {
  opacityMul: number;
  dx: number;
  dy: number;
  scale: number;
}

export const ANIMATION_OPTIONS: { value: LayerAnimationType; label: string }[] = [
  { value: "none", label: "ثابت (بلا حركة)" },
  { value: "fade-in", label: "ظهور تدريجي" },
  { value: "slide-up", label: "انزلاق للأعلى" },
  { value: "slide-right", label: "انزلاق من اليمين" },
  { value: "scale-pop", label: "تكبير مرن" },
  { value: "float", label: "طفو ناعم مستمر" },
  { value: "pulse", label: "نبض متكرر" },
];

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeOutBack(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(clamped - 1, 3) + c1 * Math.pow(clamped - 1, 2);
}

export function computeLayerMotionAtTime(
  layer: SvgLayer,
  timeSec: number | undefined
): LayerMotionResult {
  if (timeSec === undefined || !layer.animation || layer.animation.type === "none") {
    return { opacityMul: 1, dx: 0, dy: 0, scale: 1 };
  }

  const { type, delay = 0, duration = 0.7 } = layer.animation;
  const safeDuration = Math.max(0.15, duration);
  const localT = timeSec - delay;

  if (type === "fade-in") {
    if (localT <= 0) return { opacityMul: 0, dx: 0, dy: 0, scale: 1 };
    const p = easeOutCubic(localT / safeDuration);
    return { opacityMul: p, dx: 0, dy: 0, scale: 1 };
  }

  if (type === "slide-up") {
    if (localT <= 0) return { opacityMul: 0, dx: 0, dy: 56, scale: 1 };
    const p = easeOutCubic(localT / safeDuration);
    return { opacityMul: Math.min(1, p * 1.25), dx: 0, dy: (1 - p) * 56, scale: 1 };
  }

  if (type === "slide-right") {
    if (localT <= 0) return { opacityMul: 0, dx: 70, dy: 0, scale: 1 };
    const p = easeOutCubic(localT / safeDuration);
    return { opacityMul: Math.min(1, p * 1.25), dx: (1 - p) * 70, dy: 0, scale: 1 };
  }

  if (type === "scale-pop") {
    if (localT <= 0) return { opacityMul: 0, dx: 0, dy: 0, scale: 0.72 };
    const p = easeOutBack(localT / safeDuration);
    return {
      opacityMul: Math.min(1, (localT / safeDuration) * 2),
      dx: 0,
      dy: 0,
      scale: 0.72 + p * 0.28,
    };
  }

  if (type === "float") {
    const entrance = localT <= 0 ? 0 : easeOutCubic(Math.min(1, localT / 0.5));
    const wave = Math.sin((Math.max(0, localT) * Math.PI * 2) / Math.max(1.2, safeDuration));
    return {
      opacityMul: entrance,
      dx: 0,
      dy: wave * 14,
      scale: 1,
    };
  }

  if (type === "pulse") {
    const entrance = localT <= 0 ? 0 : easeOutCubic(Math.min(1, localT / 0.45));
    const wave = Math.sin((Math.max(0, localT) * Math.PI * 2) / Math.max(1.0, safeDuration));
    return {
      opacityMul: entrance,
      dx: 0,
      dy: 0,
      scale: 1 + wave * 0.045,
    };
  }

  return { opacityMul: 1, dx: 0, dy: 0, scale: 1 };
}
