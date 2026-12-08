import { formatCardDateRange, formatCardTimeRange, teamFills, tournamentTeamCounts, type TeamFill } from "../lib/gameCardSummary";
import { View, Text, Pressable } from "react-native";
import { SunsetBackdrop } from "./GradientFill";
import Image from "./images/OptimizedImage";
import { BrandSquadTile, BrandEventTile, BrandGameTile, BrandCourtArt } from "./BrandSportVisual";
import CoverImageBackdrop from "./CoverImageBackdrop";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { colors, cardShadow } from "../constants/theme";
import { getSportIcon } from "../lib/sportIcons";
import { getSportImage } from "../lib/sportImages";
import { formatDistanceKm } from "../lib/distance";
import { dayLabel, timeBadgeColor } from "../lib/badgeColors";
import AvatarStack from "./AvatarStack";
import Bouncy from "./Bouncy";
import type { GameListItem } from "../lib/api/games";
import { hasSquadEnded, type SquadListItem } from "../lib/api/squads";
import type { EventListItem } from "../lib/api/events";

// Brandbook status pill: 30px tall, 10px corners, condensed caps label.
export type PillKind = "pri" | "soft" | "mute" | "line" | "outline";
function pillColors(kind: PillKind) {
  switch (kind) {
    case "pri":
      return { bg: colors.primary, fg: colors.onPrimary, border: "transparent" };
    case "soft":
      return { bg: colors.primaryLight, fg: colors.primaryDark, border: "transparent" };
    case "line":
      return { bg: colors.surfaceRaised, fg: colors.muted, border: colors.border };
    // Blaze-outlined — same look as the Join button on Home's Teams near you card.
    case "outline":
      return { bg: "transparent", fg: colors.primaryDark, border: colors.primary };
    default:
      return { bg: colors.surfaceOverlay, fg: colors.muted, border: "transparent" };
  }
}
// `small`: the half-width Home cards' tighter pill. `tiny`: smaller still —
// the team / club / training camp tile card's Challenge and Join.
export function BrandPill({ label, kind, small, tiny }: { label: string; kind: PillKind; small?: boolean; tiny?: boolean }) {
  const c = pillColors(kind);
  const height = tiny ? 21 : small ? 26 : 30;
  const radius = tiny ? 7 : small ? 9 : 10;
  return (
    <View
      className="items-center justify-center"
      style={{ height, paddingHorizontal: tiny ? 7 : small ? 8 : 11, borderRadius: radius, backgroundColor: c.bg, borderWidth: kind === "line" ? 1 : kind === "outline" ? (tiny ? 1 : 1.5) : 0, borderColor: c.border }}
    >
      {kind === "pri" ? <SunsetBackdrop radius={radius} /> : null}
      <Text
        // Tiny pills sit two to a narrow row — shrink a little rather than cut.
        numberOfLines={tiny ? 1 : undefined}
        adjustsFontSizeToFit={tiny}
        minimumFontScale={0.75}
        style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: tiny ? 11 : small ? 13 : 14.5, letterSpacing: tiny ? 0.4 : small ? 0.6 : 0.8, textTransform: "uppercase", color: c.fg }}
      >
        {label}
      </Text>
    </View>
  );
}

