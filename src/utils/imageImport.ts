export interface ProcessedPhoneImage {
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Reads an image file selected from a phone or desktop, applies EXIF orientation,
 * caps extreme camera resolutions (e.g. 48MP) so memory & exports stay fast,
 * and returns a self-contained Data URI + natural dimensions.
 */
export async function processPhoneImageFile(file: File): Promise<ProcessedPhoneImage> {
  const maxDim = 1600;
  const keepAlpha =
    file.type === "image/png" ||
    file.type === "image/webp" ||
    file.type === "image/gif" ||
    /\.(png|webp|gif)$/i.test(file.name);

  // 1. Prefer createImageBitmap with EXIF orientation support on modern mobile & desktop browsers
  if (typeof createImageBitmap !== "undefined") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      } as ImageBitmapOptions);
      try {
        const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
        const outW = Math.max(1, Math.round(bitmap.width * scale));
        const outH = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(bitmap, 0, 0, outW, outH);
          const dataUrl = keepAlpha
            ? canvas.toDataURL("image/png")
            : canvas.toDataURL("image/jpeg", 0.9);
          return { dataUrl, width: outW, height: outH };
        }
      } finally {
        bitmap.close();
      }
    } catch {
      // Fall through to HTMLImageElement loader
    }
  }

  // 2. Fallback via HTMLImageElement + ObjectURL
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const natW = img.naturalWidth || 800;
        const natH = img.naturalHeight || 800;
        const scale = Math.min(1, maxDim / Math.max(natW, natH));
        const outW = Math.max(1, Math.round(natW * scale));
        const outH = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement("canvas");
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, outW, outH);
          const dataUrl = keepAlpha
            ? canvas.toDataURL("image/png")
            : canvas.toDataURL("image/jpeg", 0.9);
          URL.revokeObjectURL(objectUrl);
          resolve({ dataUrl, width: outW, height: outH });
          return;
        }
      } catch {
        // Fallback to FileReader below
      }
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          resolve({
            dataUrl: reader.result,
            width: img.naturalWidth || 800,
            height: img.naturalHeight || 800,
          });
        } else {
          reject(new Error("تعذر قراءة ملف الصورة من الجهاز."));
        }
      };
      reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة من الجهاز."));
      reader.readAsDataURL(file);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("تعذر قراءة ملف الصورة. تأكد من أنه بصيغة PNG أو JPG أو WebP."));
    };
    img.src = objectUrl;
  });
}
