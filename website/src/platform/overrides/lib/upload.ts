import { supabase } from "./supabase";
import { Alert } from "react-native";

// Web version of src/lib/upload.ts. `pickImages` opens the browser's file
// chooser and returns assets in the same shape expo-image-picker does
// (uri/mimeType), plus the underlying File so the upload never needs a
// round trip through the blob URL.
//
// Same rules as the app's services/images/imageUpload.ts: each picked file
// must be a real JPEG/PNG/WebP (checked from its first bytes) of at most
// 5 MB, and every upload is converted to WebP (shrunk only when larger than
// needed: 512px for avatars, 1600px otherwise) and stored as
// `<folder>/<timestamp>-<random>.webp` with Content-Type image/webp.
export type WebImageAsset = {
  uri: string;
  mimeType: string;
  fileName: string;
  width?: number;
  height?: number;
  file: File;
};

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const SUPPORTED_LABEL = "JPEG, PNG or WebP";

export class ImageUploadError extends Error {}

function detectImageFormat(bytes: Uint8Array): "jpeg" | "png" | "webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

// Throws ImageUploadError (with a message fit to show the user) when the
// file is over 5 MB or isn't a real JPEG/PNG/WebP image.
export async function validateImageForUpload(file: Blob): Promise<void> {
  if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
    throw new ImageUploadError("This image is larger than 5 MB. Please choose a smaller image.");
  }
  let head: Uint8Array;
  try {
    head = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  } catch {
    throw new ImageUploadError("Could not read this image. Please try another one.");
  }
  if (!detectImageFormat(head)) {
    throw new ImageUploadError(`This file type isn't supported. Please choose a ${SUPPORTED_LABEL} image.`);
  }
}

export function pickImages(opts: {
  allowsMultipleSelection?: boolean;
  aspect?: [number, number];
  allowsEditing?: boolean;
} = {}): Promise<WebImageAsset[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";
    input.multiple = opts.allowsMultipleSelection ?? false;
    input.style.display = "none";
    let settled = false;
    const finish = (assets: WebImageAsset[]) => {
      if (settled) return;
      settled = true;
      input.remove();
      resolve(assets);
    };
    input.addEventListener("change", async () => {
      const files = Array.from(input.files ?? []);
      const accepted: WebImageAsset[] = [];
      const problems: string[] = [];
      for (const file of files) {
        try {
          await validateImageForUpload(file);
          accepted.push({ uri: URL.createObjectURL(file), mimeType: file.type || "image/jpeg", fileName: file.name, file });
        } catch (err) {
          problems.push(err instanceof ImageUploadError ? err.message : "Could not read this image.");
        }
      }
      if (problems.length > 0) {
        const unique = [...new Set(problems)];
        Alert.alert(
          files.length > 1 ? `${problems.length} image${problems.length === 1 ? "" : "s"} skipped` : "Image not added",
          unique.join("\n")
        );
      }
      finish(accepted);
    });
    input.addEventListener("cancel", () => finish([]));
    document.body.appendChild(input);
    input.click();
  });
}

async function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    // The decoded bitmap stays usable after the URL is released.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

// Never upscales; keeps the aspect ratio; WebP keeps PNG transparency.
async function convertToWebp(blob: Blob, maxDimension: number, quality = 0.82): Promise<Blob> {
  let img: HTMLImageElement;
  try {
    img = await loadImage(blob);
  } catch {
    throw new ImageUploadError("Could not process this image. Please try another one.");
  }
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const scale = w > 0 && h > 0 ? Math.min(1, maxDimension / Math.max(w, h)) : 1;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageUploadError("Could not process this image. Please try another one.");
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const out = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", quality));
  // A browser without WebP encoding hands back PNG; refuse rather than
  // store a mislabelled file.
  if (!out || out.type !== "image/webp") {
    throw new ImageUploadError("Could not process this image. Please try another one.");
  }
  return out;
}

export async function uploadImage(
  asset: { uri: string; mimeType?: string | null; fileName?: string | null; file?: File },
  opts: { bucket: string; pathPrefix: string }
): Promise<{ publicUrl: string; path: string }> {
  const source: Blob = asset.file ?? (await (await fetch(asset.uri)).blob());
  // Checked again here so no caller can skip it.
  await validateImageForUpload(source);
  // Chat photos only live 24 hours, so they are shrunk harder (as in the app).
  const isChatImage = opts.bucket === "chat-images";
  const webp = await convertToWebp(source, opts.bucket === "avatars" ? 512 : isChatImage ? 1080 : 1600, isChatImage ? 0.6 : 0.82);

  const random = Math.random().toString(36).slice(2, 10);
  const path = `${opts.pathPrefix}/${Date.now()}-${random}.webp`;
  const { error } = await supabase.storage.from(opts.bucket).upload(path, webp, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(opts.bucket).getPublicUrl(path);
  return { publicUrl: data.publicUrl, path };
}
