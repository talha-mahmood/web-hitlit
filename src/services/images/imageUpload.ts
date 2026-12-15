import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { File } from "expo-file-system";
import { supabase } from "../../lib/supabase";

// The one place every image upload in the app goes through (profile
// pictures, team/club/camp/game/tournament/event covers, venue and court
// photos): check the original is a real JPEG/PNG/WebP of at most 5 MB,
// convert it to WebP (resized only when larger than needed), and upload it
// as `<folder>/<timestamp>-<random>.webp` with Content-Type image/webp.

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const SUPPORTED_LABEL = "JPEG, PNG or WebP";

export class ImageUploadError extends Error {}

type ImageSource = {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
};

type UploadImageOptions = ImageSource & {
  width: number;
  height: number;
  bucket: string;
  folder: string;
};

function createImmutableFilename() {
  const random = Math.random().toString(36).slice(2, 10);
  return `${Date.now()}-${random}.webp`;
}

// Detect the real format from the file's first bytes, not its name or the
// picker's mime type (which a renamed file could fake).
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

function originalSize(source: ImageSource): number | null {
  if (typeof source.fileSize === "number" && source.fileSize > 0) return source.fileSize;
  try {
    const size = new File(source.uri).size;
    return typeof size === "number" && size > 0 ? size : null;
  } catch {
    return null;
  }
}

// Throws ImageUploadError (with a message fit to show the user) when the
// picked file is over 5 MB or isn't a real JPEG/PNG/WebP image.
export async function validateImageForUpload(source: ImageSource): Promise<void> {
  const knownSize = originalSize(source);
  if (knownSize !== null && knownSize > MAX_IMAGE_UPLOAD_BYTES) {
    throw new ImageUploadError("This image is larger than 5 MB. Please choose a smaller image.");
  }
  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await (await fetch(source.uri)).arrayBuffer());
  } catch {
    throw new ImageUploadError("Could not read this image. Please try another one.");
  }
  if (bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new ImageUploadError("This image is larger than 5 MB. Please choose a smaller image.");
  }
  if (!detectImageFormat(bytes)) {
    throw new ImageUploadError(`This file type isn't supported. Please choose a ${SUPPORTED_LABEL} image.`);
  }
}

export async function uploadOptimizedImage({
  uri,
  mimeType,
  fileSize,
  width,
  height,
  bucket,
  folder,
}: UploadImageOptions) {
  // Checked again here so no caller can skip it.
  await validateImageForUpload({ uri, mimeType, fileSize });

  // Never upscale; only shrink images bigger than the display needs. The
  // aspect ratio is kept, and WebP keeps PNG transparency.
  // Chat photos are shrunk harder (they only live 24 hours) to keep storage
  // use as small as possible.
  const isChatImage = bucket === "chat-images";
  const maxDimension = bucket === "avatars" ? 512 : isChatImage ? 1080 : 1600;
  let rendered;
  try {
    const context = ImageManipulator.manipulate(uri);
    const scale = width > 0 && height > 0 ? Math.min(1, maxDimension / Math.max(width, height)) : 1;
    if (scale < 1) context.resize({ width: Math.round(width * scale), height: Math.round(height * scale) });
    const image = await context.renderAsync();
    rendered = await image.saveAsync({ format: SaveFormat.WEBP, compress: isChatImage ? 0.6 : 0.82 });
  } catch {
    throw new ImageUploadError("Could not process this image. Please try another one.");
  }

  const path = `${folder}/${createImmutableFilename()}`;
  const arrayBuffer = await (await fetch(rendered.uri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, arrayBuffer, {
    contentType: "image/webp",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return {
    path,
    publicUrl: data.publicUrl,
    width: rendered.width,
    height: rendered.height,
    size: arrayBuffer.byteLength,
  };
}
