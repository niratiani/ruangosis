"use client";

export interface CompressedWebpResult {
  file: File;
  previewUrl: string;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1280;
const TARGET_MAX_BYTES = 240 * 1024; // ~240 KB
const QUALITY_STEPS = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34] as const;

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Berkas gambar tidak dapat dibaca oleh browser."));
    };
    img.src = objectUrl;
  });
}

function canvasToWebpBlob(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Browser gagal mengompresi gambar ke WebP."));
          return;
        }
        resolve(blob);
      },
      "image/webp",
      quality,
    );
  });
}

/**
 * Mengompresi foto struk di sisi browser ke format WebP (~150–250 KB)
 * sebelum dikirim ke server agar hemat kuota pelajar (PRD v2.0 FR-06).
 */
export async function compressImageToWebp(
  sourceFile: File,
): Promise<CompressedWebpResult> {
  if (!sourceFile.type.startsWith("image/")) {
    throw new Error("Berkas wajib berupa gambar (JPG, PNG, atau WebP).");
  }

  const img = await loadImageFromFile(sourceFile);
  let width = img.naturalWidth;
  let height = img.naturalHeight;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas tidak tersedia pada browser ini.");
  }

  // Isi latar putih agar gambar transparan PNG tetap terbaca jelas sebagai struk
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let chosenBlob: Blob | null = null;
  for (const quality of QUALITY_STEPS) {
    const blob = await canvasToWebpBlob(canvas, quality);
    chosenBlob = blob;
    if (blob.size <= TARGET_MAX_BYTES) {
      break;
    }
  }

  if (!chosenBlob) {
    throw new Error("Gagal menghasilkan berkas WebP.");
  }

  // Jika masih di atas 250 KB, kecilkan resolusi satu tahap lagi
  if (chosenBlob.size > TARGET_MAX_BYTES && Math.max(width, height) > 840) {
    const ratio = 840 / Math.max(width, height);
    const smallerWidth = Math.max(1, Math.round(width * ratio));
    const smallerHeight = Math.max(1, Math.round(height * ratio));
    canvas.width = smallerWidth;
    canvas.height = smallerHeight;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, smallerWidth, smallerHeight);
    ctx.drawImage(img, 0, 0, smallerWidth, smallerHeight);
    chosenBlob = await canvasToWebpBlob(canvas, 0.55);
    width = smallerWidth;
    height = smallerHeight;
  }

  const baseName = sourceFile.name.replace(/\.[^.]+$/, "") || "struk";
  const webpFile = new File([chosenBlob], `${baseName}.webp`, {
    type: "image/webp",
  });
  const previewUrl = URL.createObjectURL(chosenBlob);

  return {
    file: webpFile,
    previewUrl,
    originalBytes: sourceFile.size,
    compressedBytes: chosenBlob.size,
    width,
    height,
  };
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
