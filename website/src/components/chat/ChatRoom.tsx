import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { containsObjectionableContent } from "@app/lib/contentFilter";
import { useQueryClient, type UseMutationResult, type UseQueryResult } from "@tanstack/react-query";
import { colors } from "@app/constants/theme";
import { useDeleteChatMessage } from "@app/hooks/useChatThread";
import { useSeenBy } from "@app/hooks/useChatReads";
import { pickChatImage, uploadChatImage, type ChatImageUpload } from "@app/lib/chatImages";
import { useBlockedUserIds, useBlockUser, useReportMessage } from "@app/hooks/useModeration";
import { useCreatePoll } from "@app/hooks/usePolls";
import { useAuthStore } from "@app/store/authStore";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { useAppNavigate, useGoBack } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import { Ionicon } from "../icons/Icon";
import { Avatar } from "../ui/Avatar";
import Modal from "../ui/Modal";
import { PlayerRatingWrap } from "../ui/RatingBadge";
import Spinner from "../ui/Spinner";
import { ChatImageViewer, ChatMessagePhoto, messagePreviewText } from "./ChatPhotos";
import { ChatIcon } from "../ui/Decor";
import { PollCreateModal, PollMessageCard } from "./Polls";
import { TagSuggestions, TaggedMessageText, type TagOption } from "./ChatTagging";
import { computeMentions, findActiveMentionTrigger, insertMention, rankByQuery, type Mention, type MentionCandidate } from "@app/lib/mentionParser";

// The shape every chat (game / team / squad) shares.
export type ChatMessage = {
  id: string;
  sender_id: string;
  message: string;
  created_at: string;
  parent_id: string | null;
  /** Absent for direct messages (no polls in a 1:1 DM). */
  poll_id?: string | null;
  deleted_at: string | null;
  profiles: { full_name: string | null; avatar: string | null } | null;
  /** @tagged players / teams / everyone. */
  mentions?: Mention[] | null;
  /** A photo, deleted 24 hours after it was sent. */
  image_url?: string | null;
  image_path?: string | null;
  image_expires_at?: string | null;
};

type SendVars = { senderId: string; message: string; parentId?: string; pollId?: string; mentions?: Mention[]; image?: ChatImageUpload };

const REPORT_REASONS = ["Spam", "Harassment or abuse", "Inappropriate content", "Other"];

function formatMessageTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit", hour12: true });
}

// Long-press on touch, right-click with a mouse — the app's onLongPress.
function useLongPress(onTrigger: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      onTrigger();
    },
    onTouchStart: () => {
      clear();
      timer.current = setTimeout(onTrigger, 500);
    },
    onTouchEnd: clear,
    onTouchMove: clear,
  };
}

