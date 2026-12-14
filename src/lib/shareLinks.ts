import { Platform, Share } from "react-native";
import { requireOptionalNativeModule } from "expo";
import * as Sharing from "expo-sharing";

// A real https:// link (Universal Links on iOS, App Links on Android) —
// unlike the app's own playoye:// scheme, this is what lets WhatsApp/SMS/etc
// actually render it as a tappable link, and it opens the app directly on a
// device that has it installed (see app.json's associatedDomains/
// intentFilters, and deep-link-setup/ for the hosting side of this).
//
// www, not the bare apex domain: hitlit.pk redirects to www.hitlit.pk
// (confirmed live), and both iOS's apple-app-site-association fetch and
// Android's Digital Asset Links check must be served directly by the exact
// host declared in associatedDomains/intentFilters — a redirect there makes
// verification fail silently (the link would just open in a browser instead
// of the app). Must stay the same host used in app.json and the
// deep-link-setup/.well-known files.
export const SHARE_LINK_DOMAIN = "https://www.hitlit.pk";

export function buildGameShareUrl(gameId: string): string {
  return `${SHARE_LINK_DOMAIN}/game/${gameId}`;
}

export function buildEventShareUrl(eventId: string): string {
  return `${SHARE_LINK_DOMAIN}/event/${eventId}`;
}

export function buildSquadShareUrl(squadId: string): string {
  return `${SHARE_LINK_DOMAIN}/squad/${squadId}`;
}

// A cricket match's Match Centre (Live Scoring) — opens that match in the
// app (RootNavigator's openSharedLink); in a browser the website takes over.
export function buildMatchShareUrl(cricketMatchId: string): string {
  return `${SHARE_LINK_DOMAIN}/match/${cricketMatchId}`;
}

// Shares `message` with `url` appended — iOS treats `url` as its own share
// item (shown/attached as a real link); Android's Share API has no separate
// url field, so the link has to be part of the message text itself.
export async function shareWithLink(url: string, message?: string): Promise<void> {
  const text = message ? `${message}\n${url}` : url;
  try {
    await Share.share(Platform.OS === "ios" ? { url, message: text } : { message: text });
  } catch {
    // User dismissed the share sheet — nothing to do.
  }
}

type HitLitShareModule = {
  shareImageWithText(fileUrl: string, text: string, dialogTitle: string | null): Promise<void>;
};
// Android-only local module (modules/hitlit-share). Optional so an older
// binary without it still shares the image (just without the link).
const hitLitShare = Platform.OS === "android" ? requireOptionalNativeModule<HitLitShareModule>("HitLitShare") : null;

// Shares an image file (e.g. a captured PNG) together with `message` + `url`
// as its caption, in one share — so the receiver gets the picture AND a
// tappable link back into the app.
//  - iOS: React Native's Share sends the file and the text as two items.
//  - Android: RN's Share can't attach files, so the local HitLitShare module
//    sends one ACTION_SEND with the image + text.
export async function shareImageWithLink(fileUri: string, url: string, message: string, dialogTitle?: string): Promise<void> {
  const text = `${message}\n${url}`;
  if (Platform.OS === "ios") {
    try {
      await Share.share({ url: fileUri, message: text });
    } catch {
      // User dismissed the share sheet — nothing to do.
    }
    return;
  }
  if (hitLitShare) {
    await hitLitShare.shareImageWithText(fileUri, text, dialogTitle ?? null);
    return;
  }
  await Sharing.shareAsync(fileUri, { mimeType: "image/png", dialogTitle });
}
