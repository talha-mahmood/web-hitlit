import { useMemo, useState } from "react";
import { View, Text, Pressable, ScrollView, Modal, Alert } from "react-native";
import type * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Image from "./images/OptimizedImage";
import { colors, cardShadow } from "../constants/theme";
import {
  findActiveMentionTrigger,
  insertMention,
  computeMentions,
  splitTextWithMentions,
  rankByQuery,
  type Mention,
  type MentionCandidate,
} from "../lib/mentionParser";
import { pickChatImage, isChatImageExpired } from "../lib/chatImages";
import { PlayerRatingWrap } from "./RatingBadge";

// Shared by every group chat (game / tournament, team, club / training camp
// / team group, event): the @tag dropdown (players, teams, and "@all"), the
// tagged message text, and photo sharing (pick → preview → send, with an
// optional caption; photos disappear 24 hours after they're sent).

// ── @tagging ─────────────────────────────────────────────────────────────

// Someone (or some team, or everyone) that can be @tagged in this chat.
export type ChatTagOption = MentionCandidate & { subtitle: string; avatar: string | null };

// "@all" — tags (and notifies) everyone in the chat at once.
export function allTagOption(memberCount: number): ChatTagOption {
  return {
    entityType: "all",
    entityId: "all",
    displayName: "all",
    subtitle: `Tag all ${memberCount} member${memberCount === 1 ? "" : "s"} of this chat`,
    avatar: null,
  };
}

const TAG_STYLE: Record<string, { label: string; bg: string; fg: string; icon: keyof typeof MaterialCommunityIcons.glyphMap }> = {
  team: { label: "Team", bg: "#FDF2F8", fg: "#DB2777", icon: "shield-account" },
  all: { label: "Everyone", bg: "#FFF3EC", fg: "#C2370A", icon: "account-group" },
  player: { label: "Player", bg: "#EEF2FF", fg: "#2F5BFF", icon: "account" },
};

