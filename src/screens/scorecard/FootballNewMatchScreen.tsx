import { useState } from "react";
import ScorecardVenueField from "../../components/ScorecardVenueField";
import { View, Text, Pressable, ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { BrandButton } from "../../components/BrandForm";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { useAuthStore } from "../../store/authStore";
import { useCreateFootballMatch } from "../../hooks/useFootball";
import { friendlyFootballError } from "../../lib/api/football";
import { useLinkScorecardMatch } from "../../hooks/useTournamentMatches";
import { linkTeamFixtureScorecard } from "../../lib/api/teamChallenges";
import { PillRow } from "../../components/GameFormControls";
import FieldInput from "../../components/FieldInput";
import AddManualMemberModal, { type ManualPlayerInput } from "../../components/AddManualMemberModal";
import { recordManualPlayerIdentity } from "../../lib/api/manualPlayers";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL } from "../../lib/gameFormHelpers";
import AddMatchTeamModal, { AddTeamButton, AddPlayerManuallyButton, AddedTeamChip, type AddedMatchTeam } from "../../components/AddMatchTeamModal";
import GradientFill from "../../components/GradientFill";
import { namesClash, entryCollides, hasBlockingDuplicateNames, disambiguateRoster, type NamedEntry } from "../../lib/matchNameValidation";
import type { ScorecardStackParamList } from "../../navigation/ScorecardStackNavigator";
import SportNewMatchHeader from "../../components/SportNewMatchHeader";

// See NewMatchScreen.tsx (cricket) for why this carries a sourceId.
type PlayerEntry = NamedEntry;

type Nav = NativeStackNavigationProp<ScorecardStackParamList, "FootballNewMatch">;
type Route = RouteProp<ScorecardStackParamList, "FootballNewMatch">;

const lockedFieldStyle = () => ({ backgroundColor: colors.surfaceOverlay });

// Presets are TOTAL minutes (both halves / both extra-time periods
// combined) — the familiar way a casual match gets described ("we're
// playing a 30 minute match"). Each is split into two equal halves/periods
// when creating the match.
const MATCH_DURATION_PRESETS = ["20", "30", "40", "60", "90"];
const STANDARD_MATCH_TOTAL_MINUTES = 90;
const EXTRA_TIME_PRESETS = ["10", "20", "30"];
const STANDARD_EXTRA_TIME_TOTAL_MINUTES = 30;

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

// Same "Add Players" chip-list pattern as cricket's NewMatchScreen — free-
// text player names (not linked to any real user), used later to attribute
// a goal to a specific player via Select a Player.
function AddPlayersField({
  players,
  onPlayersChange,
  playersLocked,
  otherTeamPlayers,
  addedTeamName,
  onTeamAdded,
  onTeamRemoved,
}: {
  players: PlayerEntry[];
  onPlayersChange: (players: PlayerEntry[]) => void;
  playersLocked?: boolean;
  // "Add Team": the app team added to this side (its name is the side's name).
  addedTeamName: string | null;
  onTeamAdded: (team: AddedMatchTeam) => void;
  onTeamRemoved: () => void;
  // The sibling team's current roster — a name can't be reused across
  // teams, not just within this one.
  otherTeamPlayers: PlayerEntry[];
}) {
  const [showManualModal, setShowManualModal] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  // "Add Player Manually" sheet: name only, or Gmail + name. A Gmail is
  // saved privately so the player's stats follow them when they sign in
  // with it. Names already in the match are skipped.
  const addManualPlayers = (entries: ManualPlayerInput[]) => {
    const next = [...players];
    const skipped: string[] = [];
    for (const e of entries) {
      if (entryCollides({ name: e.name, sourceId: null }, [...next, ...otherTeamPlayers])) {
        skipped.push(e.name);
        continue;
      }
      next.push({ name: e.name, sourceId: null });
      if (e.email) {
        recordManualPlayerIdentity(e.name, e.email).catch((err) =>
          Alert.alert("Gmail Not Saved", `${e.name} was added, but their Gmail couldn't be saved. ${getFriendlyErrorMessage(err, "")}`.trim())
        );
      }
    }
    onPlayersChange(next);
    setShowManualModal(false);
    setAddError(skipped.length > 0 ? `Already in the match: ${skipped.join(", ")}` : null);
  };

  return (
    <>
      <Text className="text-ink font-semibold text-sm mb-2 mt-4">Players</Text>
      {!playersLocked && (
        <AddPlayerManuallyButton onPress={() => setShowManualModal(true)} />
      )}
      {addError && (
        <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
          {addError}
        </Text>
      )}
      {!playersLocked &&
        (addedTeamName ? (
          <AddedTeamChip name={addedTeamName} onRemove={onTeamRemoved} />
        ) : (
          <AddTeamButton onPress={() => setShowTeamModal(true)} />
        ))}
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

      <AddManualMemberModal
        visible={showManualModal}
        onClose={() => setShowManualModal(false)}
        submitting={false}
        maxPlayers={Math.max(1, MAX_PLAYERS_PER_TEAM_CRICKET_FOOTBALL - players.length)}
        onSubmit={addManualPlayers}
      />

      <AddMatchTeamModal
        sport="football"
        visible={showTeamModal}
        onClose={() => setShowTeamModal(false)}
        excludedUserIds={otherTeamPlayers.map((p) => p.sourceId).filter((id): id is string => !!id)}
        onAdd={onTeamAdded}
      />
    </>
  );
}