// Shared square sport image tile used on Home and Create Group. Photo tiles
// use the full square canvas so no dark inset frame remains around the image.
export function HomeSportTile({
  name,
  selected,
  width,
  labelWidth,
  onPress,
}: {
  name: string;
  selected: boolean;
  width: number;
  // Optional wider label column (Home) so longer sport names fit.
  labelWidth?: number;
  onPress: () => void;
}) {
  const photo = getSportImage(name);
  const { icon, bg, fg } = getSportIcon(name);

  return (
    <Pressable onPress={onPress} style={{ width: labelWidth ?? width, alignItems: "center" }}>
      <View
        className="items-center justify-center overflow-hidden"
        style={{
          width,
          height: width,
          borderRadius: 16,
          padding: photo ? 7 : 10,
          // Brand sport tile: surface tile, the selected one filled with Blaze.
          backgroundColor: selected ? colors.primary : colors.surface,
          borderWidth: 1,
          borderColor: selected ? colors.primary : colors.border,
          ...(selected
            ? { shadowColor: colors.primary, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.35, shadowRadius: 12, elevation: 6 }
            : cardShadow),
        }}
      >
        {selected ? <SunsetBackdrop radius={16} /> : null}
        {photo ? (
          <Image source={photo} style={{ width: "100%", height: "100%" }} resizeMode="contain" />
        ) : (
          <View
            className="items-center justify-center rounded-full"
            style={{ width: "100%", height: "100%", backgroundColor: bg }}
          >
            <MaterialCommunityIcons name={icon} size={width * 0.42} color={fg} />
          </View>
        )}
      </View>
      <Text
        className={`text-center mt-1.5 ${selected ? "font-extrabold" : "font-semibold"}`}
        style={{ fontSize: 11.5, color: selected ? colors.primaryDark : colors.inkSecondary }}
        numberOfLines={1}
      >
        {name}
      </Text>
    </Pressable>
  );
}

// Wide squad card — icon + name/location on top, member avatars + a status
// pill below. The pill is a plain status label derived from data the list
// already carries (not a separate join action) — the whole card's onPress
// still just opens the squad detail screen, same as before.
export function HomeSquadCard({
  squad,
  currentUserId,
  myGender,
  onPress,
  onChallenge,
  challengePending = false,
  onCancelChallenge,
  onJoin,
}: {
  squad: SquadListItem;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  // Kept for existing callers; the card no longer shows a distance line.
  distanceLabel?: string;
  // Sends the join request straight from the card (same as the Teams/Clubs
  // list's own Join).
  onJoin?: () => void;
  onChallenge?: () => void;
  challengePending?: boolean;
  onCancelChallenge?: () => void;
}) {
  return (
    <SquadTileCard
      compact
      squad={squad}
      currentUserId={currentUserId}
      myGender={myGender}
      onPress={onPress}
      onJoin={onJoin}
      onChallenge={onChallenge}
      challengePending={challengePending}
      onCancelChallenge={onCancelChallenge}
    />
  );
}

// "Teams near you" card — same SquadTileCard as clubs/camps, with Challenge.
export function HomeTeamNearbyCard({
  squad,
  currentUserId,
  myGender,
  onPress,
  onJoin,
  onCancelRequest,
  onChallenge,
  challengePending = false,
  onCancelChallenge,
}: {
  squad: SquadListItem;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  // Kept for existing callers; the card no longer shows a distance line.
  distanceLabel?: string;
  onJoin?: () => void;
  onCancelRequest?: () => void;
  onChallenge?: () => void;
  challengePending?: boolean;
  onCancelChallenge?: () => void;
}) {
  return (
    <SquadTileCard
      compact
      squad={squad}
      currentUserId={currentUserId}
      myGender={myGender}
      onPress={onPress}
      onJoin={onJoin}
      onCancelRequest={onCancelRequest}
      onChallenge={onChallenge}
      challengePending={challengePending}
      onCancelChallenge={onCancelChallenge}
    />
  );
}

