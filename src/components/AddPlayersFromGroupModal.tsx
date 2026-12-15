import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, ScrollView, TextInput, Keyboard } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { useAuthStore } from "../store/authStore";
import { useMySquads } from "../hooks/useSquadTeamFill";
import { fetchSquadByCode, type SquadListItem } from "../lib/api/squads";
import { isCricketFamily } from "../lib/api/sports";
import { PlayerRatingWrap } from "./RatingBadge";

// Which teams belong to this match's sport ("cricket" covers Hard Ball,
// Tape Ball and every other cricket variant).
export type MatchSport = "cricket" | "football" | "badminton" | "padel" | "tennis" | "pickleball" | "table tennis";
export function squadMatchesSport(squad: SquadListItem, sport: MatchSport | undefined): boolean {
  if (!sport) return true;
  const name = squad.sports?.name ?? null;
  if (!name) return false;
  return sport === "cricket" ? isCricketFamily(name) : name.trim().toLowerCase() === sport;
}

// Lets a host fill in a scorecard match's player name fields from a group
// they belong to instead of typing each one by hand. Purely a text
// shortcut — it fills the same free-text name fields a manually typed name
// would, not a real invite/membership link like SelectTeamModal/
// SquadFillModal use for tournament team registration.
export default function AddPlayersFromGroupModal({
  visible,
  onClose,
  onAdd,
  excludedUserIds,
  maxSelect = Infinity,
  sport,
}: {
  // Only this sport's teams are listed / found by ID.
  sport?: MatchSport;
  visible: boolean;
  onClose: () => void;
  // Each pick carries its own real account id (profiles.id, i.e. the
  // squad_members row's user_id — not the row id itself), so the match
  // roster can tell two different real people apart even if they happen to
  // share a display name (see matchNameValidation.ts) — unlike a manually
  // typed name, which has no such identity behind it. Keying on the account
  // id rather than the membership row also means the same person shows as
  // already-added here even when picked from a *different* group they're
  // also in.
  onAdd: (picked: { userId: string; name: string }[]) => void;
  // Accounts already added to this match (by user id, not name or
  // membership row) — shown but can't be picked again here, regardless of
  // which group they're being picked from. Someone else with the same
  // display name has a different user id and stays pickable.
  excludedUserIds: string[];
  // How many more picks the caller can actually accept right now — e.g. 1
  // for a singles player field, or however many empty doubles slots are
  // left. Left unlimited for a free-form roster like cricket/football.
  maxSelect?: number;
}) {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: mySquads, isLoading } = useMySquads(userId);
  const [selectedSquad, setSelectedSquad] = useState<SquadListItem | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // "Add team by ID": teams found by their ID code, added to the list.
  const [teamCode, setTeamCode] = useState("");
  const [finding, setFinding] = useState(false);
  const [findMessage, setFindMessage] = useState<string | null>(null);
  const [foundSquad, setFoundSquad] = useState<SquadListItem | null>(null);
  const [addedById, setAddedById] = useState<SquadListItem[]>([]);
  const squads = [
    ...(mySquads ?? []).filter((s) => squadMatchesSport(s, sport)),
    ...addedById.filter((a) => !(mySquads ?? []).some((s) => s.id === a.id)),
  ];

  useEffect(() => {
    if (!visible) {
      setSelectedSquad(null);
      setSelectedIds(new Set());
      setTeamCode("");
      setFindMessage(null);
      setFoundSquad(null);
    } else if (squads.length === 1 && !selectedSquad) {
      setSelectedSquad(squads[0]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, squads.length]);

  const handleFind = async () => {
    const code = teamCode.trim();
    if (!code || finding) return;
    Keyboard.dismiss();
    setFinding(true);
    setFindMessage(null);
    setFoundSquad(null);
    try {
      const found = await fetchSquadByCode(code);
      // A team of another sport is treated as not found.
      if (!found || !squadMatchesSport(found, sport)) setFindMessage("No team found with this ID.");
      else setFoundSquad(found);
    } catch {
      setFindMessage("Could not search right now. Try again.");
    } finally {
      setFinding(false);
    }
  };

  const handleAddFound = () => {
    if (!foundSquad) return;
    const squad = foundSquad;
    setAddedById((prev) => (prev.some((p) => p.id === squad.id) ? prev : [...prev, squad]));
    setSelectedSquad(squad);
    setSelectedIds(new Set());
    setFoundSquad(null);
    setTeamCode("");
  };

  const excludedIds = new Set(excludedUserIds);
  const activeMembers = (selectedSquad?.squad_members ?? []).filter((m) => m.status === "ACTIVE");

  const toggleMember = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else if (next.size < maxSelect) {
        next.add(id);
      }
      return next;
    });
  };

  const handleAdd = () => {
    const picked = activeMembers
      .filter((m) => selectedIds.has(m.id))
      .map((m) => ({ userId: m.user_id, name: m.profiles?.full_name?.trim() ?? "" }))
      .filter((p) => !!p.name);
    if (picked.length === 0) return;
    onAdd(picked);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ paddingBottom: 32 + insets.bottom, maxHeight: "80%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-center justify-between mb-1">
            <Text className="text-ink flex-1" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }} numberOfLines={1}>
              Add From a Team
            </Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          {/* Add team by ID */}
          <Text className="text-muted text-xs font-semibold mt-2 mb-2">Add Team by ID</Text>
          <View className="flex-row items-center" style={{ gap: 8 }}>
            <View
              className="flex-1 flex-row items-center border border-border rounded-xl px-3"
              style={{ height: 44, backgroundColor: colors.surface, gap: 6 }}
            >
              <Ionicons name="key-outline" size={15} color={colors.muted} />
              <TextInput
                value={teamCode}
                onChangeText={(t) => {
                  setTeamCode(t.toUpperCase());
                  setFindMessage(null);
                  setFoundSquad(null);
                }}
                placeholder="Enter team ID"
                placeholderTextColor={colors.muted}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={12}
                returnKeyType="search"
                onSubmitEditing={handleFind}
                style={{ flex: 1, color: colors.ink, fontSize: 14 }}
              />
            </View>
            <Pressable onPress={handleFind} disabled={!teamCode.trim() || finding} style={{ opacity: !teamCode.trim() ? 0.5 : 1 }}>
              <GradientFill className="rounded-xl items-center justify-center" style={{ height: 44, paddingHorizontal: 16 }}>
                {finding ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Text className="font-bold text-sm text-jazba-white">Find</Text>}
              </GradientFill>
            </Pressable>
          </View>
          {findMessage ? <Text className="text-danger text-xs mt-2">{findMessage}</Text> : null}
          {foundSquad ? (
            <View className="flex-row items-center border border-border rounded-xl px-3 py-2.5 mt-2" style={{ gap: 10, backgroundColor: colors.surface }}>
              <Ionicons name="people" size={18} color={colors.primary} />
              <View className="flex-1">
                <Text className="text-ink text-sm font-bold" numberOfLines={1}>{foundSquad.name}</Text>
                <Text className="text-muted text-xs" numberOfLines={1}>
                  {[foundSquad.sports?.name, `${foundSquad.squad_members.filter((m) => m.status === "ACTIVE").length} members`].filter(Boolean).join(" · ")}
                </Text>
              </View>
              <Pressable onPress={handleAddFound} hitSlop={6}>
                <GradientFill className="rounded-full items-center justify-center" style={{ height: 32, paddingHorizontal: 14 }}>
                  <Text className="font-bold text-xs text-jazba-white">Add</Text>
                </GradientFill>
              </Pressable>
            </View>
          ) : null}

          {isLoading ? (
            <ActivityIndicator color={colors.primary} className="mt-6 mb-6" />
          ) : squads.length === 0 ? (
            <Text className="text-muted text-sm mt-4 mb-2">
              You're not in any teams of this sport yet — add one by its ID above, or join or create one to add players from it here.
            </Text>
          ) : (
            <>
              <Text className="text-muted text-xs font-semibold mt-4 mb-2">Choose a Team</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
                {squads.map((s) => {
                  const selected = selectedSquad?.id === s.id;
                  return (
                    <Pressable
                      key={s.id}
                      onPress={() => {
                        setSelectedSquad(s);
                        setSelectedIds(new Set());
                      }}
                      style={{
                        borderWidth: 1.5,
                        borderRadius: 12,
                        borderColor: selected ? colors.primary : colors.border,
                      }}
                    >
                      {selected ? (
                        <GradientFill className="rounded-xl px-3 py-2">
                          <Text className="text-sm font-medium text-jazba-white">{s.name}</Text>
                        </GradientFill>
                      ) : (
                        <View className="rounded-xl px-3 py-2" style={{ backgroundColor: colors.surface }}>
                          <Text className="text-sm font-medium text-ink">{s.name}</Text>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </ScrollView>

              {selectedSquad && (
                <>
                  <Text className="text-muted text-xs font-semibold mt-4 mb-2">
                    {maxSelect === Infinity
                      ? `Select players to add (${selectedIds.size} selected)`
                      : `Select up to ${maxSelect} (${selectedIds.size}/${maxSelect} selected)`}
                  </Text>
                  {activeMembers.length === 0 ? (
                    <Text className="text-muted text-sm mb-2">This team has no active members.</Text>
                  ) : (
                    <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 8 }}>
                      {activeMembers.map((m) => {
                        const name = m.profiles?.full_name?.trim() ?? "";
                        const alreadyAdded = excludedIds.has(m.user_id);
                        const selected = selectedIds.has(m.id);
                        return (
                          <Pressable
                            key={m.id}
                            onPress={() => !alreadyAdded && toggleMember(m.id)}
                            disabled={alreadyAdded}
                            className="flex-row items-center border rounded-xl px-3 py-2.5"
                            style={{
                              borderColor: selected ? colors.primary : colors.border,
                              gap: 10,
                              opacity: alreadyAdded ? 0.5 : 1,
                            }}
                          >
                            <PlayerRatingWrap userId={m.user_id} size={36}>
                            {m.profiles?.avatar ? (
                              <Image source={{ uri: m.profiles.avatar }} className="w-9 h-9 rounded-full" />
                            ) : (
                              <View className="w-9 h-9 rounded-full bg-primary-light items-center justify-center">
                                <Text className="text-primary font-bold text-xs">{(name || "?").charAt(0).toUpperCase()}</Text>
                              </View>
                            )}
                            </PlayerRatingWrap>
                            <Text className="text-ink text-sm font-medium flex-1" numberOfLines={1}>
                              {name || "Unnamed player"}
                            </Text>
                            {alreadyAdded ? (
                              <Text className="text-muted text-xs">Added</Text>
                            ) : (
                              <Ionicons
                                name={selected ? "checkmark-circle" : "ellipse-outline"}
                                size={22}
                                color={selected ? colors.primary : colors.border}
                              />
                            )}
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  )}

                  <Pressable
                    onPress={handleAdd}
                    disabled={selectedIds.size === 0}
                    style={selectedIds.size > 0 ? primaryButtonShadow : undefined}
                  >
                    {selectedIds.size > 0 ? (
                      <GradientFill className="rounded-xl py-4 items-center mt-6">
                        <Text className="font-semibold text-base text-jazba-white">
                          Add {selectedIds.size} Player{selectedIds.size === 1 ? "" : "s"}
                        </Text>
                      </GradientFill>
                    ) : (
                      <View className="rounded-xl py-4 items-center mt-6 bg-gray-200">
                        <Text className="text-muted" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 18.5, letterSpacing: 0.8, textTransform: "uppercase" }}>Add Players</Text>
                      </View>
                    )}
                  </Pressable>
                </>
              )}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
