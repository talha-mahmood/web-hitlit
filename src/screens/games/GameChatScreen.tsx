import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useGameMessages, useSendGameMessage } from "../../hooks/useGameMessages";
import { useDeleteChatMessage } from "../../hooks/useChatThread";
import { useSeenBy } from "../../hooks/useChatReads";
import { useBlockedUserIds, useBlockUser, useReportMessage } from "../../hooks/useModeration";
import { showReportBlockActions } from "../../lib/moderationActions";
import { useAuthStore } from "../../store/authStore";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import { colors, cardShadow } from "../../constants/theme";
import type { GamesStackParamList } from "../../navigation/GamesStackNavigator";
import { markGameChatRead, type GameMessage } from "../../lib/api/gameMessages";
import ChatIcon from "../../components/ChatIcon";
import SeenByModal from "../../components/SeenByModal";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { getSportIcon } from "../../lib/sportIcons";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import PollCreateModal from "../../components/PollCreateModal";
import PollMessageCard from "../../components/PollMessageCard";
import { useCreatePoll } from "../../hooks/usePolls";
import { containsObjectionableContent } from "../../lib/contentFilter";
import { useGameDetail } from "../../hooks/useGames";
import { useTournamentTeams } from "../../hooks/useTournamentTeams";
import { useMentionSearch } from "../../hooks/useMentions";
import {
  findActiveMentionTrigger,
  insertMention,
  computeMentions,
  splitTextWithMentions,
  rankByQuery,
  type Mention,
  type MentionCandidate,
} from "../../lib/mentionParser";
import { soloAwareTeamName } from "../../lib/api/tournamentMatches";

type ChatRoute = RouteProp<GamesStackParamList, "GameChat">;
type Nav = NativeStackNavigationProp<GamesStackParamList, "GameChat">;

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-PK", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
}

