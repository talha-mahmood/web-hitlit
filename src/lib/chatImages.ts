import type * as ImagePicker from "expo-image-picker";
import { pickImages, uploadImage } from "./upload";

// Photos shared in game / tournament / team / club / training camp / event
// chats. Each one is shrunk and compressed before upload (see
// uploadOptimizedImage: max 1080px, WebP) and lives in the "chat-images"
// bucket for 24 hours only — a server job then deletes it from storage
// (20261208110000_chat_tag_all_and_images.sql + the cleanup-chat-images
// Edge Function), so the free storage plan never fills up.
export const CHAT_IMAGE_BUCKET = "chat-images";
export const CHAT_IMAGE_LIFETIME_MS = 24 * 60 * 60 * 1000;

export type ChatImageUpload = { url: string; path: string; expiresAt: string };

export async function pickChatImage(): Promise<ImagePicker.ImagePickerAsset | null> {
  const assets = await pickImages();
  return assets[0] ?? null;
}

export async function uploadChatImage(asset: ImagePicker.ImagePickerAsset, userId: string): Promise<ChatImageUpload> {
  const { publicUrl, path } = await uploadImage(asset, { bucket: CHAT_IMAGE_BUCKET, pathPrefix: userId });
  return { url: publicUrl, path, expiresAt: new Date(Date.now() + CHAT_IMAGE_LIFETIME_MS).toISOString() };
}

// A sent photo is gone once its 24 hours are up (or the server already
// removed it and cleared its path).
export function isChatImageExpired(m: { image_url?: string | null; image_path?: string | null; image_expires_at?: string | null }): boolean {
  if (!m.image_url) return false;
  if (m.image_expires_at && new Date(m.image_expires_at).getTime() <= Date.now()) return true;
  return m.image_path === null && !!m.image_expires_at;
}
