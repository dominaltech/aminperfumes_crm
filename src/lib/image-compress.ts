"use client";

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

/**
 * Fast client-side image optimizer using GPU-accelerated createImageBitmap resize
 * when supported by the browser (cuts 50MP mobile camera photos down quickly).
 */
export async function compressImageToWebP(
  file: File,
  opts: CompressOptions = {}
): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/")) {
    return file;
  }
  if (file.type === "image/svg+xml") {
    return file;
  }

  const maxDim = Math.min(opts.maxWidth ?? 800, opts.maxHeight ?? 800);
  const quality = opts.quality ?? 0.78;

  try {
    let source: CanvasImageSource;
    let targetW = maxDim;
    let targetH = maxDim;

    if (typeof createImageBitmap === "function") {
      try {
        const probe = await createImageBitmap(file);
        const w = probe.width || maxDim;
        const h = probe.height || maxDim;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          targetW = Math.max(1, Math.round(w * ratio));
          targetH = Math.max(1, Math.round(h * ratio));
          probe.close();
          source = await createImageBitmap(file, {
            resizeWidth: targetW,
            resizeHeight: targetH,
            resizeQuality: "medium",
          });
        } else {
          targetW = w;
          targetH = h;
          source = probe;
        }
      } catch {
        const imgUrl = URL.createObjectURL(file);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error("Image decode failed"));
          el.src = imgUrl;
        });
        URL.revokeObjectURL(imgUrl);
        targetW = img.naturalWidth || maxDim;
        targetH = img.naturalHeight || maxDim;
        if (targetW > maxDim || targetH > maxDim) {
          const ratio = Math.min(maxDim / targetW, maxDim / targetH);
          targetW = Math.max(1, Math.round(targetW * ratio));
          targetH = Math.max(1, Math.round(targetH * ratio));
        }
        source = img;
      }
    } else {
      const imgUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image decode failed"));
        el.src = imgUrl;
      });
      URL.revokeObjectURL(imgUrl);
      targetW = img.naturalWidth || maxDim;
      targetH = img.naturalHeight || maxDim;
      if (targetW > maxDim || targetH > maxDim) {
        const ratio = Math.min(maxDim / targetW, maxDim / targetH);
        targetW = Math.max(1, Math.round(targetW * ratio));
        targetH = Math.max(1, Math.round(targetH * ratio));
      }
      source = img;
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(source, 0, 0, targetW, targetH);
    if ("close" in source && typeof source.close === "function") {
      source.close();
    }

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/webp", quality);
    });

    if (!blob || blob.size === 0) return file;
    if (file.type === "image/webp" && blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "product";
    return new File([blob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