// The small quoted box WhatsApp shows above a reply — tapping it jumps back
// to the original message. If that message has since been deleted, the
// quote shows the same placeholder the deleted message itself does.
function QuotedPreview({ parent, isOwn, onPress }: { parent: GameMessage; isOwn: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="rounded-lg px-2.5 py-1.5 mb-1"
      style={{ backgroundColor: isOwn ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.05)", borderLeftWidth: 3, borderLeftColor: isOwn ? "white" : colors.primary }}
    >
      <Text className={`text-xs font-semibold ${isOwn ? "text-jazba-white" : "text-primary"}`} numberOfLines={1}>
        {parent.profiles?.full_name ?? "Player"}
      </Text>
      <Text className={`text-xs ${isOwn ? "text-jazba-white/80" : "text-muted"}`} numberOfLines={1} style={parent.deleted_at ? { fontStyle: "italic" } : undefined}>
        {parent.deleted_at ? "This message was deleted" : parent.message}
      </Text>
    </Pressable>
  );
}

// Shared fill for the chat bubble below — the sender's own messages render
// the brand gradient, everyone else's stay flat grey, same look as before
// just with a real gradient instead of a flat green.
function BubbleFill({
  isOwn,
  highlighted,
  children,
}: {
  isOwn: boolean;
  highlighted?: boolean;
  children: ReactNode;
}) {
  const highlightStyle = highlighted ? { borderWidth: 2, borderColor: colors.warning ?? "#F59E0B" } : undefined;
  if (isOwn) {
    return (
      <GradientFill className="px-3 py-2 rounded-2xl" style={highlightStyle}>
        {children}
      </GradientFill>
    );
  }
  return (
    <View className="px-3 py-2 rounded-2xl bg-gray-100" style={highlightStyle}>
      {children}
    </View>
  );
}

// Someone or some team that can be @tagged in this chat.
type TagOption = MentionCandidate & { subtitle: string; avatar: string | null };

// The @tag dropdown above the composer: this game's teams and players
// first, then any other player found by name.
function TagSuggestions({ options, onSelect }: { options: TagOption[]; onSelect: (option: TagOption) => void }) {
  if (options.length === 0) return null;
  return (
    <View
      style={{
        marginHorizontal: 12,
        marginBottom: 8,
        maxHeight: 230,
        borderRadius: 16,
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        overflow: "hidden",
        ...cardShadow,
      }}
    >
      <ScrollView keyboardShouldPersistTaps="always" nestedScrollEnabled>
        {options.map((o, i) => {
          const isTeam = o.entityType === "team";
          return (
            <Pressable
              key={`${o.entityType}:${o.entityId}`}
              onPress={() => onSelect(o)}
              className="flex-row items-center px-3 py-2.5"
              style={{ gap: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
            >
              {!isTeam && o.avatar ? (
                <Image source={{ uri: o.avatar }} style={{ width: 34, height: 34, borderRadius: 17 }} />
              ) : (
                <View
                  className="items-center justify-center rounded-full"
                  style={{ width: 34, height: 34, backgroundColor: isTeam ? "#FDF2F8" : colors.infoLight }}
                >
                  <MaterialCommunityIcons name={isTeam ? "shield-account" : "account"} size={18} color={isTeam ? "#DB2777" : "#2F5BFF"} />
                </View>
              )}
              <View className="flex-1">
                <Text className="text-ink font-bold text-sm" numberOfLines={1}>{o.displayName}</Text>
                <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>{o.subtitle}</Text>
              </View>
              <View className="rounded-full px-2 py-1" style={{ backgroundColor: isTeam ? "#FDF2F8" : colors.infoLight }}>
                <Text className="text-[10px] font-bold" style={{ color: isTeam ? "#DB2777" : "#2F5BFF" }}>{isTeam ? "Team" : "Player"}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// A sent message's text with its @tags in bold Blaze — tapping a player
// opens their profile, a team opens that team.
function TaggedMessageText({
  body,
  mentions,
  color,
  mentionColor,
  onPressMention,
}: {
  body: string;
  mentions: Mention[] | null | undefined;
  color: string;
  mentionColor: string;
  onPressMention: (mention: Mention) => void;
}) {
  const segments = splitTextWithMentions(body, mentions);
  return (
    <Text style={{ fontSize: 13.5, lineHeight: 19, color }}>
      {segments.map((segment, i) =>
        segment.type === "mention" ? (
          <Text
            key={i}
            onPress={() => onPressMention(segment.mention)}
            style={{ fontWeight: "800", color: mentionColor }}
          >
            {segment.text}
          </Text>
        ) : (
          <Text key={i}>{segment.text}</Text>
        )
      )}
    </Text>
  );
}

function MessageBubble({
  message,
  isOwn,
  parent,
  isHighlighted,
  viewerId,
  onLongPress,
  onReply,
  onDelete,
  onJumpToParent,
  onPressAvatar,
  onPressMention,
}: {
  message: GameMessage;
  isOwn: boolean;
  parent: GameMessage | null;
  isHighlighted: boolean;
  viewerId: string | undefined;
  onLongPress: () => void;
  onReply: () => void;
  onDelete: () => void;
  onJumpToParent: () => void;
  onPressAvatar: () => void;
  onPressMention: (mention: Mention) => void;
}) {
  const name = message.profiles?.full_name ?? "Player";
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join("") || "?";
  const isDeleted = !!message.deleted_at;
  const avatarBg = ["#2F5BFF", "#C2370A", "#15803D", "#6D28D9", "#B45309", "#0369A1", "#BE185D"][name.length % 7];

  // Brandbook chat bubble: small initials avatar, white (others) or Blaze
  // (own) bubble with the sender name, and Reply + time inside it.
  return (
    <Pressable
      onLongPress={isDeleted ? undefined : onLongPress}
      className={`flex-row px-4 py-1.5 ${isOwn ? "justify-end" : "justify-start"}`}
      style={{ gap: 8, alignItems: "flex-end" }}
    >
      {!isOwn && (
        <Pressable onPress={onPressAvatar}>
          {message.profiles?.avatar ? (
            <Image source={{ uri: message.profiles.avatar }} style={{ width: 30, height: 30, borderRadius: 15 }} />
          ) : (
            <View className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: avatarBg }}>
              <Text style={{ color: "#FFFFFF", fontSize: 10.5 }} className="font-extrabold">{initials}</Text>
            </View>
          )}
        </Pressable>
      )}
      <View style={{ maxWidth: "76%" }}>
        {!isDeleted && message.poll_id ? (
          <PollMessageCard pollId={message.poll_id} fallbackQuestion={message.message} viewerId={viewerId} />
        ) : (
          <OnPrimaryContext.Provider value={isOwn && !isDeleted}>
            <View
              style={{
                paddingHorizontal: 12,
                paddingTop: 9,
                paddingBottom: 7,
                borderRadius: 16,
                borderBottomRightRadius: isOwn ? 6 : 16,
                borderBottomLeftRadius: isOwn ? 16 : 6,
                backgroundColor: isOwn && !isDeleted ? colors.primary : colors.surface,
                borderWidth: isHighlighted ? 2 : isOwn && !isDeleted ? 0 : 1,
                borderColor: isHighlighted ? colors.ember : colors.border,
                ...cardShadow,
              }}
            >
              {isOwn && !isDeleted ? <SunsetBackdrop radius={16} /> : null}
              {!isOwn && !isDeleted && (
                <Text className="font-bold" style={{ fontSize: 11.5, color: colors.primaryDark, marginBottom: 2 }} numberOfLines={1}>
                  {name}
                </Text>
              )}
              {isDeleted ? (
                <Text className="text-muted" style={{ fontSize: 13, fontStyle: "italic" }}>
                  This message was deleted
                </Text>
              ) : (
                <>
                  {parent && <QuotedPreview parent={parent} isOwn={isOwn} onPress={onJumpToParent} />}
                  {message.mentions && message.mentions.length > 0 ? (
                    <TaggedMessageText
                      body={message.message}
                      mentions={message.mentions}
                      color={isOwn ? colors.onPrimary : colors.ink}
                      mentionColor={isOwn ? colors.onPrimary : colors.primaryDark}
                      onPressMention={onPressMention}
                    />
                  ) : (
                    <Text style={{ fontSize: 13.5, lineHeight: 19, color: isOwn ? colors.onPrimary : colors.ink }}>{message.message}</Text>
                  )}
                </>
              )}
              <View className="flex-row items-center justify-end" style={{ gap: 8, marginTop: 4 }}>
                {!isDeleted && (
                  <Pressable onPress={onReply} hitSlop={8}>
                    <Text className="font-bold" style={{ fontSize: 10.5, color: isOwn ? colors.onPrimary : colors.primaryDark }}>Reply</Text>
                  </Pressable>
                )}
                <Text style={{ fontSize: 10, color: isOwn && !isDeleted ? "rgba(11,11,20,0.65)" : colors.muted }}>{formatMessageTime(message.created_at)}</Text>
                {isOwn && !isDeleted && <Ionicons name="checkmark-done" size={13} color={colors.onPrimary} />}
                {isOwn && !isDeleted && (
                  <Pressable onPress={onDelete} hitSlop={8}>
                    <Ionicons name="trash-outline" size={12} color={colors.onPrimary} />
                  </Pressable>
                )}
              </View>
            </View>
          </OnPrimaryContext.Provider>
        )}
      </View>
    </Pressable>
  );
}

export default function GameChatScreen() {
  const { params } = useRoute<ChatRoute>();
  const navigation = useNavigation<Nav>();
  const memberLabel = params.isTournament ? "tournament members" : "game members";
  const sportIconInfo = getSportIcon(params.sportName ?? "");
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const listRef = useRef<FlatList>(null);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<GameMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [seenByTarget, setSeenByTarget] = useState<GameMessage | null>(null);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  // @tagging: where the cursor is (to find the "@name" being typed), a
  // one-off cursor move after inserting a tag, and which players/teams were
  // actually picked from the list. The text box itself stays plain.
  const [cursor, setCursor] = useState({ start: 0, end: 0 });
  const [forcedSelection, setForcedSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const [confirmedTags, setConfirmedTags] = useState<MentionCandidate[]>([]);
  const [justInsertedEnd, setJustInsertedEnd] = useState<number | null>(null);

  const { data: allMessages, isLoading, error } = useGameMessages(params.gameId);
  const sendMessage = useSendGameMessage(params.gameId);
  const createPoll = useCreatePoll();
  const { data: blockedIds } = useBlockedUserIds(userId);
  const reportMessage = useReportMessage();
  const blockUser = useBlockUser(userId);
  const qc = useQueryClient();

  const messages = (allMessages ?? []).filter((m) => !blockedIds?.has(m.sender_id));

  // Who can be tagged: this game's teams and everyone on them / in it.
  const { data: game } = useGameDetail(params.gameId);
  const { data: teams } = useTournamentTeams(params.gameId);
  const localTagOptions = useMemo<TagOption[]>(() => {
    const out: TagOption[] = [];
    const seenPlayers = new Set<string>();
    const addPlayer = (id: string | null | undefined, name: string | null | undefined, avatar: string | null | undefined, subtitle: string) => {
      if (!id || !name || seenPlayers.has(id)) return;
      seenPlayers.add(id);
      out.push({ entityType: "player", entityId: id, displayName: name, subtitle, avatar: avatar ?? null });
    };
    for (const t of teams ?? []) {
      if (t.status === "REJECTED") continue;
      const joined = t.tournament_team_members.filter((m) => m.status === "JOINED");
      const name = soloAwareTeamName(t.name, t.tournament_team_members.map((m) => ({ status: m.status, full_name: m.profiles?.full_name })));
      out.push({
        entityType: "team",
        entityId: t.id,
        displayName: name,
        // A one-player team shows by its player's name (as everywhere else),
        // so name the slot too.
        subtitle: `${name === t.name ? "Team" : t.name} · ${joined.length} player${joined.length === 1 ? "" : "s"}`,
        avatar: null,
      });
    }
    for (const t of teams ?? []) {
      if (t.status === "REJECTED") continue;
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

  const rawTrigger = findActiveMentionTrigger(draft, cursor.start);
  const tagMentions = computeMentions(draft, confirmedTags);
  const cursorInConfirmedTag = !!rawTrigger && tagMentions.some((m) => m.startIndex === rawTrigger.atIndex);
  const tagTrigger = rawTrigger && (cursor.start === justInsertedEnd || cursorInConfirmedTag) ? null : rawTrigger;
  const tagQuery = tagTrigger?.query ?? "";
  // Any other player in the app, by name, once at least 2 letters are typed.
  const { data: playerSearch } = useMentionSearch(tagQuery.trim().length >= 2 ? tagQuery : "", "player");
  const tagOptions = useMemo<TagOption[]>(() => {
    if (!tagTrigger) return [];
    const q = tagQuery.trim();
    const local = q
      ? rankByQuery(
          localTagOptions.filter((o) => o.displayName.toLowerCase().includes(q.toLowerCase())),
          q
        )
      : localTagOptions;
    const localIds = new Set(local.map((o) => `${o.entityType}:${o.entityId}`));
    const others = (playerSearch ?? [])
      .filter((p) => p.entityId !== userId && !localIds.has(`player:${p.entityId}`) && !localTagOptions.some((o) => o.entityId === p.entityId))
      .map((p) => ({ entityType: "player" as const, entityId: p.entityId, displayName: p.displayName, subtitle: "Player", avatar: p.avatar ?? null }));
    return [...local, ...others].slice(0, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagTrigger?.atIndex, tagQuery, localTagOptions, playerSearch, userId]);

  const handleChangeDraft = (next: string) => {
    setDraft(next);
    setJustInsertedEnd(null);
  };

  const handleSelectTag = (option: TagOption) => {
    if (!tagTrigger) return;
    const result = insertMention(draft, tagTrigger, cursor.end, option);
    setDraft(result.text);
    setCursor({ start: result.cursor, end: result.cursor });
    setForcedSelection({ start: result.cursor, end: result.cursor });
    setJustInsertedEnd(result.cursor);
    setConfirmedTags((prev) => [...prev, { entityType: option.entityType, entityId: option.entityId, displayName: option.displayName }]);
  };

  const handlePressMention = (mention: Mention) => {
    if (mention.entityType === "player") {
      navigation.navigate("PlayerProfile", { userId: mention.entityId });
    } else if (mention.entityType === "team") {
      navigation.navigate("TournamentTeamDetail", { gameId: params.gameId, teamId: mention.entityId });
    }
  };
  const deleteMessage = useDeleteChatMessage("game", params.gameId);
  const { data: seenBy, isLoading: seenByLoading } = useSeenBy(
    "game",
    params.gameId,
    seenByTarget?.created_at,
    seenByTarget?.sender_id ?? "",
    !!seenByTarget
  );

  const handleDelete = (message: GameMessage) => {
    Alert.alert("Delete Message", "Delete this message? This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          deleteMessage.mutate(message.id, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete message.")),
          }),
      },
    ]);
  };

  // FlatList can't jump straight to an index it hasn't measured yet (common
  // for a message further up an active chat) — scrollToIndex then just
  // throws instead of scrolling. onScrollToIndexFailed's job is to recover:
  // jump to the estimated offset first (forcing those rows to render/
  // measure), then retry the precise scroll once they have. Briefly
  // highlighting the landed-on message (like WhatsApp) makes it obvious
  // which one it jumped to, since it's easy to lose track of a scroll.
  const handleJumpToParent = (parentId: string) => {
    const index = messages.findIndex((m) => m.id === parentId);
    if (index < 0) return;
    listRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
    setHighlightedId(parentId);
    setTimeout(() => setHighlightedId((cur) => (cur === parentId ? null : cur)), 1500);
  };

  const handleScrollToIndexFailed = (info: { index: number; averageItemLength: number }) => {
    listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: false });
    setTimeout(() => {
      listRef.current?.scrollToIndex({ index: info.index, animated: true, viewPosition: 0.5 });
    }, 100);
  };

  // Marks the chat read on open, and again whenever a new message arrives
  // (via realtime) while this screen stays mounted — otherwise the unread
  // badge on GameDetailScreen would only clear the *next* time you open it.
  useEffect(() => {
    if (!userId || !messages || messages.length === 0) return;
    markGameChatRead(params.gameId, userId).then(() => {
      qc.invalidateQueries({ queryKey: ["gameChatUnread", params.gameId, userId] });
    });
  }, [params.gameId, userId, messages?.length, qc]);

  const handleSend = () => {
    const text = draft.trim();
    if (!text || !userId) return;
    if (containsObjectionableContent(text)) {
      Alert.alert("Message not sent", "Your message contains language that violates our community guidelines.");
      return;
    }
    // Worked out against the trimmed text, since trimming shifts positions.
    const mentions = computeMentions(text, confirmedTags);
    const tagsBeforeSend = confirmedTags;
    setDraft("");
    setConfirmedTags([]);
    setJustInsertedEnd(null);
    const parentId = replyTarget?.id;
    setReplyTarget(null);
    sendMessage.mutate(
      { senderId: userId, message: text, parentId, mentions },
      {
        onError: (err) => {
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send message."));
          setDraft(text);
          setConfirmedTags(tagsBeforeSend);
        },
      }
    );
  };

  // The poll is 2 inserts (poll row, then its options) before it's actually
  // attachable to a message — create it first, then send the triggering
  // message with its id, same as any other message (just with poll_id set
  // instead of nothing).
  const handleCreatePoll = (question: string, options: string[]) => {
    if (!userId) return;
    createPoll.mutate(
      { question, options, createdBy: userId },
      {
        onSuccess: (pollId) => {
          setPollModalOpen(false);
          sendMessage.mutate(
            { senderId: userId, message: `📊 ${question}`, pollId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not post the poll.")) }
          );
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create the poll.")),
      }
    );
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: colors.background, position: "relative" }}
      // "height" was never actually proven to work for this layout — every
      // other Android screen using it (CreateGameScreen, etc.) has no fixed
      // bottom bar; their bottom action lives in the header. This screen's
      // composer is a fixed sibling below the FlatList, so it needs "padding"
      // (pushes the whole column, composer included, up together) on both
      // platforms rather than a height recalculation.
      behavior="padding"
      // Android draws this screen under the status bar already, so an
      // extra status-bar offset there left a gap above the keyboard.
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
    >
      {/* Decorative sport watermark, behind header + message list */}
      <MaterialCommunityIcons
        name={sportIconInfo.icon}
        size={220}
        color={colors.primary}
        style={{ position: "absolute", right: -50, top: -10, opacity: 0.08, transform: [{ rotate: "12deg" }] }}
        pointerEvents="none"
      />
      <MaterialCommunityIcons
        name={sportIconInfo.icon}
        size={130}
        color={colors.primary}
        style={{ position: "absolute", right: 10, bottom: 130, opacity: 0.07, transform: [{ rotate: "-18deg" }] }}
        pointerEvents="none"
      />

      {/* Header */}
      <BrandHeader className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 16 }}>
        <BrandIconButton onPress={() => navigation.goBack()} />
        <View className="flex-1" style={{ marginLeft: 12 }}>
          <Text className="text-ink font-black" style={{ fontSize: 23 }} numberOfLines={1}>
            {params.isTournament ? "Tournament Chat" : "Game Chat"}
          </Text>
          {params.gameTitle ? (
            <View className="flex-row items-center mt-1" style={{ gap: 5 }}>
              <MaterialCommunityIcons name={sportIconInfo.icon} size={13} color={sportIconInfo.fg} />
              <Text className="text-ink text-sm font-semibold" numberOfLines={1}>
                {params.gameTitle}
              </Text>
            </View>
          ) : null}
        </View>
      </BrandHeader>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-ink font-semibold text-base mb-2">Couldn't load chat</Text>
          <Text className="text-muted text-sm text-center">
            {getFriendlyErrorMessage(error, "Please try again.")}
          </Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          className="flex-1"
          data={messages}
          keyExtractor={(m) => m.id}
          onScrollToIndexFailed={handleScrollToIndexFailed}
          renderItem={({ item }) => (
            <MessageBubble
              message={item}
              isOwn={item.sender_id === userId}
              parent={item.parent_id ? (messages.find((m) => m.id === item.parent_id) ?? null) : null}
              isHighlighted={item.id === highlightedId}
              viewerId={userId}
              onReply={() => setReplyTarget(item)}
              onDelete={() => handleDelete(item)}
              onJumpToParent={() => item.parent_id && handleJumpToParent(item.parent_id)}
              onPressAvatar={() => navigation.navigate("PlayerProfile", { userId: item.sender_id })}
              onPressMention={handlePressMention}
              onLongPress={() => {
                if (!userId) return;
                if (item.sender_id === userId) {
                  setSeenByTarget(item);
                  return;
                }
                showReportBlockActions({
                  targetName: item.profiles?.full_name ?? "this player",
                  onReport: (reason) => {
                    reportMessage.mutate(
                      {
                        reporterId: userId,
                        reportedUserId: item.sender_id,
                        source: "game_message",
                        sourceId: item.id,
                        contextId: params.gameId,
                        messageSnapshot: item.message,
                        reason,
                      },
                      {
                        onSuccess: () => Alert.alert("Reported", "Thanks — we'll review this message."),
                        onError: (err) =>
                          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not submit report.")),
                      }
                    );
                  },
                  onBlock: () => {
                    blockUser.mutate(item.sender_id, {
                      onError: (err) =>
                        Alert.alert("Error", getFriendlyErrorMessage(err, "Could not block user.")),
                    });
                  },
                });
              }}
            />
          )}
          contentContainerStyle={{ paddingVertical: 12, flexGrow: 1 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-6">
              <View
                className="items-center justify-center rounded-full mb-3"
                style={{ width: 88, height: 88, backgroundColor: colors.primaryLight }}
              >
                <ChatIcon size={40} />
              </View>
              <Text className="text-muted text-sm text-center">
                No messages yet. Say hi to the {memberLabel}!
              </Text>
            </View>
          }
        />
      )}

      {/* Reply preview — cleared on send or dismissed manually. */}
      {replyTarget && (
        <View className="flex-row items-center justify-between px-4 py-2 border-t border-border bg-primary-light">
          <View className="flex-1 mr-2">
            <Text className="text-primary text-xs font-semibold" numberOfLines={1}>
              Replying to {replyTarget.profiles?.full_name ?? "Player"}
            </Text>
            <Text className="text-muted text-xs" numberOfLines={1}>
              {replyTarget.message}
            </Text>
          </View>
          <Pressable onPress={() => setReplyTarget(null)} hitSlop={8}>
            <Ionicons name="close" size={18} color={colors.primary} />
          </Pressable>
        </View>
      )}

      {/* @tag suggestions — players and teams. */}
      <TagSuggestions options={tagOptions} onSelect={handleSelectTag} />

      {/* Composer */}
      <View
        className="flex-row items-center px-3 py-2.5"
        style={{
          paddingBottom: insets.bottom,
          gap: 8,
          backgroundColor: colors.surface,
          borderTopLeftRadius: 22,
          borderTopRightRadius: 22,
          ...cardShadow,
        }}
      >
        <Pressable
          onPress={() => setPollModalOpen(true)}
          className="items-center justify-center rounded-full"
          style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
        >
          <Ionicons name="bar-chart-outline" size={19} color={colors.primary} />
        </Pressable>
        <TextInput
          value={draft}
          onChangeText={handleChangeDraft}
          onSelectionChange={(e) => {
            setCursor(e.nativeEvent.selection);
            setForcedSelection(undefined);
          }}
          selection={forcedSelection}
          placeholder={`Message the ${memberLabel}... (@ to tag)`}
          placeholderTextColor={colors.muted}
          className="flex-1 border border-border rounded-2xl px-4 py-2.5 text-ink"
          style={{ maxHeight: 140, textAlignVertical: "top" }}
          maxLength={500}
          multiline
        />
        <Pressable
          onPress={handleSend}
          disabled={!draft.trim() || sendMessage.isPending}
          style={draft.trim() ? cardShadow : undefined}
        >
          {draft.trim() ? (
            <GradientFill className="w-11 h-11 rounded-full items-center justify-center">
              <Ionicons name="send" size={17} color="white" />
            </GradientFill>
          ) : (
            <View className="w-11 h-11 rounded-full items-center justify-center bg-gray-200">
              <Ionicons name="send" size={17} color="white" />
            </View>
          )}
        </Pressable>
      </View>

      <SeenByModal
        visible={!!seenByTarget}
        onClose={() => setSeenByTarget(null)}
        seenBy={seenBy ?? []}
        isLoading={seenByLoading}
        onPressUser={(id) => navigation.navigate("PlayerProfile", { userId: id })}
      />

      <PollCreateModal
        visible={pollModalOpen}
        onClose={() => setPollModalOpen(false)}
        onCreate={handleCreatePoll}
        creating={createPoll.isPending || sendMessage.isPending}
      />

    </KeyboardAvoidingView>
  );
}
