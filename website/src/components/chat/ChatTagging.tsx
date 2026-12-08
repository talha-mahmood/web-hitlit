import { useMemo } from "react";
import { colors } from "@app/constants/theme";
import { useGameDetail } from "@app/hooks/useGames";
import { useTournamentTeams } from "@app/hooks/useTournamentTeams";
import { splitTextWithMentions, type Mention, type MentionCandidate } from "@app/lib/mentionParser";
import { soloAwareTeamName } from "@app/lib/api/tournamentMatches";
import { MCIcon } from "../icons/Icon";

// Someone or some team that can be @tagged in a game chat.
export type TagOption = MentionCandidate & { subtitle: string; avatar: string | null };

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
    return out.filter((o) => !(o.entityType === "player" && o.entityId === userId));
  }, [teams, game, userId]);
}

// The @tag dropdown above the composer: this game's teams and players.
export function TagSuggestions({ options, onSelect }: { options: TagOption[]; onSelect: (option: TagOption) => void }) {
  if (options.length === 0) return null;
  return (
    <div role="listbox" aria-label="Tag a player or team" className="mx-3 mb-2 max-h-[230px] overflow-y-auto rounded-2xl border border-border bg-surface shadow-card">
      {options.map((o, i) => {
        const isTeam = o.entityType === "team";
        const tint = isTeam ? { bg: "#FDF2F8", fg: "#DB2777" } : { bg: colors.infoLight, fg: "#2F5BFF" };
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
            {!isTeam && o.avatar ? (
              <img src={o.avatar} alt="" className="h-[34px] w-[34px] shrink-0 rounded-full object-cover" />
            ) : (
              <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: tint.bg }}>
                <MCIcon name={isTeam ? "shield-account" : "account"} size={18} color={tint.fg} />
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-bold text-ink">{o.displayName}</span>
              <span className="mt-0.5 block truncate text-xs text-muted">{o.subtitle}</span>
            </span>
            <span className="rounded-full px-2 py-1 text-[10px] font-bold" style={{ backgroundColor: tint.bg, color: tint.fg }}>
              {isTeam ? "Team" : "Player"}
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
        segment.type === "mention" ? (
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
