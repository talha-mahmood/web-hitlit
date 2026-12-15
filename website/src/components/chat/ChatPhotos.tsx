import { useEffect } from "react";
import { createPortal } from "react-dom";
import { colors } from "@app/constants/theme";
import { isChatImageExpired } from "@app/lib/chatImages";
import { Ionicon } from "../icons/Icon";

type PhotoFields = { image_url?: string | null; image_path?: string | null; image_expires_at?: string | null };

// Text for a reply quote / preview of a message that may be just a photo.
export function messagePreviewText(m: { message: string; image_url?: string | null }): string {
  if (m.message.trim()) return m.message;
  return m.image_url ? "📷 Photo" : "";
}

// A sent photo inside a bubble; "Photo expired" once its 24 hours are up.
export function ChatMessagePhoto({ message, isOwn, onOpen }: { message: PhotoFields; isOwn: boolean; onOpen: (uri: string) => void }) {
  const uri = message.image_url;
  if (!uri) return null;
  if (isChatImageExpired(message)) {
    return (
      <div className={`mb-1 flex items-center gap-1.5 rounded-[10px] px-2.5 py-2 ${isOwn ? "bg-black/10" : "bg-gray-200"}`}>
        <Ionicon name="image-outline" size={15} color={isOwn ? colors.onPrimary : colors.muted} />
        <span className={`text-[12.5px] italic ${isOwn ? "text-on-primary" : "text-muted"}`}>Photo expired</span>
      </div>
    );
  }
  return (
    <button type="button" onClick={() => onOpen(uri)} aria-label="Open photo" className="mb-1 block">
      <img src={uri} alt="Shared in chat" loading="lazy" className="h-[220px] w-[220px] max-w-full rounded-xl bg-gray-200 object-cover" />
    </button>
  );
}

export function ChatImageViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  useEffect(() => {
    if (!uri) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [uri, onClose]);
  if (!uri) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Photo" onClick={onClose} className="fixed inset-0 z-[200] flex items-center justify-center bg-[#05050A]/95 p-4">
      <img src={uri} alt="Shared in chat" onClick={(e) => e.stopPropagation()} className="max-h-[85vh] max-w-full object-contain" />
      <button type="button" autoFocus onClick={onClose} aria-label="Close" className="absolute right-4 top-4 flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-white/[0.14]">
        <Ionicon name="close" size={20} color="#FFFFFF" />
      </button>
    </div>,
    document.body
  );
}
