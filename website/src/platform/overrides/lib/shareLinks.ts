// Web version of src/lib/shareLinks.ts: same link formats; sharing uses the
// browser's share sheet, or copies the link where there is none.
import { downloadBlob } from "@/lib/download";
import { showCustomAlert } from "@app/lib/alertStore";

export const SHARE_LINK_DOMAIN = "https://www.hitlit.pk";

export const buildGameShareUrl = (gameId: string): string => `${SHARE_LINK_DOMAIN}/game/${gameId}`;
export const buildEventShareUrl = (eventId: string): string => `${SHARE_LINK_DOMAIN}/event/${eventId}`;
export const buildSquadShareUrl = (squadId: string): string => `${SHARE_LINK_DOMAIN}/squad/${squadId}`;
export const buildMatchShareUrl = (cricketMatchId: string): string => `${SHARE_LINK_DOMAIN}/match/${cricketMatchId}`;

const isDismissed = (err: unknown) => err instanceof DOMException && err.name === "AbortError";

export async function copyLink(url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url);
    showCustomAlert("Link copied", "The link has been copied to your clipboard.");
  } catch {
    showCustomAlert("Share link", url);
  }
}

export async function shareWithLink(url: string, message?: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ text: message, url });
      return;
    } catch (err) {
      if (isDismissed(err)) return;
    }
  }
  await copyLink(url);
}

// Shares a captured picture with the link as its caption. Browsers that can't
// share files download the picture and copy the link instead.
export async function shareImageWithLink(fileUri: string, url: string, message: string, filename = "hitlit.png"): Promise<void> {
  const blob = await (await fetch(fileUri)).blob();
  const file = new File([blob], filename, { type: blob.type || "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${message}\n${url}` });
      return;
    } catch (err) {
      if (isDismissed(err)) return;
    }
  }
  downloadBlob(blob, filename);
  await navigator.clipboard?.writeText(`${message}\n${url}`).catch(() => {});
  showCustomAlert("Picture saved", "The picture was downloaded and the link copied, so you can paste it alongside.");
}
