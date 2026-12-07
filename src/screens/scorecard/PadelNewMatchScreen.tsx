import { useState } from "react";
import ScorecardVenueField from "../../components/ScorecardVenueField";
import { View, Text, Pressable, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { BrandButton } from "../../components/BrandForm";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { useAuthStore } from "../../store/authStore";
import { useCreatePadelMatch } from "../../hooks/usePadel";
import { friendlyPadelError } from "../../lib/api/padel";
import { useLinkScorecardMatch } from "../../hooks/useTournamentMatches";
import { linkTeamFixtureScorecard } from "../../lib/api/teamChallenges";
import { PillRow } from "../../components/GameFormControls";
import FieldInput from "../../components/FieldInput";
import AddPlayersFromGroupModal from "../../components/AddPlayersFromGroupModal";
import AddPlayersFromFriendsModal from "../../components/AddPlayersFromFriendsModal";
import { namesClash, entryCollides, hasBlockingDuplicateNames, disambiguateRoster, type NamedEntry } from "../../lib/matchNameValidation";
import type { MatchFormat, DeuceType, Team } from "../../lib/padelScoring";

type PlayMode = "SINGLES" | "DOUBLES";
// See NewMatchScreen.tsx (cricket) for why this carries a sourceId.
type PlayerEntry = NamedEntry;
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";
import SportNewMatchHeader from "../../components/SportNewMatchHeader";
import GradientFill from "../../components/GradientFill";

type Nav = NativeStackNavigationProp<ScorecardStackParamList, "PadelNewMatch">;
type Route = RouteProp<ScorecardStackParamList, "PadelNewMatch">;

const lockedFieldStyle = () => ({ backgroundColor: colors.surfaceOverlay });

const FORMAT_OPTIONS: { label: string; value: MatchFormat }[] = [
  { label: "Best of 1 Set", value: "BEST_OF_1" },
  { label: "Best of 3 Sets", value: "BEST_OF_3" },
  { label: "Best of 3 + Match Tiebreak", value: "BEST_OF_3_MATCH_TIEBREAK" },
];

const FORMAT_INFO: Record<MatchFormat, string> = {
  BEST_OF_1: "A single set decides the match.",
  BEST_OF_3: "First pair to win 2 full sets wins the match.",
  BEST_OF_3_MATCH_TIEBREAK:
    "First to win 2 sets wins. If it's 1-1, the decider is a single 10-point Match Tiebreak (win by 2) instead of a third set — the FIP Beyond format.",
};

const DEUCE_OPTIONS: { label: string; value: DeuceType }[] = [
  { label: "Advantage", value: "ADVANTAGE" },
  { label: "Golden Point", value: "GOLDEN_POINT" },
  { label: "Star Point", value: "STAR_POINT" },
];

const GAMES_PER_SET_PRESETS = ["3", "4", "6"];
const STANDARD_GAMES_PER_SET = 6;

const PLAY_MODE_OPTIONS: { label: string; value: PlayMode }[] = [
  { label: "Singles", value: "SINGLES" },
  { label: "Doubles", value: "DOUBLES" },
];

const DEUCE_INFO: Record<DeuceType, string> = {
  ADVANTAGE: "Traditional scoring — at 40-40, a pair must win two points in a row to take the game.",
  GOLDEN_POINT: "At 40-40, the very next point wins the game outright — no advantage.",
  STAR_POINT:
    "2026 FIP rule — at 40-40, two rounds of Deuce/Advantage are played; a third deuce becomes a single decisive Star Point.",
};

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

function InfoBox({ text }: { text: string }) {
  return (
    <View className="flex-row" style={{ gap: 9, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 13, backgroundColor: colors.primaryLight, marginTop: 10 }}>
      <Ionicons name="information-circle-outline" size={16} color={colors.primaryDark} />
      <Text className="font-semibold flex-1" style={{ fontSize: 11.5, lineHeight: 16, color: colors.primaryDark }}>
        {text}
      </Text>
    </View>
  );
}

function TeamCard({
  letter,
  name,
  onNameChange,
  playMode,
  players,
  onPlayersChange,
  locked,
  otherTeamName,
  otherTeamPlayers,
}: {
  letter: "A" | "B";
  name: string;
  onNameChange: (v: string) => void;
  playMode: PlayMode;
  players: [PlayerEntry, PlayerEntry];
  onPlayersChange: (players: [PlayerEntry, PlayerEntry]) => void;
  locked?: boolean;
  // The sibling team's current name/roster — a name can't be reused across
  // teams, not just within this one.
  otherTeamName: string;
  otherTeamPlayers: [PlayerEntry, PlayerEntry];
}) {
  const isDoubles = playMode === "DOUBLES";
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showFriendsModal, setShowFriendsModal] = useState(false);
  const emptySlotCount = players.filter((p) => !p.name.trim()).length;
  const teamNameClash = namesClash(name, otherTeamName);
  const slot0Duplicate = isDoubles && !!players[0].name.trim() && entryCollides(players[0], [players[1], ...otherTeamPlayers]);
  const slot1Duplicate = isDoubles && !!players[1].name.trim() && entryCollides(players[1], [players[0], ...otherTeamPlayers]);

  const handleAddFromGroup = (picked: { userId: string; name: string }[]) => {
    const next: [PlayerEntry, PlayerEntry] = [...players];
    let i = 0;
    for (let slot = 0; slot < 2 && i < picked.length; slot++) {
      if (!next[slot].name.trim()) {
        next[slot] = { name: picked[i].name, sourceId: picked[i].userId };
        i++;
      }
    }
    onPlayersChange(next);
  };

  return (
    <View className="bg-surface rounded-2xl overflow-hidden mb-4" style={cardShadow}>
      <View className="flex-row items-center px-4 py-3" style={{ gap: 10, backgroundColor: colors.primaryLight }}>
        <GradientFill className="items-center justify-center rounded-full" style={{ width: 30, height: 30 }}>
          <Text className="text-jazba-white font-extrabold text-sm">{letter}</Text>
        </GradientFill>
        <Text className="text-ink font-bold text-sm flex-1">{isDoubles ? `Team ${letter}` : `Player ${letter}`}</Text>
      </View>

      <View className="px-4 pt-4 pb-4">
        <Text className="text-ink font-semibold text-sm mb-2">
          {isDoubles ? `Team ${letter} Name` : `Player ${letter} Name`} <Text className="text-red-500">*</Text>
        </Text>
        <FieldInput
          value={name}
          onChangeText={onNameChange}
          placeholder={letter === "A" ? "e.g. Smashers" : "e.g. Net Ninjas"}
          maxLength={40}
          editable={!locked}
          containerStyle={locked ? lockedFieldStyle() : undefined}
        />
        {teamNameClash && (
          <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
            {isDoubles ? "Team A and Team B can't have the same name." : "Player A and Player B can't have the same name."}
          </Text>
        )}
        {!isDoubles && !locked && (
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

        {isDoubles && (
          <>
            <Text className="text-ink font-semibold text-sm mb-2 mt-4">
              Player 1 <Text className="text-red-500">*</Text>
            </Text>
            <FieldInput
              value={players[0].name}
              onChangeText={(v) => onPlayersChange([{ name: v, sourceId: null }, players[1]])}
              placeholder="e.g. Alex"
              maxLength={40}
              editable={!locked}
              containerStyle={locked ? lockedFieldStyle() : undefined}
              left={<Ionicons name="person-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
            />
            {slot0Duplicate && (
              <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
                Someone with this name is already in the match.
              </Text>
            )}

            <Text className="text-ink font-semibold text-sm mb-2 mt-4">
              Player 2 <Text className="text-red-500">*</Text>
            </Text>
            <FieldInput
              value={players[1].name}
              onChangeText={(v) => onPlayersChange([players[0], { name: v, sourceId: null }])}
              placeholder="e.g. Sam"
              maxLength={40}
              editable={!locked}
              containerStyle={locked ? lockedFieldStyle() : undefined}
              left={<Ionicons name="person-outline" size={17} color={colors.muted} style={{ marginRight: 8 }} />}
            />
            {slot1Duplicate && (
              <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
                Someone with this name is already in the match.
              </Text>
            )}
            {!locked && emptySlotCount > 0 && (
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
          </>
        )}
      </View>

      <AddPlayersFromGroupModal
        sport="padel"
        visible={showGroupModal}
        onClose={() => setShowGroupModal(false)}
        excludedUserIds={isDoubles ? [...players, ...otherTeamPlayers].map((p) => p.sourceId).filter((id): id is string => !!id) : []}
        maxSelect={isDoubles ? emptySlotCount : 1}
        onAdd={(picked) => (isDoubles ? handleAddFromGroup(picked) : onNameChange(picked[0].name))}
      />
      <AddPlayersFromFriendsModal
        visible={showFriendsModal}
        onClose={() => setShowFriendsModal(false)}
        excludedUserIds={isDoubles ? [...players, ...otherTeamPlayers].map((p) => p.sourceId).filter((id): id is string => !!id) : []}
        maxSelect={isDoubles ? emptySlotCount : 1}
        onAdd={(picked) => (isDoubles ? handleAddFromGroup(picked) : onNameChange(picked[0].name))}
      />
    </View>
  );
}

export default function PadelNewMatchScreen() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const prefill = params?.prefill;
  const teamFixture = params?.teamFixture;
  const userId = useAuthStore((s) => s.session?.user.id);
  const createMatch = useCreatePadelMatch();
  const linkScorecardMatch = useLinkScorecardMatch(prefill?.gameId ?? "");

  // When prefilled, team/player fields are locked to the tournament
  // roster — so Doubles can only be offered as a choice if that roster
  // actually has 2 real players per side. Otherwise there'd be no way to
  // fill the (locked, blank) second player slot Doubles requires.
  const canOfferDoubles = !prefill || (prefill.teamAPlayers.length >= 2 && prefill.teamBPlayers.length >= 2);
  const playModeOptions = canOfferDoubles ? PLAY_MODE_OPTIONS : PLAY_MODE_OPTIONS.filter((o) => o.value !== "DOUBLES");
  const [playMode, setPlayMode] = useState<PlayMode | null>(teamFixture?.matchFormat === "SINGLES" ? "SINGLES" : teamFixture?.matchFormat === "DOUBLES" ? "DOUBLES" : canOfferDoubles ? "DOUBLES" : "SINGLES");
  const [teamAName, setTeamAName] = useState(prefill?.teamAName ?? teamFixture?.teamAName ?? "");
  const [teamBName, setTeamBName] = useState(prefill?.teamBName ?? teamFixture?.teamBName ?? "");
  const [teamAPlayers, setTeamAPlayers] = useState<[PlayerEntry, PlayerEntry]>([
    { name: prefill?.teamAPlayers[0]?.name ?? "", sourceId: prefill?.teamAPlayers[0]?.userId ?? null },
    { name: prefill?.teamAPlayers[1]?.name ?? "", sourceId: prefill?.teamAPlayers[1]?.userId ?? null },
  ]);
  const [teamBPlayers, setTeamBPlayers] = useState<[PlayerEntry, PlayerEntry]>([
    { name: prefill?.teamBPlayers[0]?.name ?? "", sourceId: prefill?.teamBPlayers[0]?.userId ?? null },
    { name: prefill?.teamBPlayers[1]?.name ?? "", sourceId: prefill?.teamBPlayers[1]?.userId ?? null },
  ]);
  const [format, setFormat] = useState<MatchFormat | null>(teamFixture?.matchFormat === "BEST_OF_1" || teamFixture?.matchFormat === "BEST_OF_3" || teamFixture?.matchFormat === "BEST_OF_3_MATCH_TIEBREAK" ? teamFixture.matchFormat : "BEST_OF_3");
  const [deuceType, setDeuceType] = useState<DeuceType | null>("ADVANTAGE");
  const [firstServerTeam, setFirstServerTeam] = useState<Team | null>(null);
  const [firstServerPlayerIndex, setFirstServerPlayerIndex] = useState<0 | 1 | null>(null);
  const [venue, setVenue] = useState(prefill?.venue ?? teamFixture?.venue ?? "");
  const [gamesPerSet, setGamesPerSet] = useState<string | null>(String(STANDARD_GAMES_PER_SET));

  const isDoubles = playMode === "DOUBLES";
  const doublesPlayersValid =
    !isDoubles || (teamAPlayers[0].name.trim().length > 0 && teamAPlayers[1].name.trim().length > 0 && teamBPlayers[0].name.trim().length > 0 && teamBPlayers[1].name.trim().length > 0);
  const serverTeamPlayers: [PlayerEntry, PlayerEntry] =
    firstServerTeam === "A" ? teamAPlayers : firstServerTeam === "B" ? teamBPlayers : [{ name: "", sourceId: null }, { name: "", sourceId: null }];

  const gamesPerSetNumber = parseInt(gamesPerSet ?? "", 10);
  const isGamesPerSetValid = !!gamesPerSet && gamesPerSetNumber > 0;

  // Surfaced below the Start button when disabled — the first unmet
  // requirement, instead of leaving the button silently gray.
  const validationReason =
    (!teamAName.trim() ? `Enter a name for ${isDoubles ? "Team A" : "Player A"}.` : null) ??
    (!teamBName.trim() ? `Enter a name for ${isDoubles ? "Team B" : "Player B"}.` : null) ??
    (namesClash(teamAName, teamBName)
      ? `${isDoubles ? "Team A and Team B" : "Player A and Player B"} can't have the same name.`
      : null) ??
    (!doublesPlayersValid ? "Enter both players' names for each doubles team." : null) ??
    (isDoubles && hasBlockingDuplicateNames([...teamAPlayers, ...teamBPlayers])
      ? "Two players share the same name — rename one, or add them from a team so they're tracked as separate people."
      : null) ??
    (!playMode ? "Pick Singles or Doubles." : null) ??
    (!format ? "Pick a match format." : null) ??
    (!deuceType ? "Pick a deuce rule." : null) ??
    (!firstServerTeam ? "Pick who serves first." : null) ??
    (isDoubles && firstServerPlayerIndex === null ? "Pick which player serves first." : null) ??
    (!isGamesPerSetValid ? "Set games per set." : null);
  const isValid = !validationReason;

  const handleCreate = () => {
    if (!isValid || !userId || !format || !deuceType || !firstServerTeam || !playMode) return;
    // Two different real people can share a display name (allowed when
    // picked from a group with distinct accounts) — the match row only
    // stores plain name text, so same-named entries need a disambiguating
    // suffix before saving or they'd be indistinguishable once scoring starts.
    const { teamANames: disambiguatedA, teamBNames: disambiguatedB } = disambiguateRoster(
      teamAPlayers.map((p) => ({ name: p.name.trim(), sourceId: p.sourceId })),
      teamBPlayers.map((p) => ({ name: p.name.trim(), sourceId: p.sourceId }))
    );
    createMatch.mutate(
      {
        userId,
        teamAName: teamAName.trim(),
        teamBName: teamBName.trim(),
        teamAPlayers: isDoubles ? disambiguatedA.filter(Boolean) : [],
        teamBPlayers: isDoubles ? disambiguatedB.filter(Boolean) : [],
        format,
        deuceType,
        firstServerTeam,
        firstServerPlayerIndex: isDoubles ? firstServerPlayerIndex ?? 0 : 0,
        gamesPerSet: gamesPerSetNumber,
        playMode,
        venue: venue.trim() || undefined,
      },
      {
        onSuccess: async ({ matchId }) => {
          try {
            if (prefill) {
              await linkScorecardMatch.mutateAsync({ matchId: prefill.tournamentMatchId, sport: "padel", scorecardMatchId: matchId });
            }
            if (teamFixture) await linkTeamFixtureScorecard(teamFixture.fixtureId, matchId, "padel_matches");
            navigation.replace("PadelLiveScoring", { matchId });
          } catch (err) {
            Alert.alert("Match created", err instanceof Error ? err.message : "The scorecard was created but could not be linked to its fixture.");
            navigation.replace("PadelLiveScoring", { matchId });
          }
        },
        onError: (err) => Alert.alert("Error", friendlyPadelError(err, "Could not create match.")),
      }
    );
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <SportNewMatchHeader
        sport="padel"
        title="New Match"
        subtitle="Set up your match details"
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
        {prefill && (
          <InfoBox text="Team/player names and venue come from the tournament match and can't be changed here — everything else is up to you." />
        )}

        <CardSection icon="people-outline" title="Play Mode">
          <PillRow
            options={playModeOptions}
            value={playMode}
            onChange={(v) => {
              setPlayMode(v);
              setFirstServerPlayerIndex(null);
            }}
          />
          {!canOfferDoubles && (
            <InfoBox text="Doubles isn't available here — this tournament team only has one registered player." />
          )}
        </CardSection>

        {playMode && (
          <>
            <TeamCard letter="A" name={teamAName} onNameChange={setTeamAName} playMode={playMode} players={teamAPlayers} onPlayersChange={setTeamAPlayers} locked={!!prefill} otherTeamName={teamBName} otherTeamPlayers={teamBPlayers} />
            <TeamCard letter="B" name={teamBName} onNameChange={setTeamBName} playMode={playMode} players={teamBPlayers} onPlayersChange={setTeamBPlayers} locked={!!prefill} otherTeamName={teamAName} otherTeamPlayers={teamAPlayers} />
          </>
        )}

        <CardSection icon="location-outline" title="Venue">
          <ScorecardVenueField
            value={venue}
            onChange={setVenue}
            placeholder="e.g. Padel Club Karachi"
            locked={!!prefill}
            lockedStyle={prefill ? lockedFieldStyle() : undefined}
          />
        </CardSection>

        <CardSection icon="trophy-outline" title="Match Format">
          <PillRow options={FORMAT_OPTIONS} value={format} onChange={setFormat} />
          {format && <InfoBox text={FORMAT_INFO[format]} />}
        </CardSection>

        <CardSection icon="flag-outline" title="Games Per Set">
          <PillRow
            options={GAMES_PER_SET_PRESETS.map((n) => ({ label: n === String(STANDARD_GAMES_PER_SET) ? `${n} (Standard)` : n, value: n }))}
            value={GAMES_PER_SET_PRESETS.includes(gamesPerSet ?? "") ? gamesPerSet : null}
            onChange={setGamesPerSet}
          />
          <Text className="text-muted text-xs mt-3 mb-2">Or enter a custom target</Text>
          <FieldInput
            value={gamesPerSet ?? ""}
            onChangeText={(t) => setGamesPerSet(t.replace(/[^0-9]/g, "").slice(0, 2))}
            placeholder="e.g. 6"
            keyboardType="number-pad"
            maxLength={2}
          />
          <InfoBox
            text={
              isGamesPerSetValid
                ? `First to ${gamesPerSetNumber} games, win by 2 clear, wins the set — tiebreak at ${gamesPerSetNumber}-${gamesPerSetNumber}.`
                : "Enter how many games win a set."
            }
          />
        </CardSection>

        <CardSection icon="albums-outline" title="Deuce Rule">
          <PillRow options={DEUCE_OPTIONS} value={deuceType} onChange={setDeuceType} />
          {deuceType && <InfoBox text={DEUCE_INFO[deuceType]} />}
        </CardSection>

        <CardSection icon="tennisball-outline" title="First Server">
          <Text className="text-muted text-xs font-semibold mb-2">Serving Team</Text>
          <PillRow
            options={[
              { label: teamAName.trim() || "Team A", value: "A" as const },
              { label: teamBName.trim() || "Team B", value: "B" as const },
            ]}
            value={firstServerTeam}
            onChange={(v) => {
              setFirstServerTeam(v);
              setFirstServerPlayerIndex(null);
            }}
          />
          {firstServerTeam && isDoubles && (
            <>
              <Text className="text-muted text-xs font-semibold mb-2 mt-4">Serving Player</Text>
              <PillRow
                options={([0, 1] as const)
                  .filter((i) => serverTeamPlayers[i].name.trim().length > 0)
                  .map((i) => ({ label: serverTeamPlayers[i].name.trim(), value: String(i) as "0" | "1" }))}
                value={firstServerPlayerIndex === null ? null : (String(firstServerPlayerIndex) as "0" | "1")}
                onChange={(v) => setFirstServerPlayerIndex(v === "0" ? 0 : 1)}
              />
            </>
          )}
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