// Team / club / training camp card (Home rows and the listing pages):
// picture (the team page's header image) on top, then name, players (teams)
// or members (clubs, camps), location, and a bottom row with a tiny
// Challenge on the left (teams only) and a tiny Join on the right.
export function SquadTileCard({
  squad,
  currentUserId,
  myGender,
  onPress,
  onJoin,
  onCancelRequest,
  onChallenge,
  challengePending = false,
  onCancelChallenge,
  compact = false,
}: {
  squad: SquadListItem;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  onJoin?: () => void;
  // Withdraws the user's own pending join request ("Requested · Cancel").
  onCancelRequest?: () => void;
  onChallenge?: () => void;
  challengePending?: boolean;
  onCancelChallenge?: () => void;
  // Home rows (two cards on screen): smaller, with Challenge / Join as tiny
  // pills in a bottom row instead of beside the title.
  compact?: boolean;
}) {
  const isTeam = squad.group_type === "team";
  const active = squad.squad_members.filter((m) => m.status === "ACTIVE");
  const isFull = !!squad.max_players && active.length >= squad.max_players;
  // Owner-closed via "Block New Join Requests" — treated the same as full.
  const isClosedToJoins = isFull || squad.join_requests_blocked;
  // A training camp past its last day can no longer be joined.
  const hasEnded = hasSquadEnded(squad.start_date, squad.end_date, squad.end_time);
  const isMine = !!currentUserId && squad.squad_owner_id === currentUserId;
  const hasJoined = isMine || squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = squad.squad_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted =
    squad.gender !== "mixed" && (!myGender || myGender !== squad.gender) && !hasJoined && !hasRequested;

  const noun = isTeam ? "player" : "member";
  const count = `${active.length}${squad.max_players ? `/${squad.max_players}` : ""} ${active.length === 1 && !squad.max_players ? noun : `${noun}s`}`;

  const stop = (fn?: () => void) => (event: { stopPropagation: () => void }) => {
    event.stopPropagation();
    fn?.();
  };

  const joinButton = hasJoined ? (
    <BrandPill label="Joined" kind="soft" small={!compact} tiny={compact} />
  ) : hasEnded ? (
    <BrandPill label="Ended" kind="mute" small={!compact} tiny={compact} />
  ) : isClosedToJoins ? (
    <BrandPill label="Full" kind="mute" small={!compact} tiny={compact} />
  ) : isGenderRestricted ? (
    <BrandPill label={squad.gender === "male" ? "Male Only" : "Female Only"} kind="mute" small={!compact} tiny={compact} />
  ) : hasRequested ? (
    onCancelRequest ? (
      <Pressable onPress={stop(onCancelRequest)} accessibilityRole="button" accessibilityLabel={`Cancel request to join ${squad.name}`}>
        <BrandPill label="Requested · Cancel" kind="line" small={!compact} tiny={compact} />
      </Pressable>
    ) : (
      <BrandPill label="Requested" kind="mute" small={!compact} tiny={compact} />
    )
  ) : onJoin ? (
    <Pressable onPress={stop(onJoin)} accessibilityRole="button" accessibilityLabel={`Join ${squad.name}`}>
      <BrandPill label="Join" kind="pri" small={!compact} tiny={compact} />
    </Pressable>
  ) : (
    <BrandPill label="Join" kind="mute" small={!compact} tiny={compact} />
  );

  const challengeButton = !isTeam || !onChallenge ? null : challengePending ? (
    onCancelChallenge ? (
      <Pressable onPress={stop(onCancelChallenge)} accessibilityRole="button" accessibilityLabel={`Cancel challenge to ${squad.name}`}>
        <BrandPill label="Pending · Cancel" kind="line" small={!compact} tiny={compact} />
      </Pressable>
    ) : (
      <BrandPill label="Pending" kind="line" small={!compact} tiny={compact} />
    )
  ) : (
    <Pressable onPress={stop(onChallenge)} accessibilityRole="button" accessibilityLabel={`Challenge ${squad.name}`}>
      <BrandPill label="Challenge" kind="outline" small={!compact} tiny={compact} />
    </Pressable>
  );

  const sportName = squad.sports?.name ?? squad.custom_sport_name ?? null;
  const LOGO = compact ? 50 : 64;
  const cell = { flex: 1, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: colors.border };

  // Same layout as the "Create as a Team" game card (TeamVsGameCard), with
  // one picture: type title + buttons, round picture + name, location,
  // players/members | open to, then the sport.
  return (
    <Bouncy onPress={onPress} style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 22, flex: 1 }} scaleTo={0.98}>
      <View className="border border-border bg-surface" style={{ borderRadius: compact ? 18 : 22, paddingHorizontal: compact ? 10 : 16, paddingTop: compact ? 10 : 14, paddingBottom: compact ? 10 : 12 }}>
        {/* Full-width cards: Challenge / Join top-right (no title). Compact
            Home cards have them in the bottom row instead. */}
        {compact ? null : (
          <View className="flex-row items-center justify-end" style={{ gap: 6, minHeight: 26 }}>
            {challengeButton}
            {joinButton}
          </View>
        )}

        {/* The team page's header image (cover), else its icon, else the
            header's sport artwork — in a round frame. */}
        <View className="items-center" style={{ marginTop: compact ? 0 : 6, gap: 5 }}>
          <View style={{ ...cardShadow, width: LOGO, height: LOGO, borderRadius: LOGO / 2, backgroundColor: colors.surface }}>
            <View style={{ width: LOGO, height: LOGO, borderRadius: LOGO / 2, overflow: "hidden", backgroundColor: colors.surfaceRaised }}>
              {squad.cover_url ? (
                <CoverImageBackdrop uri={squad.cover_url} />
              ) : squad.icon_url ? (
                <Image source={{ uri: squad.icon_url }} resizeMode="cover" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} />
              ) : (
                <BrandCourtArt sport={squad.sports?.name} />
              )}
            </View>
          </View>
          <Text className="font-bold text-center" style={{ color: colors.ink, fontSize: 14, lineHeight: 18 }} numberOfLines={1}>
            {squad.name}
          </Text>
        </View>

        <View style={{ marginTop: 6, paddingBottom: 4, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text className="text-center" style={{ color: colors.ink, fontSize: 11.5, lineHeight: 15, opacity: squad.location ? 1 : 0.7 }} numberOfLines={1}>
            {squad.location || "Location not added"}
          </Text>
        </View>

        <View className="flex-row" style={{ gap: 12, marginTop: 6 }}>
          <View style={cell}>
            <Text className="text-center" style={{ color: colors.ink, fontSize: 11.5, lineHeight: 15 }} numberOfLines={1}>
              {count}
            </Text>
          </View>
          <View style={cell}>
            <Text className="text-center" style={{ color: colors.ink, fontSize: 11.5, lineHeight: 15 }} numberOfLines={1}>
              {sportName ?? "—"}
            </Text>
          </View>
        </View>

        {compact ? (
          <View className="flex-row items-center" style={{ marginTop: 8, gap: 6, minHeight: 21 }}>
            <View style={{ flexShrink: 1 }}>{challengeButton}</View>
            <View style={{ flex: 1 }} />
            <View style={{ flexShrink: 1 }}>{joinButton}</View>
          </View>
        ) : null}
      </View>
    </Bouncy>
  );
}

