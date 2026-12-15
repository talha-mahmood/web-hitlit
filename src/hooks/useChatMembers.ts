import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";
import { allTagOption, type ChatTagOption } from "../components/ChatExtras";

type Member = { id: string; full_name: string | null; avatar: string | null; role: string };

// Everyone who can read a team / club / training camp / event chat — the
// people its "@" tag list offers (plus "@all").
async function fetchChatMembers(kind: "team" | "squad" | "event", id: string): Promise<Member[]> {
  const out = new Map<string, Member>();
  const add = (p: { id: string; full_name: string | null; avatar: string | null } | null | undefined, role: string) => {
    if (p?.id && !out.has(p.id)) out.set(p.id, { id: p.id, full_name: p.full_name, avatar: p.avatar, role });
  };
  if (kind === "team") {
    const { data, error } = await supabase
      .from("tournament_team_members")
      .select("profiles(id, full_name, avatar)")
      .eq("team_id", id)
      .eq("status", "JOINED")
      .is("deleted_at", null);
    if (error) throw new Error(error.message);
    (data ?? []).forEach((r) => add(r.profiles, "Player"));
  } else if (kind === "squad") {
    const [owner, members] = await Promise.all([
      supabase.from("squads").select("profiles!squads_squad_owner_id_fkey(id, full_name, avatar)").eq("id", id).maybeSingle(),
      supabase.from("squad_members").select("role, profiles(id, full_name, avatar)").eq("squad_id", id).eq("status", "ACTIVE"),
    ]);
    if (owner.error) throw new Error(owner.error.message);
    if (members.error) throw new Error(members.error.message);
    add(owner.data?.profiles as Member | null, "Captain");
    (members.data ?? []).forEach((r) => add(r.profiles, r.role === "host" ? "Host" : "Member"));
  } else {
    const [owner, members] = await Promise.all([
      supabase.from("events").select("event_owner_id").eq("id", id).maybeSingle(),
      supabase.from("event_members").select("role, profiles(id, full_name, avatar)").eq("event_id", id).eq("status", "ACTIVE"),
    ]);
    if (owner.error) throw new Error(owner.error.message);
    if (members.error) throw new Error(members.error.message);
    (members.data ?? []).forEach((r) => add(r.profiles, r.profiles?.id === owner.data?.event_owner_id ? "Host" : r.role === "host" ? "Co-host" : "Member"));
    if (owner.data?.event_owner_id && !out.has(owner.data.event_owner_id)) {
      const { data: p } = await supabase.from("profiles").select("id, full_name, avatar").eq("id", owner.data.event_owner_id).maybeSingle();
      add(p, "Host");
    }
  }
  return [...out.values()];
}

// "@all" + every other member, for the chat's tag dropdown.
export function useChatTagOptions(kind: "team" | "squad" | "event", id: string | undefined, viewerId: string | undefined): ChatTagOption[] {
  const { data } = useQuery({
    queryKey: ["chatMembers", kind, id],
    queryFn: () => fetchChatMembers(kind, id as string),
    enabled: !!id,
    staleTime: 60_000,
  });
  return useMemo(() => {
    const others = (data ?? []).filter((m) => m.id !== viewerId && !!m.full_name);
    const players: ChatTagOption[] = others.map((m) => ({
      entityType: "player",
      entityId: m.id,
      displayName: m.full_name as string,
      subtitle: m.role,
      avatar: m.avatar,
    }));
    return players.length > 0 ? [allTagOption(players.length), ...players] : [];
  }, [data, viewerId]);
}