function MessageBubble({
  m,
  isOwn,
  parent,
  highlighted,
  viewerId,
  fallbackName,
  onOptions,
  onReply,
  onDelete,
  onJumpToParent,
  onPressAvatar,
  onPressMention,
  onOpenImage,
}: {
  m: ChatMessage;
  isOwn: boolean;
  parent: ChatMessage | null;
  highlighted: boolean;
  viewerId?: string;
  fallbackName: string;
  onOptions: () => void;
  onReply: () => void;
  onDelete: () => void;
  onJumpToParent: () => void;
  onPressAvatar: () => void;
  onPressMention?: (mention: Mention) => void;
  onOpenImage: (uri: string) => void;
}) {
  const name = m.profiles?.full_name ?? fallbackName;
  const deleted = !!m.deleted_at;
  const longPress = useLongPress(onOptions);
  return (
    <div id={`msg-${m.id}`} className={`group flex gap-2 px-4 py-1.5 ${isOwn ? "justify-end" : "justify-start"}`} {...(deleted ? {} : longPress)}>
      {!isOwn && (
        <div className="relative shrink-0">
          <button type="button" onClick={onPressAvatar} aria-label={`Open ${name}'s profile`}>
            <PlayerRatingWrap userId={m.sender_id} size={44}>
              <Avatar url={m.profiles?.avatar} name={name} size={44} />
            </PlayerRatingWrap>
          </button>
        </div>
      )}
      <div className="max-w-[75%] lg:max-w-[60%]">
        {!isOwn && <p className="mb-1 ml-1 text-sm font-bold text-ink">{name}</p>}
        <div className="relative">
          {!deleted && m.poll_id ? (
            <PollMessageCard pollId={m.poll_id} fallbackQuestion={m.message} viewerId={viewerId} />
          ) : (
            <div className={`rounded-2xl px-3 py-2 ${isOwn ? "bg-brand" : "bg-gray-100"} ${highlighted ? "ring-2 ring-warning" : ""}`}>
              {deleted ? (
                <p className={`text-sm italic ${isOwn ? "text-white/80" : "text-muted"}`}>This message was deleted</p>
              ) : (
                <>
                  {parent && (
                    <button
                      type="button"
                      onClick={onJumpToParent}
                      className={`mb-1 block w-full rounded-lg border-l-[3px] px-2.5 py-1.5 text-left ${isOwn ? "border-white bg-white/[0.18]" : "border-primary bg-black/5"}`}
                    >
                      <span className={`block truncate text-xs font-semibold ${isOwn ? "text-white" : "text-primary"}`}>{parent.profiles?.full_name ?? fallbackName}</span>
                      <span className={`block truncate text-xs ${isOwn ? "text-white/80" : "text-muted"} ${parent.deleted_at ? "italic" : ""}`}>
                        {parent.deleted_at ? "This message was deleted" : messagePreviewText(parent)}
                      </span>
                    </button>
                  )}
                  <ChatMessagePhoto message={m} isOwn={isOwn} onOpen={onOpenImage} />
                  {!m.message.trim() ? null : m.mentions && m.mentions.length > 0 && onPressMention ? (
                    <TaggedMessageText body={m.message} mentions={m.mentions} isOwn={isOwn} onPressMention={onPressMention} />
                  ) : (
                    <p className={`whitespace-pre-wrap break-words text-sm ${isOwn ? "text-white" : "text-ink"}`}>{m.message}</p>
                  )}
                </>
              )}
            </div>
          )}
          {isOwn && !deleted && (
            <span className="absolute -bottom-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-surface shadow-card">
              <Ionicon name="checkmark-done" size={12} color={colors.primary} />
            </span>
          )}
        </div>
        {!deleted && (
          <div className={`mt-1 flex items-center gap-3 text-xs ${isOwn ? "mr-1 justify-end" : "ml-1"}`}>
            <span className="text-muted">{formatMessageTime(m.created_at)}</span>
            <button type="button" onClick={onReply} className="font-medium text-primary hover:underline">
              Reply
            </button>
            {isOwn && (
              <button type="button" onClick={onDelete} aria-label="Delete message">
                <Ionicon name="trash-outline" size={13} color={colors.muted} />
              </button>
            )}
            <button type="button" onClick={onOptions} aria-label={isOwn ? "Seen by" : "Message options"} className="opacity-0 transition group-hover:opacity-100 focus:opacity-100">
              <Ionicon name={isOwn ? "eye-outline" : "ellipsis-horizontal"} size={14} color={colors.muted} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// Port of the app's GameChatScreen / TeamChatScreen / SquadChatScreen (the
// three are identical apart from labels and data source): live messages,
// replies with jump-to-original, polls, delete own, "Seen by" on
// your own messages, report / block on others', blocked users hidden,
// marks the chat read for the unread badge.
export default function ChatRoom({
  kind,
  contextId,
  title,
  subtitle,
  subtitleIcon,
  watermarkIcon,
  placeholder,
  emptyText,
  fallbackName,
  reportSource,
  messagesQuery,
  send,
  markRead,
  unreadKey,
  backFallback,
  titleContent,
  allowPolls = true,
  allowPhotos = true,
  tagOptions,
  onPressMention,
}: {
  kind: "game" | "team" | "squad" | "event" | "direct";
  contextId: string;
  title: string;
  subtitle?: string;
  subtitleIcon?: ReactNode;
  watermarkIcon?: ReactNode;
  placeholder: string;
  emptyText: string;
  fallbackName: string;
  reportSource: "game_message" | "team_message" | "squad_message" | "event_message" | "direct_message";
  messagesQuery: UseQueryResult<ChatMessage[]>;
  send: UseMutationResult<unknown, Error, SendVars>;
  markRead: (contextId: string, userId: string) => Promise<void>;
  unreadKey: string;
  backFallback: string;
  /** Replaces the title / subtitle block (the direct chat's avatar + name). */
  titleContent?: ReactNode;
  /** Direct messages have no polls. */
  allowPolls?: boolean;
  /** Direct messages have no photos. */
  allowPhotos?: boolean;
  /** Who can be @tagged; leaving it out turns tagging off. */
  tagOptions?: TagOption[];
  onPressMention?: (mention: Mention) => void;
}) {
  const navigate = useAppNavigate();
  const goBack = useGoBack(backFallback);
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.session?.user.id);
  const listEnd = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [pollOpen, setPollOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [seenByTarget, setSeenByTarget] = useState<ChatMessage | null>(null);
  // @tagging: where the cursor is (to find the "@name" being typed), which
  // players/teams were actually picked from the list, and a cursor move to
  // apply after inserting a tag. The text box itself stays plain.
  const [cursor, setCursor] = useState(0);
  const [confirmedTags, setConfirmedTags] = useState<MentionCandidate[]>([]);
  const [justInsertedEnd, setJustInsertedEnd] = useState<number | null>(null);
  // Picked-but-not-sent photo, its upload, and the full-screen viewer.
  const [photo, setPhoto] = useState<Awaited<ReturnType<typeof pickChatImage>>>(null);
  const [uploading, setUploading] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const pendingSelection = useRef<number | null>(null);

  const { data: all, isLoading, error } = messagesQuery;
  const createPoll = useCreatePoll();
  const { data: blockedIds } = useBlockedUserIds(userId);
  const reportMessage = useReportMessage();
  const blockUser = useBlockUser(userId);
  const deleteMessage = useDeleteChatMessage(kind, contextId);
  const messages = (all ?? []).filter((m) => !blockedIds?.has(m.sender_id));
  const { data: seenBy, isLoading: seenByLoading } = useSeenBy(kind, contextId, seenByTarget?.created_at, seenByTarget?.sender_id ?? "", !!seenByTarget);

  // Keep pinned to the newest message.
  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  useEffect(() => {
    if (!userId || messages.length === 0) return;
    markRead(contextId, userId).then(() => qc.invalidateQueries({ queryKey: [unreadKey, contextId, userId] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextId, userId, messages.length]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [draft]);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el || pendingSelection.current === null) return;
    el.setSelectionRange(pendingSelection.current, pendingSelection.current);
    pendingSelection.current = null;
  }, [draft]);

  const rawTrigger = tagOptions ? findActiveMentionTrigger(draft, cursor) : null;
  const cursorInConfirmedTag = !!rawTrigger && computeMentions(draft, confirmedTags).some((t) => t.startIndex === rawTrigger.atIndex);
  const tagTrigger = rawTrigger && (cursor === justInsertedEnd || cursorInConfirmedTag) ? null : rawTrigger;
  const tagQuery = tagTrigger?.query.trim() ?? "";
  const visibleTagOptions = !tagTrigger || !tagOptions
    ? []
    : (tagQuery ? rankByQuery(tagOptions.filter((o) => o.displayName.toLowerCase().includes(tagQuery.toLowerCase())), tagQuery) : tagOptions).slice(0, 20);

  const handleSelectTag = (option: TagOption) => {
    if (!tagTrigger) return;
    const result = insertMention(draft, tagTrigger, inputRef.current?.selectionEnd ?? cursor, option);
    pendingSelection.current = result.cursor;
    setDraft(result.text);
    setCursor(result.cursor);
    setJustInsertedEnd(result.cursor);
    setConfirmedTags((prev) => [...prev, { entityType: option.entityType, entityId: option.entityId, displayName: option.displayName }]);
    inputRef.current?.focus();
  };

  const choosePhoto = async () => {
    try {
      const picked = await pickChatImage();
      if (!picked) return;
      setPhoto(picked);
      inputRef.current?.focus();
    } catch {
      Alert.alert("Error", "Could not open your photos. Try again.");
    }
  };

  const handleSend = async () => {
    const text = draft.trim();
    if ((!text && !photo) || !userId || uploading || send.isPending) return;
    if (text && containsObjectionableContent(text)) {
      Alert.alert("Message not sent", "Your message contains language that violates our community guidelines.");
      return;
    }
    // Worked out against the trimmed text, since trimming shifts positions.
    const mentions = tagOptions ? computeMentions(text, confirmedTags) : [];
    const tagsBeforeSend = confirmedTags;
    // Photo first (shrunk and uploaded), then the message carrying it.
    let image: ChatImageUpload | undefined;
    if (photo) {
      setUploading(true);
      try {
        image = await uploadChatImage(photo, userId);
      } catch (err) {
        Alert.alert("Photo not sent", getFriendlyErrorMessage(err, "Could not upload the photo. Try again."));
        return;
      } finally {
        setUploading(false);
      }
      setPhoto(null);
    }
    setConfirmedTags([]);
    setJustInsertedEnd(null);
    setDraft("");
    const parentId = replyTarget?.id;
    setReplyTarget(null);
    send.mutate(
      { senderId: userId, message: text, parentId, ...(mentions.length > 0 ? { mentions } : {}), ...(image ? { image } : {}) },
      {
        onError: (err) => {
          Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send message."));
          setDraft(text);
          setConfirmedTags(tagsBeforeSend);
        },
      }
    );
  };

  const jumpTo = (parentId: string) => {
    const el = document.getElementById(`msg-${parentId}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(parentId);
    setTimeout(() => setHighlightedId((cur) => (cur === parentId ? null : cur)), 1500);
  };

  const showActions = (m: ChatMessage) => {
    if (!userId) return;
    if (m.sender_id === userId) {
      setSeenByTarget(m);
      return;
    }
    const name = m.profiles?.full_name ?? `this ${fallbackName.toLowerCase()}`;
    Alert.alert("Message options", undefined, [
      {
        text: "Report message",
        onPress: () =>
          Alert.alert(
            "Report message",
            "Why are you reporting this?",
            REPORT_REASONS.map((reason) => ({
              text: reason,
              onPress: () =>
                reportMessage.mutate(
                  { reporterId: userId, reportedUserId: m.sender_id, source: reportSource, sourceId: m.id, contextId, messageSnapshot: messagePreviewText(m), reason },
                  {
                    onSuccess: () => Alert.alert("Reported", "Thanks — we'll review this message."),
                    onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not submit report.")),
                  }
                ),
            }))
          ),
      },
      {
        text: `Block ${name}`,
        style: "destructive",
        onPress: () =>
          Alert.alert(`Block ${name}?`, "You won't see their messages in chat anymore.", [
            { text: "Cancel", style: "cancel" },
            { text: "Block", style: "destructive", onPress: () => blockUser.mutate(m.sender_id, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not block user.")) }) },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const canSend = (!!draft.trim() || !!photo) && !send.isPending && !uploading;

  return (
    <div className="relative mx-auto flex h-[calc(100dvh-var(--header-h))] max-w-4xl flex-col overflow-hidden bg-surface lg:px-8 lg:pt-6">
      {watermarkIcon}
      {/* Brandbook header: Obsidian band with the glass back button. */}
      <header className="brand-banner relative flex items-center gap-3 rounded-b-[26px] px-4 pb-4 pt-[calc(env(safe-area-inset-top)+16px)] sm:rounded-hero sm:px-6 sm:pt-4">
        <button type="button" onClick={goBack} aria-label="Back" className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15 active:scale-90">
          <Ionicon name="chevron-back" size={20} color="#FFFFFF" />
        </button>
        {titleContent ?? (
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-display text-[25px] font-black uppercase italic leading-[1.1] text-white">{title}</h1>
            {subtitle ? (
              <p className="mt-0.5 flex items-center gap-[5px] truncate text-sm font-semibold text-white/75">
                {subtitleIcon}
                <span className="truncate">{subtitle}</span>
              </p>
            ) : null}
          </div>
        )}
      </header>

      <div className="relative min-h-0 flex-1 overflow-y-auto py-3">
        {isLoading ? (
          <div className="flex h-full items-center justify-center">
            <Spinner />
          </div>
        ) : error ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <p className="mb-2 text-base font-semibold text-ink">Couldn't load chat</p>
            <p className="text-sm text-muted">{getFriendlyErrorMessage(error, "Please try again.")}</p>
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <span className="mb-3 flex h-[88px] w-[88px] items-center justify-center rounded-full bg-primary-light">
              <ChatIcon size={40} />
            </span>
            <p className="text-sm text-muted">{emptyText}</p>
          </div>
        ) : (
          messages.map((m) => (
            <MessageBubble
              key={m.id}
              m={m}
              isOwn={m.sender_id === userId}
              parent={m.parent_id ? (messages.find((x) => x.id === m.parent_id) ?? null) : null}
              highlighted={m.id === highlightedId}
              viewerId={userId}
              fallbackName={fallbackName}
              onOptions={() => showActions(m)}
              onReply={() => {
                setReplyTarget(m);
                inputRef.current?.focus();
              }}
              onDelete={() =>
                Alert.alert("Delete Message", "Delete this message? This can't be undone.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Delete", style: "destructive", onPress: () => deleteMessage.mutate(m.id, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not delete message.")) }) },
                ])
              }
              onJumpToParent={() => m.parent_id && jumpTo(m.parent_id)}
              onPressAvatar={() => navigate(paths.player(m.sender_id))}
              onPressMention={onPressMention}
              onOpenImage={setViewerUri}
            />
          ))
        )}
        <div ref={listEnd} />
      </div>

      {replyTarget && (
        <div className="relative flex items-center justify-between border-t border-border bg-primary-light px-4 py-2">
          <div className="mr-2 min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-primary">Replying to {replyTarget.profiles?.full_name ?? fallbackName}</p>
            <p className="truncate text-xs text-muted">{messagePreviewText(replyTarget)}</p>
          </div>
          <button type="button" aria-label="Cancel reply" onClick={() => setReplyTarget(null)}>
            <Ionicon name="close" size={18} color={colors.primary} />
          </button>
        </div>
      )}

      {/* @tag suggestions — players and teams. */}
      <TagSuggestions options={visibleTagOptions} onSelect={handleSelectTag} />

      {photo && (
        <div className="relative flex items-center gap-3 border-t border-border bg-surface px-4 py-2">
          <div className="relative shrink-0">
            <img src={photo.uri} alt="Selected" className="h-14 w-14 rounded-xl bg-gray-100 object-cover" />
            {!uploading && (
              <button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo" className="absolute -right-1.5 -top-1.5 flex h-[22px] w-[22px] items-center justify-center rounded-full bg-ink">
                <Ionicon name="close" size={13} color={colors.surface} />
              </button>
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-ink">{uploading ? "Sending photo…" : "Photo ready to send"}</p>
            <p className="mt-0.5 text-xs text-muted">Add a caption if you like · disappears after 24 hours</p>
          </div>
        </div>
      )}

      <div className="relative flex items-end gap-2 rounded-t-[22px] bg-surface px-3 py-2.5 shadow-card lg:mb-4 lg:rounded-[22px] lg:border lg:border-border">
        {allowPolls && (
          <button type="button" onClick={() => setPollOpen(true)} aria-label="Create poll" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light hover:brightness-95">
            <Ionicon name="bar-chart-outline" size={19} color={colors.primary} />
          </button>
        )}
        {allowPhotos && (
          <button type="button" onClick={choosePhoto} disabled={uploading} aria-label="Share a photo" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-light hover:brightness-95 disabled:opacity-50">
            <Ionicon name="image-outline" size={19} color={colors.primary} />
          </button>
        )}
        <textarea
          ref={inputRef}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setCursor(e.target.selectionStart ?? e.target.value.length);
            setJustInsertedEnd(null);
          }}
          onSelect={(e) => setCursor(e.currentTarget.selectionStart ?? 0)}
          onKeyDown={onKeyDown}
          placeholder={photo ? "Add a caption... (optional)" : placeholder}
          aria-label={placeholder}
          maxLength={500}
          rows={1}
          className="block max-h-[140px] min-h-[42px] min-w-0 flex-1 resize-none rounded-2xl border border-border px-4 py-2.5 text-ink outline-none placeholder:text-muted focus:border-primary"
        />
        <button type="button" onClick={handleSend} disabled={!canSend} aria-label="Send" className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${canSend ? "press bg-brand shadow-card" : "bg-gray-200"}`}>
          <Ionicon name="send" size={17} color="white" />
        </button>
      </div>

      <ChatImageViewer uri={viewerUri} onClose={() => setViewerUri(null)} />

      <Modal open={!!seenByTarget} onClose={() => setSeenByTarget(null)} title="Seen By">
        {seenByLoading ? (
          <div className="my-6 flex justify-center">
            <Spinner />
          </div>
        ) : (seenBy ?? []).length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">No one has seen this message yet.</p>
        ) : (
          (seenBy ?? []).map((u) => (
            <button key={u.userId} type="button" onClick={() => navigate(paths.player(u.userId))} className="flex w-full items-center gap-2.5 py-2.5 text-left">
              <PlayerRatingWrap userId={u.userId} size={36}>
                <Avatar url={u.avatar} name={u.fullName} size={36} />
              </PlayerRatingWrap>
              <span className="flex-1 truncate text-sm font-medium text-ink">{u.fullName ?? "Player"}</span>
              <span className="text-xs text-muted">{formatMessageTime(u.lastReadAt)}</span>
            </button>
          ))
        )}
      </Modal>

      <PollCreateModal
        open={pollOpen}
        onClose={() => setPollOpen(false)}
        creating={createPoll.isPending || send.isPending}
        onCreate={(question, options) => {
          if (!userId) return;
          createPoll.mutate(
            { question, options, createdBy: userId },
            {
              onSuccess: (pollId) => {
                setPollOpen(false);
                send.mutate({ senderId: userId, message: `📊 ${question}`, pollId }, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not post the poll.")) });
              },
              onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not create the poll.")),
            }
          );
        }}
      />
    </div>
  );
}
