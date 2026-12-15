import { supabase } from "../supabase";
import { SHARE_LINK_DOMAIN } from "../shareLinks";

// Permanent public link for a player's profile:
//   https://www.hitlit.pk/player/<name-slug>-<PLAYERID>
// The player ID (profiles.user_code, unique) is what identifies the player;
// the name part is only there to make the link readable, so a link shared
// before a name change still opens the same player.

export function slugifyName(name: string | null | undefined): string {
  return (name ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function buildPlayerShareUrl(fullName: string | null | undefined, userCode: string): string {
  const slug = slugifyName(fullName);
  return `${SHARE_LINK_DOMAIN}/player/${slug ? `${slug}-` : ""}${userCode}`;
}

// "waqas-khan-9BSQAM" → "9BSQAM"; "9BSQAM" → "9BSQAM"; junk → null.
export function playerCodeFromSlug(slug: string): string | null {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    // keep the raw value
  }
  const code = decoded.split("-").pop()?.trim().toUpperCase() ?? "";
  return /^[A-Z0-9]{4,16}$/.test(code) ? code : null;
}

export async function resolvePlayerIdByCode(code: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("user_code", code.toUpperCase())
    .is("deleted_at", null)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}