// The @tag dropdown above the composer.
export function ChatTagSuggestions({ options, onSelect }: { options: ChatTagOption[]; onSelect: (option: ChatTagOption) => void }) {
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
          const st = TAG_STYLE[o.entityType] ?? TAG_STYLE.player;
          const isPlayer = o.entityType === "player";
          return (
            <Pressable
              key={`${o.entityType}:${o.entityId}`}
              onPress={() => onSelect(o)}
              className="flex-row items-center px-3 py-2.5"
              style={{ gap: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
            >
              <PlayerRatingWrap userId={isPlayer ? o.entityId : null} size={34}>
              {isPlayer && o.avatar ? (
                <Image source={{ uri: o.avatar }} style={{ width: 34, height: 34, borderRadius: 17 }} />
              ) : (
                <View className="items-center justify-center rounded-full" style={{ width: 34, height: 34, backgroundColor: st.bg }}>
                  <MaterialCommunityIcons name={st.icon} size={18} color={st.fg} />
                </View>
              )}
              </PlayerRatingWrap>
              <View className="flex-1">
                <Text className="text-ink font-bold text-sm" numberOfLines={1}>{o.entityType === "all" ? "@all" : o.displayName}</Text>
                <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>{o.subtitle}</Text>
              </View>
              <View className="rounded-full px-2 py-1" style={{ backgroundColor: st.bg }}>
                <Text className="text-[10px] font-bold" style={{ color: st.fg }}>{st.label}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

// A sent message's text with its @tags in bold — tapping a player opens
// their profile (or a team, in game chats).
export function TaggedMessageText({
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
            onPress={segment.mention.entityType === "all" ? undefined : () => onPressMention(segment.mention)}
            // Explicit Inter Bold: inside the own (Blaze) bubble a plain bold
            // weight would switch to the upper-cased display face.
            style={{ fontFamily: "Inter-Bold", color: mentionColor }}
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

// Draft + cursor + picked tags for a chat composer. The text box itself
// stays plain (no live highlighting); tags are worked out on send.
export function useChatTagging(localOptions: ChatTagOption[]) {
  const [draft, setDraftState] = useState("");
  const [cursor, setCursor] = useState({ start: 0, end: 0 });
  const [forcedSelection, setForcedSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const [confirmedTags, setConfirmedTags] = useState<MentionCandidate[]>([]);
  const [justInsertedEnd, setJustInsertedEnd] = useState<number | null>(null);

  const rawTrigger = findActiveMentionTrigger(draft, cursor.start);
  const tagMentions = computeMentions(draft, confirmedTags);
  const cursorInConfirmedTag = !!rawTrigger && tagMentions.some((m) => m.startIndex === rawTrigger.atIndex);
  const tagTrigger = rawTrigger && (cursor.start === justInsertedEnd || cursorInConfirmedTag) ? null : rawTrigger;
  const tagQuery = tagTrigger?.query ?? "";
  const tagOptions = useMemo<ChatTagOption[]>(() => {
    if (!tagTrigger) return [];
    const q = tagQuery.trim();
    const list = q
      ? rankByQuery(localOptions.filter((o) => o.displayName.toLowerCase().includes(q.toLowerCase())), q)
      : localOptions;
    return list.slice(0, 20);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tagTrigger?.atIndex, tagQuery, localOptions]);

  const onChangeText = (next: string) => {
    setDraftState(next);
    setJustInsertedEnd(null);
  };
  const onSelectionChange = (selection: { start: number; end: number }) => {
    setCursor(selection);
    setForcedSelection(undefined);
  };
  const selectTag = (option: ChatTagOption) => {
    if (!tagTrigger) return;
    const result = insertMention(draft, tagTrigger, cursor.end, option);
    setDraftState(result.text);
    setCursor({ start: result.cursor, end: result.cursor });
    setForcedSelection({ start: result.cursor, end: result.cursor });
    setJustInsertedEnd(result.cursor);
    setConfirmedTags((prev) => [...prev, { entityType: option.entityType, entityId: option.entityId, displayName: option.displayName }]);
  };
  // Clears the composer; hands back what was there (to restore on failure).
  const clear = () => {
    const before = { draft, tags: confirmedTags };
    setDraftState("");
    setConfirmedTags([]);
    setJustInsertedEnd(null);
    return before;
  };
  const restore = (before: { draft: string; tags: MentionCandidate[] }) => {
    setDraftState(before.draft);
    setConfirmedTags(before.tags);
  };
  const mentionsFor = (text: string) => computeMentions(text, confirmedTags);

  return { draft, onChangeText, onSelectionChange, forcedSelection, tagOptions, selectTag, clear, restore, mentionsFor };
}

// ── Photos ───────────────────────────────────────────────────────────────

// The picked-but-not-sent photo.
export function useChatImageDraft() {
  const [asset, setAsset] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const pick = async () => {
    try {
      const picked = await pickChatImage();
      if (picked) setAsset(picked);
    } catch {
      Alert.alert("Error", "Could not open your photos. Try again.");
    }
  };
  return { asset, pick, clear: () => setAsset(null), set: setAsset };
}

// Photo button in the composer.
export function ChatPhotoButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel="Share a photo"
      className="items-center justify-center rounded-full"
      style={{ width: 40, height: 40, backgroundColor: colors.primaryLight, opacity: disabled ? 0.5 : 1 }}
    >
      <Ionicons name="image-outline" size={19} color={colors.primary} />
    </Pressable>
  );
}

// The picked photo above the composer, with a remove button — type an
// optional caption and send.
export function ChatImageDraftPreview({ uri, onRemove, uploading }: { uri: string; onRemove: () => void; uploading?: boolean }) {
  return (
    <View className="flex-row items-center px-4 py-2 border-t border-border bg-surface" style={{ gap: 10 }}>
      <View>
        <Image source={{ uri }} style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: colors.surfaceRaised }} contentFit="cover" />
        {!uploading && (
          <Pressable
            onPress={onRemove}
            hitSlop={8}
            accessibilityLabel="Remove photo"
            className="absolute items-center justify-center rounded-full"
            style={{ top: -6, right: -6, width: 22, height: 22, backgroundColor: colors.ink }}
          >
            <Ionicons name="close" size={13} color={colors.surface} />
          </Pressable>
        )}
      </View>
      <View className="flex-1">
        <Text className="text-ink font-bold text-sm">{uploading ? "Sending photo…" : "Photo ready to send"}</Text>
        <Text className="text-muted text-xs mt-0.5">Add a caption if you like · disappears after 24 hours</Text>
      </View>
    </View>
  );
}

// A sent photo inside a message bubble — tap for full screen. Once its 24
// hours are up it shows a "Photo expired" placeholder instead.
export function ChatMessagePhoto({
  message,
  isOwn,
  onOpen,
}: {
  message: { image_url?: string | null; image_path?: string | null; image_expires_at?: string | null };
  isOwn: boolean;
  onOpen: (uri: string) => void;
}) {
  if (!message.image_url) return null;
  if (isChatImageExpired(message)) {
    return (
      <View
        className="flex-row items-center"
        style={{ gap: 6, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, marginBottom: 4, backgroundColor: isOwn ? "rgba(11,11,20,0.12)" : colors.surfaceRaised }}
      >
        <Ionicons name="image-outline" size={15} color={isOwn ? colors.onPrimary : colors.muted} />
        <Text style={{ fontSize: 12.5, fontStyle: "italic", color: isOwn ? colors.onPrimary : colors.muted }}>Photo expired</Text>
      </View>
    );
  }
  const uri = message.image_url;
  return (
    <Pressable onPress={() => onOpen(uri)} accessibilityLabel="Open photo" style={{ marginBottom: 4 }}>
      <Image source={{ uri }} style={{ width: 220, height: 220, borderRadius: 12, backgroundColor: colors.surfaceRaised }} contentFit="cover" />
    </Pressable>
  );
}

// Full-screen photo viewer.
export function ChatImageViewer({ uri, onClose }: { uri: string | null; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={!!uri} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "rgba(5,5,10,0.95)", justifyContent: "center" }}>
        {uri ? <Image source={{ uri }} contentFit="contain" style={{ width: "100%", height: "80%" }} /> : null}
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
          hitSlop={8}
          style={{ position: "absolute", right: 16, top: insets.top + 12, width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" }}
        >
          <Ionicons name="close" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </Modal>
  );
}

// Text for a reply quote / preview of a message that may be just a photo.
export function messagePreviewText(m: { message: string; image_url?: string | null }): string {
  if (m.message.trim()) return m.message;
  return m.image_url ? "📷 Photo" : "";
}
