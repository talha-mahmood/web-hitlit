import { Platform, Share } from "react-native";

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

// A cricket match's live scoring (Match Centre). Opens LiveScoring in the
// app when installed; without the app, the website sends the visitor to
// /download (see web-hitlit's vercel.json).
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