// Wide event card — same shell as HomeSquadCard, minus the sport photo
// (events aren't tied to a sport) and the max_players capacity (events have
// no capacity field) — a generic calendar icon stands in for the photo.
export function HomeEventCard({
  event,
  currentUserId,
  myGender,
  onPress,
  onJoin,
}: {
  event: EventListItem;
  currentUserId?: string;
  myGender?: string | null;
  onPress: () => void;
  // Same inline join as the Events list — makes "Join" a tappable Blaze button.
  onJoin?: () => void;
}) {
  const active = event.event_members.filter((m) => m.status === "ACTIVE");
  const isClosedToJoins = event.join_requests_blocked;
  const hasJoined = event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  const isGenderRestricted =
    event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;

  const statusLabel = isClosedToJoins
    ? "Closed"
    : isGenderRestricted
      ? event.gender === "male"
        ? "Male Only"
        : "Female Only"
      : hasJoined
        ? "Joined"
        : hasRequested && onJoin
          ? "Requested"
          : "Join";
  const statusKind: PillKind = isClosedToJoins || isGenderRestricted || statusLabel === "Requested" ? "mute" : "soft";
  const canJoinFromCard = !!onJoin && statusLabel === "Join";

  return (
    <Bouncy
      onPress={onPress}
      style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 18, flex: 1 }}
      scaleTo={0.98}
    >
      <View className="border border-border bg-surface" style={{ borderRadius: 18, padding: 12 }}>
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <BrandEventTile id={event.id} imageUrl={event.icon_url} size={38} />
          <View className="flex-1">
            <Text className="text-ink font-bold" style={{ fontSize: 13 }} numberOfLines={1}>
              {event.name}
            </Text>
            <Text className="text-muted" style={{ fontSize: 11, marginTop: 2 }} numberOfLines={1}>
              {active.length} member{active.length !== 1 ? "s" : ""}
            </Text>
          </View>
        </View>
        <View className="flex-row items-center justify-between" style={{ marginTop: 10, gap: 8 }}>
          <AvatarStack
            people={active.map((m) => ({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? null }))}
            size={24}
            fit
          />
          {canJoinFromCard ? (
            <Pressable
              onPress={(e) => { e.stopPropagation(); onJoin?.(); }}
              accessibilityRole="button"
              accessibilityLabel={`Join ${event.name}`}
            >
              <BrandPill label="Join" kind="pri" />
            </Pressable>
          ) : (
            <BrandPill label={statusLabel} kind={statusKind} />
          )}
        </View>
      </View>
    </Bouncy>
  );
}

