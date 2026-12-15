import { useMemo } from "react";
import { useGameDetail } from "@app/hooks/useGames";
import { useTournamentTeams } from "@app/hooks/useTournamentTeams";
import { splitTextWithMentions, type Mention, type MentionCandidate } from "@app/lib/mentionParser";
import { soloAwareTeamName } from "@app/lib/api/tournamentMatches";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@app/lib/supabase";
import { MCIcon } from "../icons/Icon";
import { PlayerRatingWrap } from "../ui/RatingBadge";

// Someone or some team that can be @tagged in a game chat.
export type TagOption = MentionCandidate & { subtitle: string; avatar: string | null };

// "@all" tags (and notifies) everyone in the chat at once.
function allTagOption(memberCount: number): TagOption {
  return {
    entityType: "all",
    entityId: "all",
    displayName: "all",
    subtitle: `Tag all ${memberCount} member${memberCount === 1 ? "" : "s"} of this chat`,
    avatar: null,
  };
}

const TAG_STYLE: Record<string, { label: string; bg: string; fg: string; icon: string }> = {
  team: { label: "Team", bg: "#FDF2F8", fg: "#DB2777", icon: "shield-account" },
  all: { label: "Everyone", bg: "#FFF3EC", fg: "#C2370A", icon: "account-group" },
  player: { label: "Player", bg: "#EEF2FF", fg: "#2F5BFF", icon: "account" },
};

type ChatMember = { id: string; full_name: string | null; avatar: string | null; role: string };

// Same queries as the app's hooks/useChatMembers.ts (which can't be shared
// as is: it imports native components).
async function fetchChatMembers(kind: "team" | "squad" | "event", id: string): Promise<ChatMember[]> {
  const out = new Map<string, ChatMember>();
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
    add(owner.data?.profiles as ChatMember | null, "Captain");
    (members.data ?? []).forEach((r) => add(r.profiles, r.role === "host" ? "Host" : "Member"));
  } else {
    const [owner, members] = await Promise.all([
      supabase.from("events").select("event_owner_id").eq("id", id).maybeSingle(),
      supabase.from("event_members").select("role, profiles(id, full_name, avatar)").eq("event_id", id).eq("status", "ACTIVE"),
    ]);
    if (owner.error) throw new Error(owner.error.message);
    if (members.error) throw new Error(members.error.message);
    const ownerId = owner.data?.event_owner_id;
    (members.data ?? []).forEach((r) => add(r.profiles, r.profiles?.id === ownerId ? "Host" : r.role === "host" ? "Co-host" : "Member"));
    if (ownerId && !out.has(ownerId)) {
      const { data: p } = await supabase.from("profiles").select("id, full_name, avatar").eq("id", ownerId).maybeSingle();
      add(p, "Host");
    }
  }
  return [...out.values()];
}

// "@all" plus every other member of a team / squad / event chat.
export function useChatTagOptions(kind: "team" | "squad" | "event", id: string, viewerId: string | undefined): TagOption[] {
  const { data } = useQuery({
    queryKey: ["chatMembers", kind, id],
    queryFn: () => fetchChatMembers(kind, id),
    enabled: !!id,
    staleTime: 60_000,
  });
  return useMemo(() => {
    const players: TagOption[] = (data ?? [])
      .filter((m) => m.id !== viewerId && !!m.full_name)
      .map((m) => ({ entityType: "player", entityId: m.id, displayName: m.full_name as string, subtitle: m.role, avatar: m.avatar }));
    return players.length > 0 ? [allTagOption(players.length), ...players] : [];
  }, [data, viewerId]);
}

