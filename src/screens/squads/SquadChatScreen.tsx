import { useEffect, useRef, useState } from "react";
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
} from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useSquadMessages, useSendSquadMessage } from "../../hooks/useSquadMessages";
import { useSquadDetail } from "../../hooks/useSquads";
import { useDeleteChatMessage } from "../../hooks/useChatThread";
import { useSeenBy } from "../../hooks/useChatReads";
import { useBlockedUserIds, useBlockUser, useReportMessage } from "../../hooks/useModeration";
import { showReportBlockActions } from "../../lib/moderationActions";
import { useAuthStore } from "../../store/authStore";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import { colors, cardShadow } from "../../constants/theme";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import type { SquadsStackParamList } from "../../navigation/SquadsStackNavigator";
import { markSquadChatRead, type SquadMessage } from "../../lib/api/squadMessages";
import ChatIcon from "../../components/ChatIcon";
import {
  ChatTagSuggestions,
  TaggedMessageText,
  useChatTagging,
  useChatImageDraft,
  ChatPhotoButton,
  ChatImageDraftPreview,
  ChatMessagePhoto,
  ChatImageViewer,
  messagePreviewText,
} from "../../components/ChatExtras";
import { useChatTagOptions } from "../../hooks/useChatMembers";
import { uploadChatImage, type ChatImageUpload } from "../../lib/chatImages";
import type { Mention } from "../../lib/mentionParser";
import SeenByModal from "../../components/SeenByModal";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import PollCreateModal from "../../components/PollCreateModal";
import PollMessageCard from "../../components/PollMessageCard";
import { useCreatePoll } from "../../hooks/usePolls";
import { containsObjectionableContent } from "../../lib/contentFilter";
import { PlayerRatingWrap } from "../../components/RatingBadge";

