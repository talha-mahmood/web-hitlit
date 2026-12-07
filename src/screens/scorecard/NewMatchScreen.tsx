import { useState, useEffect } from "react";
import { useSportFilterStore } from "../../store/sportFilterStore";
import ScorecardVenueField from "../../components/ScorecardVenueField";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, Pressable, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { BrandButton } from "../../components/BrandForm";
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withSequence, Easing, runOnJS } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useQueryClient } from "@tanstack/react-query";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useAudioPlayer } from "expo-audio";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { useAuthStore } from "../../store/authStore";
import { useSports } from "../../hooks/useSports";
import { useCreateCricketMatch } from "../../hooks/useCricket";
import { friendlyCricketError } from "../../lib/api/cricket";
import { useLinkCricketMatch } from "../../hooks/useTournamentMatches";
import { linkTeamFixtureScorecard } from "../../lib/api/teamChallenges";
import { PillRow } from "../../components/GameFormControls";
import FieldInput from "../../components/FieldInput";
import AddPlayersFromGroupModal from "../../components/AddPlayersFromGroupModal";
import AddPlayersFromFriendsModal from "../../components/AddPlayersFromFriendsModal";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { namesClash, entryCollides, disambiguateRoster, describeRosterIssue, type NamedEntry } from "../../lib/matchNameValidation";
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";
import { SHORT_NAME_MAX_LENGTH } from "../../lib/nameValidation";

// A roster entry typed by hand has no real identity behind it (sourceId:
// null) — two of those with the same name are genuinely indistinguishable,
// so that still blocks. One added via "Add From a Team" carries its real
// squad_members row id, so it can share a display name with a different
// real person without being treated as a duplicate (see matchNameValidation).
type PlayerEntry = NamedEntry;

type Nav = NativeStackNavigationProp<ScorecardStackParamList, "NewMatch">;
type Route = RouteProp<ScorecardStackParamList, "NewMatch">;

const lockedFieldStyle = () => ({ backgroundColor: colors.surfaceOverlay });

const OVERS_PRESETS = ["2", "5", "10", "20", "50"];

function IconBadge({ icon }: { icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View
      className="items-center justify-center rounded-xl"
      style={{ width: 36, height: 36, backgroundColor: colors.primaryLight }}
    >
      <Ionicons name={icon} size={17} color={colors.primaryDark} />
    </View>
  );
}

