import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const STORAGE_ROOT = path.resolve(process.cwd(), "storage");
const SAFE_KEY_REGEX = /^[a-zA-Z0-9_-]+\.(webp|pdf)$/;

function resolveSafePath(folder: "receipts" | "documents", key: string): string {
  const baseName = path.basename(key);
  if (!SAFE_KEY_REGEX.test(baseName)) {
    throw new Error("Kunci berkas penyimpanan tidak valid.");
  }
  const folderPath = path.join(STORAGE_ROOT, folder);
  const fullPath = path.join(folderPath, baseName);
  if (!fullPath.startsWith(folderPath + path.sep)) {
    throw new Error("Akses path berkas tidak diizinkan.");
  }
  return fullPath;
}

export async function savePrivateReceiptWebp(buffer: Buffer): Promise<string> {
  const key = `rcp-${randomUUID()}.webp`;
  const folderPath = path.join(STORAGE_ROOT, "receipts");
  await mkdir(folderPath, { recursive: true });
  await writeFile(resolveSafePath("receipts", key), buffer);
  return key;
}

export async function readPrivateReceiptWebp(key: string): Promise<Buffer> {
  return readFile(resolveSafePath("receipts", key));
}

export async function savePrivateDocumentPdf(buffer: Buffer): Promise<string> {
  const key = `doc-${randomUUID()}.pdf`;
  const folderPath = path.join(STORAGE_ROOT, "documents");
  await mkdir(folderPath, { recursive: true });
  await writeFile(resolveSafePath("documents", key), buffer);
  return key;
}

export async function readPrivateDocumentPdf(key: string): Promise<Buffer> {
  return readFile(resolveSafePath("documents", key));
}
