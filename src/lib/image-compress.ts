"use client";

export interface CompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

/**
 * Client-side HTML5 <canvas> WebP compressor.
 * Reduces large camera/gallery photos down to ~20-50 KB crisp WebP
 * before uploading to Supabase Storage (~98-99% size reduction).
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

  const maxWidth = opts.maxWidth ?? 1200;
  const maxHeight = opts.maxHeight ?? 1200;
  const quality = opts.quality ?? 0.82;

  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    let targetW = img.naturalWidth || maxWidth;
    let targetH = img.naturalHeight || maxHeight;

    if (targetW > maxWidth || targetH > maxHeight) {
      const ratio = Math.min(maxWidth / targetW, maxHeight / targetH);
      targetW = Math.max(1, Math.round(targetW * ratio));
      targetH = Math.max(1, Math.round(targetH * ratio));
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, targetW, targetH);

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