// The card's count line: "2/4 teams" for a tournament, "4/11 vs 3/11" (each
// team's players) for a team-based game, "3/10 joined" for an older flat-list game.
export function CardCountText({
  game,
  joinedCount,
  tournamentCounts,
  fills,
}: {
  game: GameListItem;
  joinedCount: number;
  tournamentCounts: { joined: number; total: number } | null;
  fills: TeamFill[];
}) {
  // Same size as the labels so both teams fit on one line.
  const big = { fontWeight: "800", fontSize: 11.5 } as const;
  if (tournamentCounts) {
    return (
      <Text className="text-muted font-semibold" style={{ fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
        <Text className="text-ink" style={big}>{tournamentCounts.joined}/{tournamentCounts.total}</Text> teams
      </Text>
    );
  }
  if (fills.length > 0) {
    return (
      <Text className="text-muted font-semibold" style={{ fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
        {fills.map((f, i) => (
          <Text key={f.id}>
            {i > 0 ? "  vs  " : ""}
            <Text className="text-ink" style={big}>{f.joined}/{f.size}</Text>
          </Text>
        ))}
      </Text>
    );
  }
  return (
    <Text className="text-muted font-semibold" style={{ fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
      <Text className="text-ink" style={big}>{joinedCount}/{game.max_players}</Text> joined
    </Text>
  );
}

// Wide single-row card for both games and tournaments — thumbnail, title +
// day badge, location, time, joined avatars, and a status pill. Same as
// HomeSquadCard, the pill is a derived label only; the card's onPress is
// still the only interactive action (navigates to the game/tournament
// detail screen exactly as the compact tile version already did).
export function HomeGameRowCard({
  game,
  distanceKm,
  onPress,
  currentUserId,
  onJoin,
}: {
  game: GameListItem;
  distanceKm: number | null;
  onPress: () => void;
  currentUserId?: string;
  // Games only (not tournaments): shows a tappable Blaze "Join" button
  // while there's still room and the user isn't playing in it yet.
  onJoin?: () => void;
}) {
  const isTournament = game.game_type === "TOURNAMENT";
  // True for real tournaments and for regular games created with the newer
  // team-based join flow (2 teams by default) — false only for old-style
  // regular games that still use the flat game_players join list.
  const isTeamBased = game.number_of_teams != null;
  const directPlayers = game.game_players.filter((p) => p.status === "JOINED");
  // A team-based game/tournament keeps its players on its teams
  // (tournament_team_members), not in game_players — count both, each
  // person once (an app user by id, a host-added player by their row).
  const joined: { avatar: string | null; name: string | null }[] = [];
  const seenUserIds = new Set<string>();
  for (const p of directPlayers) {
    if (p.user_id) {
      if (seenUserIds.has(p.user_id)) continue;
      seenUserIds.add(p.user_id);
    }
    joined.push({ avatar: p.profiles?.avatar ?? null, name: p.profiles?.full_name ?? p.manual_name ?? null });
  }
  if (isTeamBased) {
    for (const team of game.tournament_teams ?? []) {
      if (team.status === "REJECTED") continue;
      for (const m of team.tournament_team_members ?? []) {
        if (m.status !== "JOINED" || m.deleted_at) continue;
        if (m.user_id) {
          if (seenUserIds.has(m.user_id)) continue;
          seenUserIds.add(m.user_id);
        }
        joined.push({ avatar: m.profiles?.avatar ?? null, name: m.profiles?.full_name ?? m.manual_name ?? null });
      }
    }
  }
  // Varies by time of day for every card, tournament or not — a single
  // flat tournament color read as monotone next to the games' own variety.
  const badgeColor = timeBadgeColor(game.start_time);
  const placeName = game.venues?.name ?? game.custom_venue_name ?? "Location TBD";
  const isFull = game.status === "FULL" || (!isTeamBased && joined.length >= game.max_players);
  // Tournaments: teams in out of the total. Team-based games: each team's
  // players out of its team size. Older flat-list games: players joined.
  const tournamentCounts = isTournament ? tournamentTeamCounts(game) : null;
  const fills = isTeamBased && !isTournament ? teamFills(game) : [];
  const dateRange = isTournament ? formatCardDateRange(game.game_date, game.end_date) : null;
  // Games near you "Join" — never on a tournament card.
  const hasJoinedGame =
    !!currentUserId &&
    (directPlayers.some((p) => p.user_id === currentUserId) ||
      (game.tournament_teams ?? []).some(
        (t) =>
          t.status !== "REJECTED" &&
          (t.tournament_team_members ?? []).some((m) => m.user_id === currentUserId && m.status === "JOINED" && !m.deleted_at)
      ));
  const allTeamsFull = fills.length > 0 && fills.every((f) => f.size > 0 && f.joined >= f.size);
  const gameIsFull = isTeamBased ? game.status === "FULL" || allTeamsFull : isFull;
  const showJoinButton = !isTournament && !!onJoin && !hasJoinedGame && !gameIsFull;
  const pill: { label: string; kind: PillKind } = isTournament || !onJoin
    ? { label: isTeamBased ? "View Details" : isFull ? "Full" : "Join", kind: isTeamBased ? "soft" : isFull ? "mute" : "pri" }
    : hasJoinedGame
      ? { label: "Joined", kind: "soft" }
      : gameIsFull
        ? { label: "Full", kind: "mute" }
        : { label: "Join", kind: "pri" };

  return (
    <Bouncy
      onPress={onPress}
      style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 18, marginBottom: 10 }}
      scaleTo={0.98}
    >
      <View className="flex-row items-center border border-border bg-surface" style={{ gap: 12, borderRadius: 18, padding: 12 }}>
        <BrandGameTile id={game.id} sport={game.sports?.name} imageUrl={game.icon_url} size={62} />
        <View className="flex-1">
          <View className="flex-row items-center" style={{ gap: 6 }}>
            <Text className="text-ink font-bold flex-1" style={{ fontSize: 13.5 }} numberOfLines={1}>
              {game.title}
            </Text>
            <View className="items-center justify-center" style={{ height: 20, paddingHorizontal: 7, borderRadius: 6, backgroundColor: badgeColor }}>
              <Text style={{ color: "#FFFFFF", fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 12, textTransform: "uppercase", letterSpacing: 1.1 }}>{dateRange ?? dayLabel(game.game_date)}</Text>
            </View>
          </View>
          <View className="flex-row items-center" style={{ gap: 5, marginTop: 3 }}>
            <Ionicons name="location-outline" size={12} color={colors.muted} />
            <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>
              {placeName}
              {distanceKm !== null ? ` · ${formatDistanceKm(distanceKm)}` : ""}
            </Text>
          </View>
          <View className="flex-row items-center" style={{ gap: 5, marginTop: 3 }}>
            <Ionicons name="time-outline" size={12} color={colors.muted} />
            <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>{formatCardTimeRange(game.start_time, game.end_time)}</Text>
          </View>
          <View className="flex-row items-center justify-between" style={{ marginTop: 8, gap: 8 }}>
            <View className="flex-row items-center flex-1" style={{ gap: 6, minWidth: 0 }}>
              <CardCountText game={game} joinedCount={joined.length} tournamentCounts={tournamentCounts} fills={fills} />
            </View>
            {showJoinButton ? (
              <Pressable
                onPress={(e) => { e.stopPropagation(); onJoin?.(); }}
                accessibilityRole="button"
                accessibilityLabel={`Join ${game.title}`}
              >
                <BrandPill label="Join" kind="pri" />
              </Pressable>
            ) : (
              <BrandPill label={pill.label} kind={pill.kind} />
            )}
          </View>
        </View>
      </View>
    </Bouncy>
  );
}