export default function FootballNewMatchScreen() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const prefill = params?.prefill;
  const teamFixture = params?.teamFixture;
  const fieldsLocked = Boolean(prefill || teamFixture);
  const userId = useAuthStore((s) => s.session?.user.id);
  const createMatch = useCreateFootballMatch();
  const linkScorecardMatch = useLinkScorecardMatch(prefill?.gameId ?? "");

  const [teamAName, setTeamAName] = useState(prefill?.teamAName ?? teamFixture?.teamAName ?? "");
  const [teamBName, setTeamBName] = useState(prefill?.teamBName ?? teamFixture?.teamBName ?? "");
  // "Add Team" on each side — that team's name is used for the side.
  const [teamAAdded, setTeamAAdded] = useState<string | null>(null);
  const [teamBAdded, setTeamBAdded] = useState<string | null>(null);
  // Players come pre-filled from the tournament roster and are locked, same
  // as cricket's NewMatchScreen — each carries the real tournament member's
  // user_id as its sourceId.
  const [teamAPlayers, setTeamAPlayers] = useState<PlayerEntry[]>(
    (prefill?.teamAPlayers ?? []).map((p) => ({ name: p.name, sourceId: p.userId }))
  );
  const [teamBPlayers, setTeamBPlayers] = useState<PlayerEntry[]>(
    (prefill?.teamBPlayers ?? []).map((p) => ({ name: p.name, sourceId: p.userId }))
  );
  const [requiresWinner, setRequiresWinner] = useState<"NO" | "YES" | null>("NO");
  const [totalMatchMinutes, setTotalMatchMinutes] = useState<string | null>(String(STANDARD_MATCH_TOTAL_MINUTES));
  const [totalExtraTimeMinutes, setTotalExtraTimeMinutes] = useState<string | null>(String(STANDARD_EXTRA_TIME_TOTAL_MINUTES));
  const [venue, setVenue] = useState(prefill?.venue ?? teamFixture?.venue ?? "");

  const totalMatchNumber = parseInt(totalMatchMinutes ?? "", 10);
  const isMatchDurationValid = !!totalMatchMinutes && totalMatchNumber > 0;
  const halfDurationMinutes = isMatchDurationValid ? Math.max(1, Math.round(totalMatchNumber / 2)) : 0;
  const actualTotalMatchMinutes = halfDurationMinutes * 2;

  const needsExtraTime = requiresWinner === "YES";
  const totalExtraTimeNumber = parseInt(totalExtraTimeMinutes ?? "", 10);
  const isExtraTimeDurationValid = !needsExtraTime || (!!totalExtraTimeMinutes && totalExtraTimeNumber > 0);
  const extraTimePeriodMinutes = needsExtraTime && isExtraTimeDurationValid ? Math.max(1, Math.round(totalExtraTimeNumber / 2)) : 0;
  const actualTotalExtraTimeMinutes = extraTimePeriodMinutes * 2;

  // Surfaced below the Kick Off button when disabled — the first unmet
  // requirement, instead of leaving the button silently gray.
  const validationReason =
    (!teamAName.trim() ? "Enter a name for Team A." : null) ??
    (!teamBName.trim() ? "Enter a name for Team B." : null) ??
    (namesClash(teamAName, teamBName) ? "Team A and Team B can't have the same name." : null) ??
    (hasBlockingDuplicateNames([...teamAPlayers, ...teamBPlayers])
      ? "Two players share the same name — rename one, or add them from a team so they're tracked as separate people."
      : null) ??
    (!requiresWinner ? "Pick whether the match requires a winner." : null) ??
    (!isMatchDurationValid ? "Set the match duration." : null) ??
    (!isExtraTimeDurationValid ? "Set the extra time duration." : null);
  const isValid = !validationReason;

  const handleCreate = () => {
    if (!isValid || !userId || !requiresWinner) return;
    // Two different real people can share a display name (allowed when
    // picked from a group with distinct accounts) — the match row only
    // stores plain name text, so same-named entries need a disambiguating
    // suffix before saving or they'd be indistinguishable once scoring starts.
    const { teamANames, teamBNames } = disambiguateRoster(teamAPlayers, teamBPlayers);
    createMatch.mutate(
      {
        userId,
        teamAName: teamAName.trim(),
        teamBName: teamBName.trim(),
        teamAPlayers: teamANames,
        teamBPlayers: teamBNames,
        requiresWinner: needsExtraTime,
        halfDurationMinutes,
        // Not needed for a match that can end in a draw, but the column is
        // required — the standard 15-min period is a harmless default.
        extraTimePeriodMinutes: needsExtraTime ? extraTimePeriodMinutes : 15,
        venue: venue.trim() || undefined,
      },
      {
        onSuccess: async ({ matchId }) => {
          try {
            if (prefill) {
              await linkScorecardMatch.mutateAsync({ matchId: prefill.tournamentMatchId, sport: "football", scorecardMatchId: matchId });
            }
            if (teamFixture) await linkTeamFixtureScorecard(teamFixture.fixtureId, matchId, "football_matches");
            navigation.replace("FootballLiveScoring", { matchId });
          } catch (err) {
            Alert.alert("Match created", friendlyFootballError(err, "The scorecard was created but could not be linked to its fixture."));
            navigation.replace("FootballLiveScoring", { matchId });
          }
        },
        onError: (err) => Alert.alert("Error", friendlyFootballError(err, "Could not create match.")),
      }
    );
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <SportNewMatchHeader
        sport="football"
        title="New Match"
        subtitle="Set up your match details"
        onBack={() => navigation.goBack()}
      />

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
        {prefill && <InfoBox text="Team names and venue come from the tournament match and can't be changed here — everything else is up to you." />}
        {teamFixture && <InfoBox text="Team names and venue come from the confirmed fixture and can't be changed here — everything else is up to you." />}

        <CardSection icon="shirt-outline" title="Team A">
          <FieldInput
            value={teamAName}
            onChangeText={setTeamAName}
            placeholder="e.g. Strikers FC"
            maxLength={40}
            editable={!fieldsLocked && !teamAAdded}
            containerStyle={fieldsLocked || teamAAdded ? lockedFieldStyle() : undefined}
          />
          {namesClash(teamAName, teamBName) && (
            <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
              Team A and Team B can't have the same name.
            </Text>
          )}
          <AddPlayersField
            players={teamAPlayers}
            onPlayersChange={setTeamAPlayers}
            playersLocked={!!prefill}
            otherTeamPlayers={teamBPlayers}
            addedTeamName={teamAAdded}
            onTeamAdded={(team) => {
              setTeamAAdded(team.name);
              setTeamAName(team.name);
              setTeamAPlayers(team.players.map((p) => ({ name: p.name, sourceId: p.userId })));
            }}
            onTeamRemoved={() => {
              setTeamAAdded(null);
              setTeamAName("");
              setTeamAPlayers([]);
            }}
          />
        </CardSection>

        <CardSection icon="shirt-outline" title="Team B">
          <FieldInput
            value={teamBName}
            onChangeText={setTeamBName}
            placeholder="e.g. United FC"
            maxLength={40}
            editable={!fieldsLocked && !teamBAdded}
            containerStyle={fieldsLocked || teamBAdded ? lockedFieldStyle() : undefined}
          />
          {namesClash(teamAName, teamBName) && (
            <Text className="text-xs mt-1.5" style={{ color: colors.danger }}>
              Team A and Team B can't have the same name.
            </Text>
          )}
          <AddPlayersField
            players={teamBPlayers}
            onPlayersChange={setTeamBPlayers}
            playersLocked={!!prefill}
            otherTeamPlayers={teamAPlayers}
            addedTeamName={teamBAdded}
            onTeamAdded={(team) => {
              setTeamBAdded(team.name);
              setTeamBName(team.name);
              setTeamBPlayers(team.players.map((p) => ({ name: p.name, sourceId: p.userId })));
            }}
            onTeamRemoved={() => {
              setTeamBAdded(null);
              setTeamBName("");
              setTeamBPlayers([]);
            }}
          />
        </CardSection>

        <CardSection icon="location-outline" title="Venue">
          <ScorecardVenueField
            value={venue}
            onChange={setVenue}
            placeholder="e.g. City Stadium"
            locked={!!fieldsLocked}
            lockedStyle={fieldsLocked ? lockedFieldStyle() : undefined}
          />
        </CardSection>

        <CardSection icon="time-outline" title="Match Duration">
          <PillRow
            options={MATCH_DURATION_PRESETS.map((n) => ({ label: n === "90" ? "90 (Standard)" : n, value: n }))}
            value={MATCH_DURATION_PRESETS.includes(totalMatchMinutes ?? "") ? totalMatchMinutes : null}
            onChange={setTotalMatchMinutes}
          />
          <Text className="text-muted text-xs mt-3 mb-2">Or enter a custom total (minutes)</Text>
          <FieldInput
            value={totalMatchMinutes ?? ""}
            onChangeText={(t) => setTotalMatchMinutes(t.replace(/[^0-9]/g, "").slice(0, 3))}
            placeholder="e.g. 10"
            keyboardType="number-pad"
            maxLength={3}
          />
          <InfoBox
            text={
              isMatchDurationValid
                ? `Split into two ${halfDurationMinutes}-minute halves${actualTotalMatchMinutes !== totalMatchNumber ? ` (${actualTotalMatchMinutes} min total)` : ""}.`
                : "Enter how many minutes the whole match should run — it's split evenly into two halves."
            }
          />
        </CardSection>

        <CardSection icon="trophy-outline" title="Needs a Winner?">
          <PillRow
            options={[
              { label: "No — a draw can stand", value: "NO" as const },
              { label: "Yes — extra time & penalties", value: "YES" as const },
            ]}
            value={requiresWinner}
            onChange={setRequiresWinner}
          />
          <InfoBox
            text={
              needsExtraTime
                ? `If the match is level after ${isMatchDurationValid ? actualTotalMatchMinutes : STANDARD_MATCH_TOTAL_MINUTES} minutes, you'll be offered extra time, then a penalty shootout if it's still level.`
                : `A draw after ${isMatchDurationValid ? actualTotalMatchMinutes : STANDARD_MATCH_TOTAL_MINUTES} minutes ends the match — no extra time or shootout will be offered.`
            }
          />
        </CardSection>

        {needsExtraTime && (
          <CardSection icon="timer-outline" title="Extra Time Duration">
            <PillRow
              options={EXTRA_TIME_PRESETS.map((n) => ({ label: n === "30" ? "30 (Standard)" : n, value: n }))}
              value={EXTRA_TIME_PRESETS.includes(totalExtraTimeMinutes ?? "") ? totalExtraTimeMinutes : null}
              onChange={setTotalExtraTimeMinutes}
            />
            <Text className="text-muted text-xs mt-3 mb-2">Or enter a custom total (minutes)</Text>
            <FieldInput
              value={totalExtraTimeMinutes ?? ""}
              onChangeText={(t) => setTotalExtraTimeMinutes(t.replace(/[^0-9]/g, "").slice(0, 3))}
              placeholder="e.g. 10"
              keyboardType="number-pad"
              maxLength={3}
            />
            <InfoBox
              text={
                isExtraTimeDurationValid && extraTimePeriodMinutes > 0
                  ? `Split into two ${extraTimePeriodMinutes}-minute periods${actualTotalExtraTimeMinutes !== totalExtraTimeNumber ? ` (${actualTotalExtraTimeMinutes} min total)` : ""} if the match needs a decider.`
                  : "Enter the total extra-time length — it's split evenly into two periods, separate from the regular match duration."
              }
            />
          </CardSection>
        )}

        <BrandButton
          label="Kick Off"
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
