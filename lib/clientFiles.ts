// Browser-only: checks attachments and shrinks photos before upload (faster on slow mobile data).
import { LIMITS, type AttachmentPayload } from "./types";

export interface PendingFile {
  id: string;
  name: string;
  mediaType: string;
  /** Base64 without the data: prefix. */
  data: string;
  /** Small preview for image chips. */
  previewUrl?: string;
  sizeLabel: string;
}

const MAX_EDGE = 1568; // Larger images are scaled down by the API anyway.

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

async function shrinkImage(file: File): Promise<{ data: string; mediaType: string } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 400 * 1024) return null; // already small
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.85));
    if (!blob || blob.size >= file.size) return null;
    return { data: toBase64(await blob.arrayBuffer()), mediaType: "image/jpeg" };
  } catch {
    return null;
  }
}

/** Returns the prepared file, or a message explaining why it was not accepted. */
export async function prepareFile(file: File): Promise<PendingFile | string> {
  const type = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "");
  if (!(LIMITS.allowedTypes as readonly string[]).includes(type)) {
    return `"${file.name}" was not added. Only images (JPG, PNG, WebP, GIF) and PDF files are supported.`;
  }
  if (file.size > LIMITS.maxFileBytes) {
    return `"${file.name}" is larger than 5 MB. Please attach a smaller file.`;
  }
  const id = Math.random().toString(36).slice(2);
  if (type === "application/pdf") {
    return { id, name: file.name, mediaType: type, data: toBase64(await file.arrayBuffer()), sizeLabel: sizeLabel(file.size) };
  }
  const small = type === "image/gif" ? null : await shrinkImage(file);
  const data = small?.data ?? toBase64(await file.arrayBuffer());
  const mediaType = small?.mediaType ?? type;
  return {
    id,
    name: file.name,
    mediaType,
    data,
    previewUrl: `data:${mediaType};base64,${data}`,
    sizeLabel: sizeLabel((data.length * 3) / 4),
  };
}

export const totalBase64 = (files: PendingFile[]) => files.reduce((n, f) => n + f.data.length, 0);

export const toPayload = (files: PendingFile[]): AttachmentPayload[] =>
  files.map(({ name, mediaType, data }) => ({ name, mediaType, data }));