type ChatRoute = RouteProp<SquadsStackParamList, "SquadChat">;
type Nav = NativeStackNavigationProp<SquadsStackParamList, "SquadChat">;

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
function QuotedPreview({ parent, isOwn, onPress }: { parent: SquadMessage; isOwn: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="rounded-lg px-2.5 py-1.5 mb-1"
      style={{ backgroundColor: isOwn ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.05)", borderLeftWidth: 3, borderLeftColor: isOwn ? "white" : colors.primary }}
    >
      <Text className={`text-xs font-semibold ${isOwn ? "text-jazba-white" : "text-primary"}`} numberOfLines={1}>
        {parent.profiles?.full_name ?? "Member"}
      </Text>
      <Text className={`text-xs ${isOwn ? "text-jazba-white/80" : "text-muted"}`} numberOfLines={1} style={parent.deleted_at ? { fontStyle: "italic" } : undefined}>
        {parent.deleted_at ? "This message was deleted" : messagePreviewText(parent)}
      </Text>
    </Pressable>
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
  onOpenImage,
}: {
  message: SquadMessage;
  isOwn: boolean;
  parent: SquadMessage | null;
  isHighlighted: boolean;
  viewerId: string | undefined;
  onLongPress: () => void;
  onReply: () => void;
  onDelete: () => void;
  onJumpToParent: () => void;
  onPressAvatar: () => void;
  onPressMention: (mention: Mention) => void;
  onOpenImage: (uri: string) => void;
}) {
  const name = message.profiles?.full_name ?? "Member";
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
          <PlayerRatingWrap userId={message.sender_id} size={30}>
          {message.profiles?.avatar ? (
            <Image source={{ uri: message.profiles.avatar }} style={{ width: 30, height: 30, borderRadius: 15 }} />
          ) : (
            <View className="items-center justify-center" style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: avatarBg }}>
              <Text style={{ color: "#FFFFFF", fontSize: 10.5 }} className="font-extrabold">{initials}</Text>
            </View>
          )}
          </PlayerRatingWrap>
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
                  <ChatMessagePhoto message={message} isOwn={isOwn} onOpen={onOpenImage} />
                  {!message.message.trim() ? null : message.mentions && message.mentions.length > 0 ? (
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

export default function SquadChatScreen() {
  const { params } = useRoute<ChatRoute>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const listRef = useRef<FlatList>(null);
  // Draft text + @tags (players and "@all").
  const tagOptionsAll = useChatTagOptions("squad", params.squadId, userId);
  const tagging = useChatTagging(tagOptionsAll);
  const draft = tagging.draft;
  const imageDraft = useChatImageDraft();
  const [uploadingImage, setUploadingImage] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [replyTarget, setReplyTarget] = useState<SquadMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [seenByTarget, setSeenByTarget] = useState<SquadMessage | null>(null);
  const [pollModalOpen, setPollModalOpen] = useState(false);

  const { data: allMessages, isLoading, error } = useSquadMessages(params.squadId);
  // Usually already warm from SquadDetailScreen (the screen this one is
  // always entered from) — this screen itself only needs the one word.
  const { data: squadDetail } = useSquadDetail(params.squadId);
  const groupNoun = squadDetail?.group_type === "club" ? "club" : squadDetail?.group_type === "training_camp" ? "training camp" : squadDetail?.group_type === "team" ? "team" : "group";
  const chatTitle = squadDetail?.group_type === "club" ? "Club Chat" : squadDetail?.group_type === "training_camp" ? "Training Camp Chat" : squadDetail?.group_type === "team" ? "Team Chat" : "Group Chat";
  const sendMessage = useSendSquadMessage(params.squadId);
  const createPoll = useCreatePoll();
  const { data: blockedIds } = useBlockedUserIds(userId);
  const reportMessage = useReportMessage();
  const blockUser = useBlockUser(userId);
  const qc = useQueryClient();

  const messages = (allMessages ?? []).filter((m) => !blockedIds?.has(m.sender_id));
  const deleteMessage = useDeleteChatMessage("squad", params.squadId);
  const { data: seenBy, isLoading: seenByLoading } = useSeenBy(
    "squad",
    params.squadId,
    seenByTarget?.created_at,
    seenByTarget?.sender_id ?? "",
    !!seenByTarget
  );

  const handleDelete = (message: SquadMessage) => {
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
  // badge on SquadDetailScreen would only clear the *next* time you open it.
  useEffect(() => {
    if (!userId || !messages || messages.length === 0) return;
    markSquadChatRead(params.squadId, userId).then(() => {
      qc.invalidateQueries({ queryKey: ["squadChatUnread", params.squadId, userId] });
    });
  }, [params.squadId, userId, messages?.length, qc]);

  const handleSend = async () => {
    const text = draft.trim();
    const pickedImage = imageDraft.asset;
    if ((!text && !pickedImage) || !userId || uploadingImage) return;
    if (text && containsObjectionableContent(text)) {
      Alert.alert("Message not sent", "Your message contains language that violates our community guidelines.");
      return;
    }
    // Worked out against the trimmed text, since trimming shifts positions.
    const mentions = tagging.mentionsFor(text);
    // Photo first (compressed + uploaded), then the message carrying it.
    let image: ChatImageUpload | undefined;
    if (pickedImage) {
      setUploadingImage(true);
      try {
        image = await uploadChatImage(pickedImage, userId);
      } catch (err) {
        setUploadingImage(false);
        Alert.alert("Photo not sent", getFriendlyErrorMessage(err, "Could not upload the photo. Try again."));
        return;
      }
      setUploadingImage(false);
      imageDraft.clear();
    }
    const before = tagging.clear();
    const parentId = replyTarget?.id;
    setReplyTarget(null);
    sendMessage.mutate(
      { senderId: userId, message: text, parentId, mentions, image },
      {
        onError: (err) => {
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send message."));
          tagging.restore(before);
        },
      }
    );
  };

  const handlePressMention = (mention: Mention) => {
    if (mention.entityType === "player") navigation.navigate("PlayerProfile", { userId: mention.entityId });
  };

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
      // other Android screen using it (CreateSquadScreen, etc.) has no fixed
      // bottom bar; their bottom action lives in the header. This screen's
      // composer is a fixed sibling below the FlatList, so it needs "padding"
      // (pushes the whole column, composer included, up together) on both
      // platforms rather than a height recalculation.
      behavior="padding"
      // Android draws this screen under the status bar already, so an
      // extra status-bar offset there left a gap above the keyboard.
      keyboardVerticalOffset={Platform.OS === "ios" ? insets.top : 0}
    >
      {/* Decorative watermark, behind header + message list */}
      <MaterialCommunityIcons
        name="account-group"
        size={220}
        color={colors.primary}
        style={{ position: "absolute", right: -50, top: -10, opacity: 0.08, transform: [{ rotate: "12deg" }] }}
        pointerEvents="none"
      />
      <MaterialCommunityIcons
        name="account-group"
        size={130}
        color={colors.primary}
        style={{ position: "absolute", right: 10, bottom: 130, opacity: 0.07, transform: [{ rotate: "-18deg" }] }}
        pointerEvents="none"
      />

      {/* Header */}
      <BrandHeader className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 8 }}>
        <BrandIconButton onPress={() => navigation.goBack()} />
        <View className="flex-1" style={{ marginLeft: 12 }}>
          <Text className="text-ink font-black" style={{ fontSize: 23 }} numberOfLines={1}>
            {chatTitle}
          </Text>
          {params.squadName ? (
            <View className="flex-row items-center mt-1" style={{ gap: 5 }}>
              <MaterialCommunityIcons name="account-group" size={13} color={colors.primaryDark} />
              <Text className="text-ink text-sm font-semibold" numberOfLines={1}>
                {params.squadName}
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
              onOpenImage={setViewerUri}
              onLongPress={() => {
                if (!userId) return;
                if (item.sender_id === userId) {
                  setSeenByTarget(item);
                  return;
                }
                showReportBlockActions({
                  targetName: item.profiles?.full_name ?? "this member",
                  onReport: (reason) => {
                    reportMessage.mutate(
                      {
                        reporterId: userId,
                        reportedUserId: item.sender_id,
                        source: "squad_message",
                        sourceId: item.id,
                        contextId: params.squadId,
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
                No messages yet. Say hi to the {groupNoun}!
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
              Replying to {replyTarget.profiles?.full_name ?? "Member"}
            </Text>
            <Text className="text-muted text-xs" numberOfLines={1}>
              {messagePreviewText(replyTarget)}
            </Text>
          </View>
          <Pressable onPress={() => setReplyTarget(null)} hitSlop={8}>
            <Ionicons name="close" size={18} color={colors.primary} />
          </Pressable>
        </View>
      )}

      {/* @tag suggestions — "@all" and the members. */}
      <ChatTagSuggestions options={tagging.tagOptions} onSelect={tagging.selectTag} />

      {imageDraft.asset ? (
        <ChatImageDraftPreview uri={imageDraft.asset.uri} onRemove={imageDraft.clear} uploading={uploadingImage} />
      ) : null}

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
        <ChatPhotoButton onPress={imageDraft.pick} disabled={uploadingImage} />
        <TextInput
          value={draft}
          onChangeText={tagging.onChangeText}
          onSelectionChange={(e) => tagging.onSelectionChange(e.nativeEvent.selection)}
          selection={tagging.forcedSelection}
          placeholder={imageDraft.asset ? "Add a caption... (optional)" : `Message the ${groupNoun}... (@ to tag)`}
          placeholderTextColor={colors.muted}
          className="flex-1 border border-border rounded-2xl px-4 py-2.5 text-ink"
          style={{ maxHeight: 140, textAlignVertical: "top" }}
          maxLength={500}
          multiline
        />
        <Pressable
          onPress={handleSend}
          disabled={(!draft.trim() && !imageDraft.asset) || sendMessage.isPending || uploadingImage}
          style={draft.trim() || imageDraft.asset ? cardShadow : undefined}
        >
          {draft.trim() || imageDraft.asset ? (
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

      <ChatImageViewer uri={viewerUri} onClose={() => setViewerUri(null)} />

      <PollCreateModal
        visible={pollModalOpen}
        onClose={() => setPollModalOpen(false)}
        onCreate={handleCreatePoll}
        creating={createPoll.isPending || sendMessage.isPending}
      />

    </KeyboardAvoidingView>
  );
}
