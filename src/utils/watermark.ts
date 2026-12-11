import { SvgDocument, WatermarkCorner } from "../types/editor";

export const WATERMARK_LOGO_URL =
  "/assets/aistudio/httpst.metechrawajnews_20260902_125520______b99796f4.png";

// Tight crop bounds around the badge inside the 3200x3200 transparent PNG
export const WATERMARK_CROP = {
  sx: 850,
  sy: 1145,
  sw: 1500,
  sh: 940,
  fullW: 3200,
  fullH: 3200,
} as const;

export const WATERMARK_OPACITY = 0.48;

export function getWatermarkRect(doc: Pick<SvgDocument, "width" | "height" | "watermarkCorner">) {
  const cropAspect = WATERMARK_CROP.sw / WATERMARK_CROP.sh;
  const maxW = Math.min(230, doc.width * 0.19);
  const maxH = doc.height * 0.22;
  const width = Math.round(Math.min(maxW, maxH * cropAspect));
  const height = Math.round(width / cropAspect);
  const padX = Math.round(Math.max(18, doc.width * 0.025));
  const padY = Math.round(Math.max(14, doc.height * 0.025));
  const corner: WatermarkCorner = doc.watermarkCorner ?? "bottom-left";
  const x = corner.endsWith("right") ? doc.width - padX - width : padX;
  const y = corner.startsWith("top") ? padY : doc.height - padY - height;

  return { x, y, width, height, opacity: WATERMARK_OPACITY };
}

let cachedImagePromise: Promise<HTMLImageElement> | null = null;
let cachedCroppedDataUrl: string | null = null;

export function getCachedWatermarkDataUrl(): string | null {
  return cachedCroppedDataUrl;
}

export function loadWatermarkImage(): Promise<HTMLImageElement> {
  if (typeof Image === "undefined") {
    return Promise.reject(new Error("Image API unavailable"));
  }
  if (!cachedImagePromise) {
    cachedImagePromise = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        if (!cachedCroppedDataUrl && typeof document !== "undefined") {
          try {
            const c = document.createElement("canvas");
            c.width = 480;
            c.height = Math.round((480 * WATERMARK_CROP.sh) / WATERMARK_CROP.sw);
            const ctx = c.getContext("2d");
            if (ctx) {
              ctx.drawImage(
                img,
                WATERMARK_CROP.sx,
                WATERMARK_CROP.sy,
                WATERMARK_CROP.sw,
                WATERMARK_CROP.sh,
                0,
                0,
                c.width,
                c.height
              );
              cachedCroppedDataUrl = c.toDataURL("image/png");
            }
          } catch {
            // Fallback to direct URL if canvas tainted
          }
        }
        resolve(img);
      };
      img.onerror = () => {
        cachedImagePromise = null;
        reject(new Error("تعذر تحميل شعار التوقيع المحمي."));
      };
      img.src = WATERMARK_LOGO_URL;
    });
  }
  return cachedImagePromise;
}

export function drawWatermarkOnCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  doc: Pick<SvgDocument, "width" | "height" | "watermarkCorner">,
  outScale = 1
): void {
  const rect = getWatermarkRect(doc);
  ctx.save();
  ctx.scale(outScale, outScale);
  ctx.globalAlpha = rect.opacity;
  ctx.drawImage(
    img,
    WATERMARK_CROP.sx,
    WATERMARK_CROP.sy,
    WATERMARK_CROP.sw,
    WATERMARK_CROP.sh,
    rect.x,
    rect.y,
    rect.width,
    rect.height
  );
  ctx.restore();
}
