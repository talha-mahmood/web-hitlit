import { supabase } from "../supabase";

// Manual (no-account) players + the Gmail a host can attach to one, so the
// player's stats follow them once they sign in with that Gmail (see
// claim_manual_player_identities in the 20261213120000 migration).

export type ManualMemberKind = "team_member" | "game_player" | "squad_manual";

export type SquadManualMember = { id: string; squad_id: string; manual_name: string; created_at: string };

export async function fetchSquadManualMembers(squadId: string): Promise<SquadManualMember[]> {
  const { data, error } = await supabase
    .from("squad_manual_members")
    .select("id, squad_id, manual_name, created_at")
    .eq("squad_id", squadId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addManualSquadMember(squadId: string, name: string, email?: string | null): Promise<void> {
  const { error } = await supabase.rpc(
    "add_manual_squad_member",
    email ? { p_squad_id: squadId, p_name: name, p_email: email } : { p_squad_id: squadId, p_name: name }
  );
  if (error) throw new Error(error.message);
}

export async function removeManualSquadMember(id: string): Promise<void> {
  const { error } = await supabase.rpc("remove_manual_squad_member", { p_id: id });
  if (error) throw new Error(error.message);
}

// The Gmail this host entered for a manual player (RLS only returns rows
// the signed-in user added themselves), or null if none yet.
export async function fetchManualPlayerEmail(kind: ManualMemberKind, memberId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from("manual_player_identities")
    .select("email")
    .eq("member_kind", kind)
    .eq("member_id", memberId)
    .is("claimed_user_id", null)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error(error.message);
  return data?.[0]?.email ?? null;
}

export async function setManualPlayerEmail(kind: ManualMemberKind, memberId: string, email: string): Promise<void> {
  const { error } = await supabase.rpc("set_manual_player_email", { p_kind: kind, p_member_id: memberId, p_email: email });
  if (error) throw new Error(error.message);
}

// Create New Match: a typed-in player given a Gmail (no member row exists).
export async function recordManualPlayerIdentity(name: string, email: string): Promise<void> {
  const { error } = await supabase.rpc("record_manual_player_identity", { p_name: name, p_email: email });
  if (error) throw new Error(error.message);
}

// Run after sign-in: links any manual rows a host created with this
// account's Gmail. Best-effort — never blocks or breaks app start.
export async function claimManualPlayerIdentities(): Promise<number> {
  try {
    const { data, error } = await supabase.rpc("claim_manual_player_identities");
    if (error) return 0;
    return typeof data === "number" ? data : 0;
  } catch {
    return 0;
  }
}
