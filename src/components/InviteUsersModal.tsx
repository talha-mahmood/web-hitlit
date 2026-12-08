import { useEffect, useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, ScrollView, Alert, KeyboardAvoidingView, Dimensions } from "react-native";
import Image from "./images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { useUserSearch } from "../hooks/useInvites";
import type { UserSearchResult } from "../lib/api/users";
import FieldInput from "./FieldInput";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cancelUserInvite, fetchPendingSentInviteUserIds, type SentInviteKind } from "../lib/api/invites";
import { PlayerRatingWrap } from "./RatingBadge";

// A percentage maxHeight ("80%") resolves against the KeyboardAvoidingView's
// own auto-sized height (it isn't flex:1), which Yoga computes differently
// depending on how much content is inside — with just one search result the
// sheet's intrinsic height collapses almost to nothing instead of the
// intended 80% of the screen. Using an explicit pixel value sidesteps that.
const MODAL_MAX_HEIGHT = Dimensions.get("window").height * 0.8;

// Reused by GameDetailScreen (host inviting to a game/tournament) and
// SquadDetailScreen (owner inviting to a squad) — the only thing that
// differs between them is what `onInvite` actually does server-side.
export default function InviteUsersModal({
  visible,
  onClose,
  excludeIds,
  onInvite,
  title = "Invite Players",
  sentInvite,
}: {
  visible: boolean;
  onClose: () => void;
  // Users already on the roster or already invited — filtered out of results
  // so the host can't send a duplicate invite from this picker.
  excludeIds: string[];
  onInvite: (user: UserSearchResult) => Promise<void>;
  title?: string;
  // What these invites are into — lets anyone already invited (now or
  // earlier) show "Invited" with a Cancel button to take the invite back.
  sentInvite?: { kind: SentInviteKind; targetId: string };
}) {
  const insets = useSafeAreaInsets();
  const [searchInput, setSearchInput] = useState("");
  const [debounced, setDebounced] = useState("");
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set());
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const pendingKey = ["pendingSentInvites", sentInvite?.kind, sentInvite?.targetId];
  const { data: pendingIds } = useQuery({
    queryKey: pendingKey,
    queryFn: () => fetchPendingSentInviteUserIds(sentInvite!.kind, sentInvite!.targetId),
    enabled: visible && !!sentInvite,
  });

  useEffect(() => {
    const t = setTimeout(() => setDebounced(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (!visible) {
      setSearchInput("");
      setDebounced("");
      setInvitingId(null);
      setCancellingId(null);
      setInvitedIds(new Set());
    }
  }, [visible]);

  const { data: results, isLoading } = useUserSearch(debounced, excludeIds);

  const handleInvite = async (user: UserSearchResult) => {
    setInvitingId(user.id);
    try {
      await onInvite(user);
      setInvitedIds((prev) => new Set(prev).add(user.id));
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send invite."));
    } finally {
      setInvitingId(null);
    }
  };

  const handleCancelInvite = (user: UserSearchResult) => {
    if (!sentInvite) return;
    Alert.alert("Cancel Invite", `Cancel your invite to ${user.full_name ?? "this player"}?`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel Invite",
        style: "destructive",
        onPress: async () => {
          setCancellingId(user.id);
          try {
            await cancelUserInvite(sentInvite.kind, sentInvite.targetId, user.id);
            setInvitedIds((prev) => {
              const next = new Set(prev);
              next.delete(user.id);
              return next;
            });
            await queryClient.invalidateQueries({ queryKey: pendingKey });
            if (sentInvite.kind === "team") {
              queryClient.invalidateQueries({ queryKey: ["pendingTeamInviteCount", sentInvite.targetId] });
            }
          } catch (err) {
            Alert.alert("Error", getFriendlyErrorMessage(err, "Could not cancel the invite."));
          } finally {
            setCancellingId(null);
          }
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {/* Top padding keeps the sheet below the status bar once the keyboard
          pushes it up — the results list shrinks instead. */}
      <View className="flex-1 bg-black/40 justify-end" style={{ paddingTop: insets.top + 12 }}>
        <KeyboardAvoidingView behavior="padding" style={{ flexShrink: 1 }}>
        <View
          className="bg-sheet rounded-t-[26px] px-5 pt-5"
          style={{ flexShrink: 1, maxHeight: MODAL_MAX_HEIGHT, paddingBottom: 32 + insets.bottom, ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
        >
          <View className="flex-row items-center justify-between mb-4">
            {/* flex:1 + right margin so a long title wraps instead of pushing
                the close button off the edge of the sheet. */}
            <Text className="text-ink" style={{ flex: 1, minWidth: 0, marginRight: 12, fontFamily: "BarlowCondensed-BlackItalic", fontSize: 25, lineHeight: 27, textTransform: "uppercase", paddingTop: 2 }}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={8} accessibilityLabel="Close" style={{ flexShrink: 0, width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search by name, email, or user ID"
            autoCapitalize="none"
            autoCorrect={false}
            left={<Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 8 }} />}
          />

          <ScrollView className="mt-4" keyboardShouldPersistTaps="handled" style={{ maxHeight: 360, flexGrow: 0, flexShrink: 1 }}>
            {isLoading ? (
              <ActivityIndicator color={colors.primary} className="mt-6" />
            ) : !debounced ? (
              <Text className="text-muted text-sm text-center mt-6">
                Start typing a name or email to find players.
              </Text>
            ) : (results ?? []).length === 0 ? (
              <Text className="text-muted text-sm text-center mt-6">
                No players found for "{debounced}".
              </Text>
            ) : (
              (results ?? []).map((user) => {
                const isInvited = invitedIds.has(user.id) || (pendingIds ?? []).includes(user.id);
                const isInviting = invitingId === user.id;
                const isCancelling = cancellingId === user.id;
                return (
                  <View
                    key={user.id}
                    className="flex-row items-center py-2.5 border-b border-border"
                    style={{ gap: 10 }}
                  >
                    <PlayerRatingWrap userId={user.id} size={40}>
                    {user.avatar ? (
                      <Image source={{ uri: user.avatar }} className="w-10 h-10 rounded-full bg-primary-light" />
                    ) : (
                      <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center">
                        <Text className="text-primary font-bold text-sm">
                          {(user.full_name ?? "?").charAt(0).toUpperCase()}
                        </Text>
                      </View>
                    )}
                    </PlayerRatingWrap>
                    <View className="flex-1">
                      <Text className="text-ink font-medium text-sm" numberOfLines={1}>
                        {user.full_name ?? "Unnamed player"}
                      </Text>
                      <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
                        ID: {user.user_code}
                      </Text>
                    </View>
                    {isInvited ? (
                      <View className="flex-row items-center" style={{ gap: 6 }}>
                        <View className="rounded-lg px-3 py-2 flex-row items-center bg-green-50" style={{ gap: 4 }}>
                          <Ionicons name="checkmark" size={14} color={colors.primary} />
                          <Text className="text-primary text-xs font-semibold">Invited</Text>
                        </View>
                        {sentInvite ? (
                          <Pressable
                            onPress={() => handleCancelInvite(user)}
                            disabled={isCancelling}
                            accessibilityLabel={`Cancel invite to ${user.full_name ?? "player"}`}
                            className="rounded-lg px-3 py-2 border border-border"
                          >
                            {isCancelling ? (
                              <ActivityIndicator size="small" color={colors.muted} />
                            ) : (
                              <Text className="text-xs font-semibold" style={{ color: colors.danger }}>Cancel</Text>
                            )}
                          </Pressable>
                        ) : null}
                      </View>
                    ) : (
                      <Pressable onPress={() => handleInvite(user)} disabled={isInviting}>
                        <GradientFill className="rounded-lg px-3 py-2 flex-row items-center" style={{ gap: 4 }}>
                          {isInviting ? (
                            <ActivityIndicator size="small" color="white" />
                          ) : (
                            <Text className="text-jazba-white text-xs font-semibold">Invite</Text>
                          )}
                        </GradientFill>
                      </Pressable>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