function CardSection({
  icon,
  title,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  // Brandbook form section: small caps label above the control (no card).
  void icon;
  return (
    <View style={{ marginBottom: 14 }}>
      <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", marginBottom: 7 }}>{title}</Text>
      {children}
    </View>
  );
}

// A real-looking metal coin face: milled gold rim, a brushed inner disc and an
// embossed emblem — a crown for Heads, a star shield for Tails.
const COIN_SIZE = 84;
function CoinFace({ side, size = COIN_SIZE }: { side: "HEADS" | "TAILS"; size?: number }) {
  const rim = Math.round(size * 0.08);
  const inner = size - rim * 2;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}>
      <LinearGradient
        colors={["#FFF3B0", "#E2B93B", "#A47A12", "#E9C44F", "#FFF0A6"]}
        locations={[0, 0.3, 0.55, 0.8, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
      />
      {/* Milled edge — fine radial ticks around the rim. */}
      {Array.from({ length: 48 }).map((_, i) => (
        <View
          key={i}
          style={{
            position: "absolute",
            left: size / 2 - 0.5,
            top: 0,
            width: 1,
            height: size,
            transform: [{ rotate: `${(i * 360) / 48}deg` }],
          }}
        >
          <View style={{ width: 1, height: rim * 0.8, backgroundColor: "rgba(110,78,8,0.45)" }} />
          <View style={{ flex: 1 }} />
          <View style={{ width: 1, height: rim * 0.8, backgroundColor: "rgba(110,78,8,0.45)" }} />
        </View>
      ))}
      <View
        style={{
          position: "absolute",
          left: rim,
          top: rim,
          width: inner,
          height: inner,
          borderRadius: inner / 2,
          overflow: "hidden",
          borderWidth: 1.5,
          borderColor: "rgba(120,86,10,0.55)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <LinearGradient
          colors={["#B8860B", "#F5D468", "#FFE98F", "#D4A62A", "#9C720E"]}
          locations={[0, 0.3, 0.5, 0.72, 1]}
          start={{ x: 1, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={{ position: "absolute", left: 0, top: 0, right: 0, bottom: 0 }}
        />
        <View
          style={{
            position: "absolute",
            left: inner * 0.08,
            top: inner * 0.08,
            width: inner * 0.84,
            height: inner * 0.84,
            borderRadius: inner * 0.42,
            borderWidth: 1,
            borderColor: "rgba(255,248,210,0.65)",
          }}
        />
        {/* Embossed emblem: a light highlight offset behind a dark engraving. */}
        <View>
          <MaterialCommunityIcons
            name={side === "HEADS" ? "crown" : "shield-star"}
            size={inner * 0.46}
            color="rgba(255,250,220,0.8)"
            style={{ position: "absolute", left: -1, top: -1 }}
          />
          <MaterialCommunityIcons name={side === "HEADS" ? "crown" : "shield-star"} size={inner * 0.46} color="#7A5608" />
        </View>
        <Text style={{ fontSize: Math.max(7, inner * 0.13), fontWeight: "900", letterSpacing: 1.2, color: "#7A5608", marginTop: -2 }}>
          {side}
        </Text>
      </View>
    </View>
  );
}

// A coin that spins (rotateY) and hops (translateY) for ~1.4s, picks its own
// 50/50 outcome internally, then reports it once the animation actually
// finishes — the caller never knows the result until the coin visually lands.
function CoinFlip({ onLand }: { onLand: (side: "HEADS" | "TAILS") => void }) {
  const rotation = useSharedValue(0);
  const lift = useSharedValue(0);

  useEffect(() => {
    const landedHeads = Math.random() < 0.5;
    // A few full spins before settling on the face that matches the result —
    // 0deg reads as the front (Heads) face, 180deg as the back (Tails) face.
    const finalDeg = 6 * 360 + (landedHeads ? 0 : 180);
    lift.value = withSequence(
      withTiming(-46, { duration: 560, easing: Easing.out(Easing.quad) }),
      withTiming(0, { duration: 840, easing: Easing.in(Easing.quad) })
    );
    rotation.value = withTiming(finalDeg, { duration: 1400, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(onLand)(landedHeads ? "HEADS" : "TAILS");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Flips about the horizontal axis like a thumb-tossed coin; whichever face
  // points at the viewer is the one drawn (works on both platforms, unlike
  // backfaceVisibility on nested views).
  const coinStyle = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { translateY: lift.value }, { rotateX: `${rotation.value}deg` }],
  }));
  const headsStyle = useAnimatedStyle(() => {
    const d = ((rotation.value % 360) + 360) % 360;
    return { opacity: d < 90 || d >= 270 ? 1 : 0 };
  });
  const tailsStyle = useAnimatedStyle(() => {
    const d = ((rotation.value % 360) + 360) % 360;
    // Drawn upside-down so it reads correctly after the half turn.
    return { opacity: d >= 90 && d < 270 ? 1 : 0, transform: [{ rotateX: "180deg" }] };
  });
  // A soft shadow on the "table" that shrinks while the coin is in the air.
  const shadowStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 + lift.value / 92 }],
    opacity: 0.35 + lift.value / 140,
  }));

  return (
    <View className="items-center justify-center" style={{ height: 150, paddingTop: 30 }}>
      <Animated.View style={[{ width: COIN_SIZE, height: COIN_SIZE }, coinStyle]}>
        <Animated.View style={[{ position: "absolute" }, headsStyle]}>
          <CoinFace side="HEADS" />
        </Animated.View>
        <Animated.View style={[{ position: "absolute" }, tailsStyle]}>
          <CoinFace side="TAILS" />
        </Animated.View>
      </Animated.View>
      <Animated.View
        style={[{ width: COIN_SIZE * 0.8, height: 8, borderRadius: 8, backgroundColor: "#000", marginTop: 6 }, shadowStyle]}
      />
      <Text className="text-muted text-xs mt-3">Flipping...</Text>
    </View>
  );
}