// Who can be tagged: only people who can actually read this chat (hosts,
// joined players, members of approved teams) and those approved teams —
// same rule as the chat's own access. Port of GameChatScreen's list.
export function useGameTagOptions(gameId: string, userId: string | undefined): TagOption[] {
  const { data: game } = useGameDetail(gameId);
  const { data: teams } = useTournamentTeams(gameId);
  return useMemo<TagOption[]>(() => {
    const out: TagOption[] = [];
    const seenPlayers = new Set<string>();
    const addPlayer = (id: string | null | undefined, name: string | null | undefined, avatar: string | null | undefined, subtitle: string) => {
      if (!id || !name || seenPlayers.has(id)) return;
      seenPlayers.add(id);
      out.push({ entityType: "player", entityId: id, displayName: name, subtitle, avatar: avatar ?? null });
    };
    for (const t of teams ?? []) {
      if (t.status !== "APPROVED") continue;
      const joined = t.tournament_team_members.filter((m) => m.status === "JOINED");
      const name = soloAwareTeamName(t.name, t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name })));
      out.push({
        entityType: "team",
        entityId: t.id,
        displayName: name,
        // A one-player team shows by its player's name, so name the slot too.
        subtitle: `${name === t.name ? "Team" : t.name} · ${joined.length} player${joined.length === 1 ? "" : "s"}`,
        avatar: null,
      });
    }
    for (const t of teams ?? []) {
      if (t.status !== "APPROVED") continue;
      for (const m of t.tournament_team_members) {
        if (m.status !== "JOINED") continue;
        addPlayer(m.user_id, m.profiles?.full_name, m.profiles?.avatar, `Player · ${t.name}`);
      }
    }
    for (const h of game?.hosts ?? []) addPlayer(h.id, h.full_name, h.avatar, "Host");
    for (const p of game?.game_players ?? []) {
      if (p.status !== "JOINED") continue;
      addPlayer(p.user_id, p.profiles?.full_name, p.profiles?.avatar, "Player");
    }
    const others = out.filter((o) => !(o.entityType === "player" && o.entityId === userId));
    const playerCount = others.filter((o) => o.entityType === "player").length;
    return playerCount > 0 ? [allTagOption(playerCount), ...others] : others;
  }, [teams, game, userId]);
}

// The @tag dropdown above the composer: this game's teams and players.
export function TagSuggestions({ options, onSelect }: { options: TagOption[]; onSelect: (option: TagOption) => void }) {
  if (options.length === 0) return null;
  return (
    <div role="listbox" aria-label="Tag a player or team" className="mx-3 mb-2 max-h-[230px] overflow-y-auto rounded-2xl border border-border bg-surface shadow-card">
      {options.map((o, i) => {
        const tint = TAG_STYLE[o.entityType] ?? TAG_STYLE.player;
        const isPlayer = o.entityType === "player";
        return (
          <button
            key={`${o.entityType}:${o.entityId}`}
            type="button"
            role="option"
            aria-selected={false}
            // Keep focus (and the cursor) in the text box.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onSelect(o)}
            className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left hover:bg-gray-50 ${i === 0 ? "" : "border-t border-border"}`}
          >
            <PlayerRatingWrap userId={isPlayer ? o.entityId : null} size={34}>
            {isPlayer && o.avatar ? (
              <img src={o.avatar} alt="" className="h-[34px] w-[34px] shrink-0 rounded-full object-cover" />
            ) : (
              <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: tint.bg }}>
                <MCIcon name={tint.icon} size={18} color={tint.fg} />
              </span>
            )}
            </PlayerRatingWrap>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-ink">{o.entityType === "all" ? "@all" : o.displayName}</span>
              <span className="mt-0.5 block truncate text-xs text-muted">{o.subtitle}</span>
            </span>
            <span className="rounded-full px-2 py-1 text-[10px] font-bold" style={{ backgroundColor: tint.bg, color: tint.fg }}>
              {tint.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// A sent message's text with its @tags in bold — tapping a player opens their
// profile, a team opens that team.
export function TaggedMessageText({ body, mentions, isOwn, onPressMention }: { body: string; mentions: Mention[] | null | undefined; isOwn: boolean; onPressMention: (mention: Mention) => void }) {
  const segments = splitTextWithMentions(body, mentions);
  return (
    <p className={`whitespace-pre-wrap break-words text-sm ${isOwn ? "text-white" : "text-ink"}`}>
      {segments.map((segment, i) =>
        segment.type === "mention" && segment.mention.entityType === "all" ? (
          <span key={i} className={`font-sans-only font-bold ${isOwn ? "text-white" : "text-primary-dark"}`}>
            {segment.text}
          </span>
        ) : segment.type === "mention" ? (
          <button key={i} type="button" onClick={() => onPressMention(segment.mention)} className={`font-sans-only font-bold hover:underline ${isOwn ? "text-white" : "text-primary-dark"}`}>
            {segment.text}
          </button>
        ) : (
          <span key={i}>{segment.text}</span>
        )
      )}
    </p>
  );
}
