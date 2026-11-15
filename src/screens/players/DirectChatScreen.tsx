import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  Pressable,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
} from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { useDirectMessages, useSendDirectMessage } from "../../hooks/useDirectMessages";
import { useOtherParticipant } from "../../hooks/useFriends";
import { useDeleteChatMessage } from "../../hooks/useChatThread";
import { useSeenBy } from "../../hooks/useChatReads";
import { useBlockUser, useReportMessage } from "../../hooks/useModeration";
import { showReportBlockActions } from "../../lib/moderationActions";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import { markDirectChatRead, type DirectMessage } from "../../lib/api/directMessages";
import ChatIcon from "../../components/ChatIcon";
import SeenByModal from "../../components/SeenByModal";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import GradientFill from "../../components/GradientFill";
import { containsObjectionableContent } from "../../lib/contentFilter";

type ChatRoute = RouteProp<ProfileStackParamList, "DirectChat">;
type Nav = NativeStackNavigationProp<ProfileStackParamList, "DirectChat">;

function formatMessageTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

// Same WhatsApp-style quoted-reply box every other chat kind in this app
// uses (see GameChatScreen's QuotedPreview).
function QuotedPreview({ parent, isOwn, onPress }: { parent: DirectMessage; isOwn: boolean; onPress: () => void }) {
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

function BubbleFill({ isOwn, highlighted, children }: { isOwn: boolean; highlighted?: boolean; children: ReactNode }) {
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

function MessageBubble({
  message,
  isOwn,
  parent,
  isHighlighted,
  onLongPress,
  onReply,
  onDelete,
  onJumpToParent,
}: {
  message: DirectMessage;
  isOwn: boolean;
  parent: DirectMessage | null;
  isHighlighted: boolean;
  onLongPress: () => void;
  onReply: () => void;
  onDelete: () => void;
  onJumpToParent: () => void;
}) {
  const name = message.profiles?.full_name ?? "Player";
  const initials = name.charAt(0).toUpperCase();
  const isDeleted = !!message.deleted_at;

  return (
    <Pressable
      onLongPress={isDeleted ? undefined : onLongPress}
      className={`flex-row px-4 py-1.5 ${isOwn ? "justify-end" : "justify-start"}`}
      style={{ gap: 8 }}
    >
      {!isOwn && (
        message.profiles?.avatar ? (
          <Image source={{ uri: message.profiles.avatar }} className="w-11 h-11 rounded-full bg-primary-light" />
        ) : (
          <View className="w-11 h-11 rounded-full bg-primary-light items-center justify-center">
            <Text className="text-primary font-bold text-sm">{initials}</Text>
          </View>
        )
      )}
      <View style={{ maxWidth: "75%" }}>
        <View style={{ position: "relative" }}>
          <BubbleFill isOwn={isOwn} highlighted={isHighlighted}>
            {isDeleted ? (
              <Text className={`text-sm ${isOwn ? "text-jazba-white/80" : "text-muted"}`} style={{ fontStyle: "italic" }}>
                This message was deleted
              </Text>
            ) : (
              <>
                {parent && <QuotedPreview parent={parent} isOwn={isOwn} onPress={onJumpToParent} />}
                <Text className={isOwn ? "text-jazba-white text-sm" : "text-ink text-sm"}>{message.message}</Text>
              </>
            )}
          </BubbleFill>
          {isOwn && !isDeleted && (
            <View
              className="items-center justify-center rounded-full"
              style={{ position: "absolute", right: -6, bottom: -6, width: 20, height: 20, backgroundColor: colors.surface, ...cardShadow }}
            >
              <Ionicons name="checkmark-done" size={12} color={colors.primary} />
            </View>
          )}
        </View>
        {!isDeleted && (
          <View className={`flex-row items-center mt-1 ${isOwn ? "justify-end mr-1" : "ml-1"}`} style={{ gap: 12 }}>
            <Text className="text-muted text-xs">{formatMessageTime(message.created_at)}</Text>
            <Pressable onPress={onReply} hitSlop={8}>
              <Text className="text-primary text-xs font-medium">Reply</Text>
            </Pressable>
            {isOwn && (
              <Pressable onPress={onDelete} hitSlop={8}>
                <Ionicons name="trash-outline" size={13} color={colors.muted} />
              </Pressable>
            )}
          </View>
        )}
      </View>
    </Pressable>
  );
}

export default function DirectChatScreen() {
  const { params } = useRoute<ChatRoute>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const listRef = useRef<FlatList>(null);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<DirectMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [seenByTarget, setSeenByTarget] = useState<DirectMessage | null>(null);

  // A notification tap only carries friendshipId — resolve who the other
  // participant is in that case (navigating here from PlayerProfileScreen
  // already passes it).
  const { data: resolvedParticipant } = useOtherParticipant(params.friendshipId, userId, !params.otherUserId);
  const otherUserId = params.otherUserId ?? resolvedParticipant?.userId;
  const otherUserName = params.otherUserName ?? resolvedParticipant?.fullName ?? "Player";

  const { data: allMessages, isLoading, error } = useDirectMessages(params.friendshipId);
  const sendMessage = useSendDirectMessage(params.friendshipId);
  const reportMessage = useReportMessage();
  const blockUser = useBlockUser(userId);
  const qc = useQueryClient();

  const messages = allMessages ?? [];
  const deleteMessage = useDeleteChatMessage("direct", params.friendshipId);
  const { data: seenBy, isLoading: seenByLoading } = useSeenBy(
    "direct",
    params.friendshipId,
    seenByTarget?.created_at,
    seenByTarget?.sender_id ?? "",
    !!seenByTarget
  );

  const handleDelete = (message: DirectMessage) => {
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

  useEffect(() => {
    if (!userId || !messages || messages.length === 0) return;
    markDirectChatRead(params.friendshipId, userId).then(() => {
      qc.invalidateQueries({ queryKey: ["directChatUnread", params.friendshipId, userId] });
    });
  }, [params.friendshipId, userId, messages?.length, qc]);

  const handleSend = () => {
    const text = draft.trim();
    if (!text || !userId) return;
    if (containsObjectionableContent(text)) {
      Alert.alert("Message not sent", "Your message contains language that violates our community guidelines.");
      return;
    }
    setDraft("");
    const parentId = replyTarget?.id;
    setReplyTarget(null);
    sendMessage.mutate(
      { senderId: userId, message: text, parentId },
      {
        onError: (err) => {
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send message."));
          setDraft(text);
        },
      }
    );
  };

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: colors.background, position: "relative" }}
      behavior="padding"
      keyboardVerticalOffset={insets.top}
    >
      {/* Header */}
      <View className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 16 }}>
        <Pressable
          onPress={() => navigation.goBack()}
          className="items-center justify-center bg-surface rounded-full mr-3"
          style={{ width: 44, height: 44, ...cardShadow }}
        >
          <Ionicons name="arrow-back" size={20} color={colors.ink} />
        </Pressable>
        <Pressable
          className="flex-1 flex-row items-center"
          style={{ gap: 10 }}
          disabled={!otherUserId}
          onPress={() => otherUserId && navigation.navigate("PlayerProfile", { userId: otherUserId })}
        >
          <View className="w-10 h-10 rounded-full bg-primary-light items-center justify-center overflow-hidden">
            {resolvedParticipant?.avatar ? (
              <Image source={{ uri: resolvedParticipant.avatar }} className="w-10 h-10" />
            ) : (
              <Text className="text-primary font-bold text-sm">{otherUserName.charAt(0).toUpperCase()}</Text>
            )}
          </View>
          <Text className="font-extrabold text-ink" style={{ fontSize: 18 }} numberOfLines={1}>
            {otherUserName}
          </Text>
        </Pressable>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-ink font-semibold text-base mb-2">Couldn't load chat</Text>
          <Text className="text-muted text-sm text-center">{getFriendlyErrorMessage(error, "Please try again.")}</Text>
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
              onReply={() => setReplyTarget(item)}
              onDelete={() => handleDelete(item)}
              onJumpToParent={() => item.parent_id && handleJumpToParent(item.parent_id)}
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
                        source: "direct_message",
                        sourceId: item.id,
                        contextId: params.friendshipId,
                        messageSnapshot: item.message,
                        reason,
                      },
                      {
                        onSuccess: () => Alert.alert("Reported", "Thanks — we'll review this message."),
                        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not submit report.")),
                      }
                    );
                  },
                  onBlock: () => {
                    blockUser.mutate(item.sender_id, {
                      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not block user.")),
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
              <Text className="text-muted text-sm text-center">No messages yet. Say hi to {otherUserName}!</Text>
            </View>
          }
        />
      )}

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

      {/* Composer */}
      <View
        className="flex-row items-center px-3 py-2.5"
        style={{ paddingBottom: insets.bottom, gap: 8, backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, ...cardShadow }}
      >
        <TextInput
          value={draft}
          onChangeText={setDraft}
          placeholder={`Message ${otherUserName}...`}
          placeholderTextColor={colors.muted}
          className="flex-1 border border-border rounded-2xl px-4 py-2.5 text-ink"
          style={{ maxHeight: 140, textAlignVertical: "top" }}
          maxLength={500}
          multiline
        />
        <Pressable onPress={handleSend} disabled={!draft.trim() || sendMessage.isPending} style={draft.trim() ? cardShadow : undefined}>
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
    </KeyboardAvoidingView>
  );
}