function TeamCard({
  letter,
  players,
  name,
  onNameChange,
  onPlayersChange,
  nameLocked,
  playersLocked,
  otherTeamName,
  otherTeamPlayers,
}: {
  letter: "A" | "B";
  players: PlayerEntry[];
  name: string;
  onNameChange: (v: string) => void;
  onPlayersChange: (players: PlayerEntry[]) => void;
  nameLocked?: boolean;
  playersLocked?: boolean;
  // The sibling team's current name/roster — needed so a name can't be
  // reused across teams, not just within this one.
  otherTeamName: string;
  otherTeamPlayers: PlayerEntry[];
}) {
  const [draft, setDraft] = useState("");
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const addPlayer = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    // Typed by hand, so it has no sourceId — can't be proven different from
    // an existing same-named entry, so any collision here still blocks.
    if (entryCollides({ name: trimmed, sourceId: null }, [...players, ...otherTeamPlayers])) {
      setAddError("Someone with this name is already in the match.");
      return;
    }
    onPlayersChange([...players, { name: trimmed, sourceId: null }]);
    setDraft("");
    setAddError(null);
  };

  const teamNameClash = namesClash(name, otherTeamName);

  return (
    <View className="bg-surface rounded-2xl overflow-hidden mb-4" style={cardShadow}>
      <View
        className="flex-row items-center px-4 py-3"
        style={{ gap: 10, backgroundColor: colors.primaryLight }}
      >
        <GradientFill
          className="items-center justify-center rounded-full"
          style={{ width: 30, height: 30 }}
        >
          <Text className="text-jazba-white font-extrabold text-sm">{letter}</Text>
        </GradientFill>
        <Ionicons name="shirt-outline" size={18} color={colors.primaryDark} />
        <View className="flex-1">
          <Text className="text-ink font-bold text-sm">Team {letter}</Text>
          <Text className="text-muted text-xs">Enter team name and players</Text>
        </View>
        <View
          className="flex-row items-center rounded-full px-2.5 py-1"
          style={{ gap: 4, backgroundColor: colors.surface }}
        >
          <Ionicons name="people" size={12} color={colors.primaryDark} />
          <Text className="text-xs font-bold" style={{ color: colors.primaryDark }}>
            {players.length} player{players.length === 1 ? "" : "s"}
          </Text>
        </View>
      </View>

      <View className="px-4 pt-4 pb-4">
        <Text className="text-ink font-semibold text-sm mb-2">
          Team {letter} Name <Text className="text-red-500">*</Text>
        </Text>
        <FieldInput
          value={name}
          onChangeText={onNameChange}
          placeholder={letter === "A" ? "e.g. Strikers" : "e.g. Warriors"}
          maxLength={40}
          editable={!nameLocked}
          containerStyle={nameLocked ? lockedFieldStyle() : undefined}
          right={
            name.length > 0 && !nameLocked ? (
              <Pressable onPress={() => onNameChange("")} hitSlop={8}>
                <Ionicons name="close" size={18} color={colors.muted} />
              </Pressable>
            ) : undefined
          }
        />
        {teamNameClash && (
          <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
            Team A and Team B can't have the same name.
          </Text>
        )}

        <Text className="text-ink font-semibold text-sm mb-2 mt-4">
          Team {letter} Players <Text className="text-red-500">*</Text>
        </Text>
        {!playersLocked && (
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <View className="flex-1">
            <FieldInput maxLength={SHORT_NAME_MAX_LENGTH}
              value={draft}
              onChangeText={(v) => {
                setDraft(v);
                setAddError(null);
              }}
              placeholder="Add player name"
              onSubmitEditing={addPlayer}
              returnKeyType="done"
              left={<Ionicons name="person-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
            />
          </View>
          <Pressable
            onPress={addPlayer}
            disabled={!draft.trim()}
          >
            {draft.trim() ? (
              <GradientFill className="w-11 h-11 rounded-xl items-center justify-center">
                <Ionicons name="add" size={20} color="white" />
              </GradientFill>
            ) : (
              <View className="w-11 h-11 rounded-xl items-center justify-center bg-gray-200">
                <Ionicons name="add" size={20} color="white" />
              </View>
            )}
          </Pressable>
        </View>
        )}
        {addError && (
          <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
            {addError}
          </Text>
        )}
        {!playersLocked && (
          <>
            <Pressable
              onPress={() => setShowGroupModal(true)}
              className="flex-row items-center justify-center rounded-xl py-2.5 mt-2.5"
              style={{ gap: 6, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed" }}
            >
              <Ionicons name="people-outline" size={16} color={colors.primaryDark} />
              <Text className="text-sm font-semibold" style={{ color: colors.primaryDark }}>
                Add From a Team
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setShowFriendsModal(true)}
              className="flex-row items-center justify-center rounded-xl py-2.5 mt-2"
              style={{ gap: 6, borderWidth: 1, borderColor: colors.border, borderStyle: "dashed" }}
            >
              <Ionicons name="person-add-outline" size={16} color={colors.primaryDark} />
              <Text className="text-sm font-semibold" style={{ color: colors.primaryDark }}>
                Add Friends
              </Text>
            </Pressable>
          </>
        )}
        {playersLocked && players.length < 2 && (
          <Text className="text-xs mt-1" style={{ color: colors.danger }}>
            Cricket needs at least 2 players per team — add more players to this team in the tournament first.
          </Text>
        )}
        {players.length > 0 && (
          <View className="flex-row flex-wrap mt-3" style={{ gap: 8 }}>
            {players.map((p, i) => (
              <View
                key={`${p.name}-${i}`}
                className="flex-row items-center bg-primary-light rounded-full pl-3 pr-2 py-1.5"
                style={{ gap: 6 }}
              >
                <Text className="text-primary text-sm font-medium">{p.name}</Text>
                {!playersLocked && (
                  <Pressable onPress={() => onPlayersChange(players.filter((_, idx) => idx !== i))} hitSlop={6}>
                    <Ionicons name="close-circle" size={16} color={colors.primary} />
                  </Pressable>
                )}
              </View>
            ))}
          </View>
        )}
      </View>

      <AddPlayersFromGroupModal
        sport="cricket"
        visible={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        excludedUserIds={[...players, ...otherTeamPlayers].map((p) => p.sourceId).filter((id): id is string => !!id)}
        onAdd={(picked) => onPlayersChange([...players, ...picked.map((p) => ({ name: p.name, sourceId: p.userId }))])}
      />
      <AddPlayersFromFriendsModal
        visible={showFriendsModal}
        onClose={() => setShowFriendsModal(false)}
        excludedUserIds={[...players, ...otherTeamPlayers].map((p) => p.sourceId).filter((id): id is string => !!id)}
        onAdd={(picked) => onPlayersChange([...players, ...picked.map((p) => ({ name: p.name, sourceId: p.userId }))])}
      />
    </View>
  );
}

export default function NewMatchScreen() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const prefill = params?.prefill;
  const teamFixture = params?.teamFixture;
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const qc = useQueryClient();
  const createMatch = useCreateCricketMatch();
  const linkCricketMatch = useLinkCricketMatch(prefill?.gameId ?? "");

  const [teamAName, setTeamAName] = useState(prefill?.teamAName ?? teamFixture?.teamAName ?? "");
  const [teamBName, setTeamBName] = useState(prefill?.teamBName ?? teamFixture?.teamBName ?? "");
  // Players come pre-filled from the tournament roster and are locked. Each
  // one carries the real tournament member's user_id as its sourceId — two
  // different real people can share a display name without being treated
  // as a duplicate, same as a group pick (see matchNameValidation.ts).
  const [teamAPlayers, setTeamAPlayers] = useState<PlayerEntry[]>(
    (prefill?.teamAPlayers ?? []).map((p) => ({ name: p.name, sourceId: p.userId }))
  );
  const [teamBPlayers, setTeamBPlayers] = useState<PlayerEntry[]>(
    (prefill?.teamBPlayers ?? []).map((p) => ({ name: p.name, sourceId: p.userId }))
  );
  const [oversLimit, setOversLimit] = useState<string | null>(
    teamFixture?.matchFormat === "T10" ? "10" : teamFixture?.matchFormat === "T20" ? "20" : teamFixture?.matchFormat === "ODI" ? "50" : null
  );
  const [format, setFormat] = useState<"T10" | "T20" | "ODI" | "Club" | null>(
    teamFixture && ["T10", "T20", "ODI", "Club"].includes(teamFixture.matchFormat) ? teamFixture.matchFormat as "T10" | "T20" | "ODI" | "Club" : null
  );
  const [tossMode, setTossMode] = useState<"manual" | "auto">("manual");
  const [tossWinner, setTossWinner] = useState<"A" | "B" | null>(null);
  const [tossDecision, setTossDecision] = useState<"BAT" | "BOWL" | null>(null);
  // Auto Toss's own mini flow: Team A calls a side, the coin animates, then
  // whoever called the landed side is the winner (tossWinner above).
  const [tossCallSide, setTossCallSide] = useState<"HEADS" | "TAILS" | null>(null);
  const [tossFlipping, setTossFlipping] = useState(false);
  const [tossResultSide, setTossResultSide] = useState<"HEADS" | "TAILS" | null>(null);
  // Thumb flick → spin → landing clinks, timed to the CoinFlip animation.
  const coinPlayer = useAudioPlayer(require("../../../assets/sounds/coin-toss.wav"));
  // Standard ICC rule by default — off. On means the last batsman keeps
  // playing alone once their team is down to one, instead of the innings
  // ending at totalPlayers-1 wickets.
  const [lastManStand, setLastManStand] = useState<"on" | "off">("off");
  const [venue, setVenue] = useState(prefill?.venue ?? teamFixture?.venue ?? "");

  // A match started from a booked tournament game already knows its sport
  // (Hard Ball/Tape Ball/Outdoor Cricket) — only a standalone "quick
  // scorecard" match needs this picked explicitly, so a player's cricket
  // stats can later be scoped to the right sub-sport instead of lumped
  // together. Outdoor Cricket isn't offered here by design — it's rare
  // enough that only booked games for it carry that sport through.
  const { data: allSports } = useSports();
  const cricketSportOptions = (allSports ?? []).filter((s) =>
    ["hard ball", "tape ball"].includes(s.name.trim().toLowerCase())
  );
  const [cricketSportId, setCricketSportId] = useState<string | null>(null);
  // Starts on the app-wide sport pick (sportFilterStore) when that's Hard
  // Ball or Tape Ball.
  const globalSportId = useSportFilterStore((s) => s.sportId);
  useEffect(() => {
    if (!cricketSportId && globalSportId && cricketSportOptions.some((s) => s.id === globalSportId)) setCricketSportId(globalSportId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globalSportId, allSports]);

  // Surfaced below the Start button when disabled — the first unmet
  // requirement, in the order a host would naturally fill the form, instead
  // of leaving the button silently gray with no explanation.
  const validationReason =
    describeRosterIssue(teamAName, teamBName, teamAPlayers, teamBPlayers, 2) ??
    (!(prefill?.sportId ?? teamFixture?.sportId) && !cricketSportId ? "Pick Hard Ball or Tape Ball." : null) ??
    (!oversLimit || parseInt(oversLimit, 10) <= 0 ? "Set the overs per innings." : null) ??
    (!format ? "Pick a match format." : null) ??
    (!tossWinner ? "Pick who won the toss." : null) ??
    (!tossDecision ? "Pick what they chose — bat or bowl." : null);
  const isValid = !validationReason;

  const handleCreate = () => {
    if (!isValid || !userId || !oversLimit || !format || !tossWinner || !tossDecision) return;
    // Two different real people can share a display name (allowed when
    // they're picked from a group with distinct accounts) — but the match
    // row only stores plain name text, and the scoring engine tracks every
    // stat by that text, so same-named entries need a disambiguating suffix
    // before they're saved or they'd become impossible to tell apart once
    // scoring starts (e.g. picking a non-striker with that name).
    const { teamANames, teamBNames } = disambiguateRoster(teamAPlayers, teamBPlayers);
    createMatch.mutate(
      {
        userId,
        teamAName: teamAName.trim(),
        teamBName: teamBName.trim(),
        teamAPlayers: teamANames,
        teamBPlayers: teamBNames,
        oversLimit: parseInt(oversLimit, 10),
        format,
        tossWinner,
        tossDecision,
        venue: venue.trim() || undefined,
        lastManStand: lastManStand === "on",
        sportId: prefill?.sportId ?? teamFixture?.sportId ?? cricketSportId,
      },
      {
        onSuccess: async ({ matchId, matchDetail }) => {
          // The match we just created, already in hand — seed LiveScoring's
          // own cache with it so it renders instantly instead of a spinner;
          // the database re-fetch that follows (staleTime: 0) just confirms
          // the exact same thing moments later.
          qc.setQueryData(["cricketMatch", matchId], matchDetail);
          try {
            if (prefill) await linkCricketMatch.mutateAsync({ matchId: prefill.tournamentMatchId, cricketMatchId: matchId });
            if (teamFixture) await linkTeamFixtureScorecard(teamFixture.fixtureId, matchId, "cricket_matches");
            navigation.replace("LiveScoring", { matchId });
          } catch (err) {
            Alert.alert("Match created", err instanceof Error ? err.message : "The scorecard was created but could not be linked to its fixture.");
            navigation.replace("LiveScoring", { matchId });
          }
        },
        onError: (err) => Alert.alert("Error", friendlyCricketError(err, "Could not create match.")),
      }
    );
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader className="overflow-hidden" style={{ paddingTop: insets.top + 8, paddingBottom: 11 }}>
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: 220,
            height: 220,
            borderRadius: 110,
            backgroundColor: "rgba(255,90,31,0.35)",
            opacity: 0.5,
            top: -110,
            right: -60,
          }}
        />

        {/* Grass mound — a big circle peeking up from the bottom-right
            corner, cheaper than a real grass silhouette but reads the same
            at this size. */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: 280,
            height: 280,
            borderRadius: 140,
            backgroundColor: "#C2370A",
            bottom: -230,
            right: -70,
          }}
        />

        {/* Stumps: three tan bars with two bails resting on top. */}
        <View pointerEvents="none" style={{ position: "absolute", right: 74, bottom: 8, flexDirection: "row" }}>
          <View style={{ position: "absolute", top: -5, left: 1, width: 15, height: 4, borderRadius: 2, backgroundColor: "#C9A46B" }} />
          <View style={{ position: "absolute", top: -5, left: 15, width: 15, height: 4, borderRadius: 2, backgroundColor: "#C9A46B" }} />
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={{
                width: 7,
                height: 62,
                marginLeft: i === 0 ? 0 : 7,
                borderRadius: 3,
                backgroundColor: "#C9A46B",
              }}
            />
          ))}
        </View>

        {/* Ball, overlapping the stumps at their base. */}
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            right: 34,
            bottom: 14,
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: "#DC2626",
            borderWidth: 1,
            borderColor: "#991B1B",
            overflow: "hidden",
          }}
        >
          <View
            style={{
              position: "absolute",
              top: 15,
              left: -4,
              width: 42,
              height: 1.5,
              backgroundColor: "rgba(255,255,255,0.75)",
              transform: [{ rotate: "-18deg" }],
            }}
          />
        </View>

        <View className="flex-row items-center px-4" style={{ gap: 6 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <View className="flex-1">
            <Text className="text-ink font-black" style={{ fontSize: 23 }}>New Match</Text>
            <Text className="text-muted text-sm mt-0.5">Set up your match details</Text>
          </View>
        </View>
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
        {prefill ? (
          // Team names, players and venue already come from the tournament
          // match and can't be changed here — shown as plain read-only
          // context instead of locked, grayed-out form fields, since
          // there's nothing left for the host to actually fill in for them.
          <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
            <View className="flex-row items-center">
              <Text className="text-ink font-bold text-base flex-1" numberOfLines={1}>{teamAName}</Text>
              <Text className="text-muted text-xs font-bold mx-2">VS</Text>
              <Text className="text-ink font-bold text-base flex-1 text-right" numberOfLines={1}>{teamBName}</Text>
            </View>
            {venue ? (
              <View className="flex-row items-center mt-3 pt-3" style={{ gap: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Ionicons name="location-outline" size={14} color={colors.muted} />
                <Text className="text-muted text-xs flex-1" numberOfLines={1}>{venue}</Text>
              </View>
            ) : null}
          </View>
        ) : (
          <>
            <TeamCard letter="A" name={teamAName} onNameChange={setTeamAName} players={teamAPlayers} onPlayersChange={setTeamAPlayers} otherTeamName={teamBName} otherTeamPlayers={teamBPlayers} />
            <TeamCard letter="B" name={teamBName} onNameChange={setTeamBName} players={teamBPlayers} onPlayersChange={setTeamBPlayers} otherTeamName={teamAName} otherTeamPlayers={teamAPlayers} />

            <CardSection icon="location-outline" title="Venue">
              <ScorecardVenueField
            value={venue}
            onChange={setVenue}
            placeholder="e.g. Karachi Cricket Ground"
          />
            </CardSection>
          </>
        )}

        <CardSection icon="baseball-outline" title="Overs per Innings">
          <PillRow
            options={OVERS_PRESETS.map((n) => ({ label: n, value: n }))}
            value={OVERS_PRESETS.includes(oversLimit ?? "") ? oversLimit : null}
            onChange={setOversLimit}
          />
          <Text className="text-muted text-xs mt-3 mb-2">Or enter a custom number</Text>
          <FieldInput
            value={oversLimit ?? ""}
            onChangeText={(t) => setOversLimit(t.replace(/[^0-9]/g, "").slice(0, 3))}
            placeholder="e.g. 15"
            keyboardType="number-pad"
            maxLength={3}
          />
        </CardSection>

        {!prefill?.sportId && !teamFixture?.sportId && cricketSportOptions.length > 0 && (
          <CardSection icon="baseball-outline" title="Cricket Format">
            <PillRow
              options={cricketSportOptions.map((s) => ({ label: s.name, value: s.id }))}
              value={cricketSportId}
              onChange={setCricketSportId}
            />
          </CardSection>
        )}

        <CardSection icon="trophy-outline" title="Match Format">
          <PillRow
            options={[
              { label: "T10", value: "T10" as const },
              { label: "T20", value: "T20" as const },
              { label: "One Day", value: "ODI" as const },
              { label: "Test", value: "Club" as const },
            ]}
            value={format}
            onChange={setFormat}
          />
        </CardSection>

        <CardSection icon="shuffle-outline" title="Toss Mode">
          <PillRow
            options={[
              { label: "Manual Toss", value: "manual" as const },
              { label: "Auto Toss", value: "auto" as const },
            ]}
            value={tossMode}
            onChange={(mode) => {
              setTossMode(mode);
              // Fresh start either way — Auto Toss now runs through its own
              // call → flip → result flow instead of picking a winner outright.
              setTossWinner(null);
              setTossCallSide(null);
              setTossFlipping(false);
              setTossResultSide(null);
            }}
          />
        </CardSection>

        {tossMode === "manual" ? (
          <View className="flex-row" style={{ gap: 12 }}>
            <View className="flex-1">
              <CardSection icon="trophy-outline" title="Toss Winner">
                <PillRow
                  options={[
                    { label: teamAName.trim() || "Team A", value: "A" as const },
                    { label: teamBName.trim() || "Team B", value: "B" as const },
                  ]}
                  value={tossWinner}
                  onChange={setTossWinner}
                />
              </CardSection>
            </View>
            <View className="flex-1">
              <CardSection icon="albums-outline" title="Toss Decision">
                <PillRow
                  options={[
                    { label: "Bat", value: "BAT" as const },
                    { label: "Bowl", value: "BOWL" as const },
                  ]}
                  value={tossDecision}
                  onChange={setTossDecision}
                />
              </CardSection>
            </View>
          </View>
        ) : (
          <>
            <CardSection icon="disc-outline" title="Coin Toss">
              {tossResultSide ? (
                <View className="items-center">
                  <CoinFace side={tossResultSide} />
                  <Text className="text-ink font-bold text-sm mt-3">
                    {tossResultSide === "HEADS" ? "Heads!" : "Tails!"}
                  </Text>
                  <Text className="text-primary font-semibold text-xs mt-1">
                    {(tossWinner === "A" ? teamAName.trim() || "Team A" : teamBName.trim() || "Team B")} won the toss
                  </Text>
                  <Pressable
                    onPress={() => {
                      setTossCallSide(null);
                      setTossResultSide(null);
                      setTossWinner(null);
                    }}
                    className="flex-row items-center justify-center mt-3"
                    style={{ gap: 6, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border }}
                  >
                    <Ionicons name="shuffle" size={14} color={colors.primary} />
                    <Text className="text-primary font-semibold text-xs">Toss Again</Text>
                  </Pressable>
                </View>
              ) : tossFlipping ? (
                <CoinFlip
                  onLand={(side) => {
                    setTossResultSide(side);
                    setTossFlipping(false);
                    setTossWinner(tossCallSide === side ? "A" : "B");
                  }}
                />
              ) : (
                <View>
                  <Text className="text-muted text-xs mb-2">
                    {teamAName.trim() || "Team A"} calls heads or tails:
                  </Text>
                  <PillRow
                    options={[
                      { label: "Heads", value: "HEADS" as const },
                      { label: "Tails", value: "TAILS" as const },
                    ]}
                    value={tossCallSide}
                    onChange={setTossCallSide}
                  />
                  <Text className="text-muted text-xs mt-2.5">
                    {teamBName.trim() || "Team B"} gets{" "}
                    {tossCallSide === "HEADS" ? "Tails" : tossCallSide === "TAILS" ? "Heads" : "the other side"}.
                  </Text>
                  <Pressable
                    onPress={() => {
                      try {
                        void coinPlayer.seekTo(0).catch(() => undefined);
                        coinPlayer.play();
                      } catch {
                        // Sound is a nicety — never block the toss on it.
                      }
                      setTossFlipping(true);
                    }}
                    disabled={!tossCallSide}
                    className="mt-3"
                    style={tossCallSide ? primaryButtonShadow : undefined}
                  >
                    {tossCallSide ? (
                      <GradientFill className="flex-row items-center justify-center rounded-xl py-3" style={{ gap: 6 }}>
                        <Ionicons name="disc-outline" size={16} color="white" />
                        <Text className="text-jazba-white font-bold text-sm">Flip Coin</Text>
                      </GradientFill>
                    ) : (
                      <View
                        className="flex-row items-center justify-center rounded-xl py-3"
                        style={{ gap: 6, backgroundColor: colors.border }}
                      >
                        <Ionicons name="disc-outline" size={16} color={colors.muted} />
                        <Text className="text-muted font-bold text-sm">Flip Coin</Text>
                      </View>
                    )}
                  </Pressable>
                </View>
              )}
            </CardSection>
            <CardSection icon="albums-outline" title="Toss Decision">
              <PillRow
                options={[
                  { label: "Bat", value: "BAT" as const },
                  { label: "Bowl", value: "BOWL" as const },
                ]}
                value={tossDecision}
                onChange={setTossDecision}
              />
            </CardSection>
          </>
        )}

        <CardSection icon="person-outline" title="Last Man Stand">
          <PillRow
            options={[
              { label: "Last Man Not Play (Standard)", value: "off" as const },
              { label: "Last Man Play", value: "on" as const },
            ]}
            value={lastManStand}
            onChange={setLastManStand}
          />
        </CardSection>

        <BrandButton
          label="Start Match"
          icon="play"
          kind={isValid ? "pri" : "mute"}
          onPress={handleCreate}
          disabled={!isValid}
          loading={createMatch.isPending}
          style={{ marginTop: 8 }}
        />
        {validationReason && (
          <Text className="text-muted text-xs text-center mt-2">{validationReason}</Text>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
