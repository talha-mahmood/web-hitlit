import { useRef, useState, type ReactNode } from "react";
import { View, Text, Pressable, Alert, Modal, ActivityIndicator, ScrollView, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Image from "./images/OptimizedImage";
import FieldInput from "./FieldInput";
import { PaymentDetailsInputs, RefreshDayPickerSheet } from "./PaymentDetailsField";
import { BrandAvatar, BrandButton, BrandSheet } from "./BrandForm";
import { BrandPill } from "./HomeWideCards";
import { SunsetBackdrop } from "./GradientFill";
import ScrollArrow from "./ScrollArrow";
import { OnPrimaryContext } from "../lib/fontPolyfill";
import { colors, cardShadow } from "../constants/theme";
import { useAuthStore } from "../store/authStore";
import { pickImages } from "../lib/upload";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import {
  usePaymentOverview,
  useCancelPaymentReceipt,
  useReviewPaymentReceipt,
  useSavePaymentDetails,
  useSubmitPaymentReceipt,
} from "../hooks/usePaymentReceipts";
import {
  ordinalDay,
  paymentDetailsToInput,
  type PaymentDetailsInput,
  type PaymentEntityType,
  type PaymentReceipt,
} from "../lib/api/paymentReceipts";

// "Payment Details" block on a game / tournament / event / team / club /
// training camp details Home page. Only shows when the host added payment
// details. Non-host users who joined (or asked to join) upload a payment
// receipt; the host approves or rejects it (optional reason, max 100
// characters); a rejected receipt can be re-uploaded until approved. Every
// joined member sees everyone's receipt status.

const OK = "#15803D";
const DANGER = "#E11D48";
const WARN = "#B45309";

function DetailRow({ label, value, first }: { label: string; value: string; first?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <View
      className="flex-row items-center"
      style={{ gap: 10, paddingVertical: 9, borderTopWidth: first ? 0 : 1, borderTopColor: colors.border }}
    >
      <View className="flex-1">
        <Text className="text-muted" style={{ fontSize: 11.5 }}>{label}</Text>
        <Text className="text-ink font-bold" style={{ fontSize: 14, marginTop: 1 }} selectable>
          {value}
        </Text>
      </View>
      <Pressable onPress={copy} hitSlop={8} accessibilityLabel={`Copy ${label}`}>
        <BrandPill label={copied ? "Copied" : "Copy"} kind="soft" />
      </Pressable>
    </View>
  );
}

function GroupLabel({ title, icon }: { title: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View className="flex-row items-center" style={{ gap: 6, marginTop: 4, marginBottom: 2 }}>
      <Ionicons name={icon} size={14} color={colors.primaryDark} />
      <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", color: colors.primaryDark }}>
        {title}
      </Text>
    </View>
  );
}

function StatusLine({ receipt }: { receipt: PaymentReceipt }) {
  if (receipt.status === "approved") {
    return (
      <View className="flex-row items-center" style={{ gap: 6, marginTop: 9 }}>
        <Ionicons name="checkmark-circle" size={20} color={OK} />
        <Text className="font-bold" style={{ fontSize: 13, color: OK }}>Approved</Text>
      </View>
    );
  }
  if (receipt.status === "rejected") {
    return (
      <View style={{ marginTop: 9 }}>
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <Ionicons name="close-circle" size={20} color={DANGER} />
          <Text className="font-bold" style={{ fontSize: 13, color: DANGER }}>Rejected</Text>
        </View>
        {receipt.reject_reason ? (
          <Text className="text-ink" style={{ fontSize: 12.5, marginTop: 4, lineHeight: 17 }}>
            <Text className="text-muted">Reason: </Text>
            {receipt.reject_reason}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View className="flex-row items-center" style={{ gap: 6, marginTop: 9 }}>
      <Ionicons name="time-outline" size={18} color={WARN} />
      <Text className="font-bold" style={{ fontSize: 13, color: WARN }}>Waiting for host approval</Text>
    </View>
  );
}

function ReceiptImage({ uri, onPress, removed }: { uri: string; onPress: () => void; removed?: boolean }) {
  // The image file is cleared from storage 24h after a game/event finishes;
  // the receipt (and its approved/rejected status) is kept.
  if (removed) {
    return (
      <View
        className="items-center justify-center"
        style={{ width: "100%", height: 170, borderRadius: 12, backgroundColor: colors.surfaceRaised, gap: 6 }}
      >
        <Ionicons name="image-outline" size={26} color={colors.muted} />
        <Text className="text-muted font-bold" style={{ fontSize: 12.5 }}>Receipt image removed</Text>
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityLabel="View payment receipt">
      <Image
        source={{ uri }}
        contentFit="cover"
        style={{ width: "100%", height: 170, borderRadius: 12, backgroundColor: colors.surfaceRaised }}
      />
      <View
        className="flex-row items-center"
        style={{ position: "absolute", right: 8, bottom: 8, gap: 4, backgroundColor: "rgba(11,11,20,0.6)", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4 }}
      >
        <Ionicons name="expand-outline" size={12} color="#FFFFFF" />
        <Text style={{ color: "#FFFFFF", fontSize: 11 }} className="font-bold">View</Text>
      </View>
    </Pressable>
  );
}

const RECEIPT_CARD_WIDTH = 250;
const RECEIPT_CARD_GAP = 10;

// Horizontal row of receipt cards with a scroll arrow on each side; an
// arrow dims once there's nothing more to scroll that way.
function ReceiptCarousel({ children }: { children: ReactNode }) {
  const scrollRef = useRef<ScrollView>(null);
  const [offset, setOffset] = useState(0);
  const [viewWidth, setViewWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const maxOffset = Math.max(0, contentWidth - viewWidth);
  const canLeft = offset > 2;
  const canRight = offset < maxOffset - 2;
  const scrollBy = (dir: 1 | -1) => {
    const next = Math.min(maxOffset, Math.max(0, offset + dir * (RECEIPT_CARD_WIDTH + RECEIPT_CARD_GAP)));
    scrollRef.current?.scrollTo({ x: next, animated: true });
  };
  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={RECEIPT_CARD_WIDTH + RECEIPT_CARD_GAP}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={(e) => setOffset(e.nativeEvent.contentOffset.x)}
        onLayout={(e) => setViewWidth(e.nativeEvent.layout.width)}
        onContentSizeChange={(w) => setContentWidth(w)}
        contentContainerStyle={{ gap: RECEIPT_CARD_GAP, paddingVertical: 4, paddingHorizontal: 2, alignItems: "flex-start" }}
      >
        {children}
      </ScrollView>
      <ScrollArrow side="left" enabled={canLeft} onPress={() => scrollBy(-1)} top={110} />
      <ScrollArrow side="right" enabled={canRight} onPress={() => scrollBy(1)} top={110} />
    </View>
  );
}

export default function PaymentSection({
  entityType,
  entityId,
  viewerKey,
  allowMonthlyRefresh,
  teamCaptains,
  style,
}: {
  // Tournaments: the fee is per team and only each team's captain pays and
  // uploads the receipt (captain user id → team name).
  teamCaptains?: Map<string, string>;
  entityType: PaymentEntityType;
  entityId: string;
  // Changes whenever the viewer's membership changes (joined / requested /
  // left) so their upload access is re-checked straight away.
  viewerKey?: string;
  // Training camps and clubs: monthly receipt refresh (toggle + date).
  allowMonthlyRefresh?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data } = usePaymentOverview(entityType, entityId, userId, viewerKey);
  const submitReceipt = useSubmitPaymentReceipt(entityType, entityId);
  const cancelReceipt = useCancelPaymentReceipt(entityType, entityId);
  const reviewReceipt = useReviewPaymentReceipt(entityType, entityId);
  const saveDetails = useSavePaymentDetails(entityType, entityId);

  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PaymentReceipt | null>(null);
  const [reason, setReason] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [editVisible, setEditVisible] = useState(false);
  const [draft, setDraft] = useState<PaymentDetailsInput | null>(null);
  const [refreshPickerVisible, setRefreshPickerVisible] = useState(false);

  const details = data?.details;
  if (!data || !userId) return null;

  const role = data.role;
  const isHost = role === "host";

  const teamMode = !!teamCaptains;
  const editSheet = (
    <BrandSheet
      visible={editVisible}
      onClose={() => {
        if (saveDetails.isPending) return;
        setEditVisible(false);
      }}
      title="Payment Details"
      subtitle="Leave every field empty to remove payment details."
      footer={<BrandButton label="Save" onPress={() => handleSaveDetails()} loading={saveDetails.isPending} />}
    >
      {draft && <PaymentDetailsInputs value={draft} onChange={setDraft} showEntryFee allowMonthlyRefresh={allowMonthlyRefresh} perTeamFee={teamMode} />}
    </BrandSheet>
  );

  const openEdit = () => {
    setDraft(paymentDetailsToInput(details ?? null));
    setEditVisible(true);
  };

  const handleSaveDetails = () => {
    if (!draft) return;
    saveDetails.mutate(draft, {
      onSuccess: () => setEditVisible(false),
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save payment details. Try again.")),
    });
  };

  // No payment details yet: only the host sees a way to add them.
  if (!details) {
    if (!isHost) return null;
    return (
      <View className="px-3.5 mt-6" style={style}>
        <BrandButton label="Add Payment Details" kind="out" icon="card-outline" onPress={openEdit} />
        {editSheet}
      </View>
    );
  }

  const canUpload = (role === "member" || role === "pending") && (!teamCaptains || teamCaptains.has(userId));
  const myReceipt = data.receipts.find((r) => r.user_id === userId) ?? null;
  const otherReceipts = data.receipts.filter((r) => r.user_id !== userId);
  const showAllReceipts = isHost || role === "member";

  const hasBank = !!(details.bank_name || details.account_title || details.account_number);
  const hasWallet = !!(details.wallet_name || details.wallet_account_title || details.wallet_number);
  const refreshDay = allowMonthlyRefresh ? details.monthly_refresh_day ?? null : null;
  const handleSaveRefreshDay = (day: number) => {
    saveDetails.mutate(
      { ...paymentDetailsToInput(details), refreshDay: String(day) },
      {
        onSuccess: () => setRefreshPickerVisible(false),
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the refresh date. Try again.")),
      }
    );
  };
  const entryFee = details.individual_entry_fee != null && details.individual_entry_fee > 0 ? details.individual_entry_fee : null;
  const editPill = isHost ? (
    <Pressable onPress={openEdit} hitSlop={8}>
      <BrandPill label="Edit" kind="soft" />
    </Pressable>
  ) : null;

  const handleUpload = async () => {
    if (submitReceipt.isPending) return;
    const assets = await pickImages();
    if (!assets[0]) return;
    submitReceipt.mutate(
      { userId, asset: assets[0] },
      { onError: (err) => Alert.alert("Upload failed", getFriendlyErrorMessage(err, "Could not upload your receipt. Try again.")) }
    );
  };

  const handleCancel = () => {
    Alert.alert("Cancel Receipt", "Remove your uploaded payment receipt?", [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          cancelReceipt.mutate(undefined, {
            onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not remove your receipt. Try again.")),
          }),
      },
    ]);
  };

  const handleApprove = (receipt: PaymentReceipt) => {
    setReviewingId(receipt.id);
    reviewReceipt.mutate(
      { receiptId: receipt.id, approve: true, reason: null },
      {
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not approve this receipt. Try again.")),
        onSettled: () => setReviewingId(null),
      }
    );
  };

  const handleConfirmReject = () => {
    if (!rejecting) return;
    const target = rejecting;
    setReviewingId(target.id);
    reviewReceipt.mutate(
      { receiptId: target.id, approve: false, reason: reason.trim() || null },
      {
        onSuccess: () => {
          setRejecting(null);
          setReason("");
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject this receipt. Try again.")),
        onSettled: () => setReviewingId(null),
      }
    );
  };

  return (
    <View className="px-3.5 mt-6" style={style}>
      {/* Individual Entry Fee — Blaze card above the payment details. */}
      {entryFee !== null && (
        <OnPrimaryContext.Provider value>
          <View
            className="flex-row items-center"
            style={{ ...cardShadow, borderRadius: 16, overflow: "hidden", paddingVertical: 9, paddingHorizontal: 12, gap: 10, backgroundColor: colors.primary, marginBottom: hasBank || hasWallet ? 16 : 0 }}
          >
            <SunsetBackdrop radius={16} />
            <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: "rgba(11,11,20,0.14)" }}>
              <Ionicons name="cash-outline" size={19} color={colors.onPrimary} />
            </View>
            <View className="flex-1">
              <Text className="font-bold" style={{ fontSize: 9.5, letterSpacing: 1.2, textTransform: "uppercase", color: colors.onPrimary }}>
                {teamMode ? "Team Entry Fee" : "Individual Entry Fee"}
              </Text>
              <View className="flex-row items-baseline" style={{ gap: 6 }}>
                {/* Non-breaking space + right padding: Android under-measures this
                    italic font, which wrapped the amount onto a hidden 2nd line
                    and left only "Rs" visible. */}
                <Text style={{ flexShrink: 1, fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 24, lineHeight: 28, paddingRight: 4, color: colors.onPrimary }} numberOfLines={1} adjustsFontSizeToFit>
                  {`Rs ${entryFee.toLocaleString()}`}
                </Text>
                <Text className="font-semibold" style={{ fontSize: 11, color: colors.onPrimary }}>{teamMode ? "per team" : "per player"}</Text>
              </View>
            </View>
            {!(hasBank || hasWallet) && editPill}
          </View>
        </OnPrimaryContext.Provider>
      )}

      {(hasBank || hasWallet) && (
      <>
      <View className="flex-row items-center mb-3" style={{ gap: 7 }}>
        <Ionicons name="wallet" size={17} color={colors.primaryDark} />
        <Text className="text-ink font-black flex-1" style={{ fontSize: 18.5 }}>Payment Details</Text>
        {editPill}
      </View>

      {/* Details card — Blaze border so it stands out for players. */}
      <View
        className="bg-surface"
        style={{ ...cardShadow, borderRadius: 18, overflow: "hidden", borderWidth: isHost ? 1 : 1.5, borderColor: isHost ? colors.border : colors.primary }}
      >
        {!isHost && (
          <View className="flex-row items-center" style={{ gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.primaryLight }}>
            <Ionicons name="information-circle" size={17} color={colors.primaryDark} />
            <Text className="font-bold flex-1" style={{ fontSize: 12.5, color: colors.primaryDark }}>
              {teamMode
                ? "Team captains: pay the host using these details, then upload your team's receipt."
                : "Pay the host using these details, then upload your receipt."}
            </Text>
          </View>
        )}
        <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 6 }}>
          {hasBank && (
            <View>
              <GroupLabel title="Bank Account" icon="business-outline" />
              {[
                details.bank_name ? { label: "Bank", value: details.bank_name } : null,
                details.account_title ? { label: "Account Title", value: details.account_title } : null,
                details.account_number ? { label: "Account Number / IBAN", value: details.account_number } : null,
              ]
                .filter((r): r is { label: string; value: string } => !!r)
                .map((r, i) => (
                  <DetailRow key={r.label} label={r.label} value={r.value} first={i === 0} />
                ))}
            </View>
          )}
          {hasWallet && (
            <View style={{ marginTop: hasBank ? 10 : 0 }}>
              <GroupLabel title="Digital Wallet" icon="phone-portrait-outline" />
              {[
                details.wallet_name ? { label: "Wallet", value: details.wallet_name } : null,
                details.wallet_account_title ? { label: "Account Title", value: details.wallet_account_title } : null,
                details.wallet_number ? { label: "Wallet Number", value: details.wallet_number } : null,
              ]
                .filter((r): r is { label: string; value: string } => !!r)
                .map((r, i) => (
                  <DetailRow key={r.label} label={r.label} value={r.value} first={i === 0} />
                ))}
            </View>
          )}
        </View>
      </View>
      </>
      )}

      {/* Training camp: receipts are cleared every month on this date. */}
      {refreshDay ? (
        <View
          className="bg-surface border border-border flex-row items-center"
          style={{ ...cardShadow, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 11, gap: 10, marginTop: 12 }}
        >
          <View className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primaryLight }}>
            <Ionicons name="refresh" size={17} color={colors.primaryDark} />
          </View>
          <View className="flex-1">
            <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>Receipts refresh monthly</Text>
            <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>Every month on the {ordinalDay(refreshDay)}</Text>
          </View>
          {isHost && (
            <Pressable onPress={() => setRefreshPickerVisible(true)} hitSlop={8}>
              <BrandPill label="Change" kind="soft" />
            </Pressable>
          )}
        </View>
      ) : null}
      {isHost && allowMonthlyRefresh && (
        <RefreshDayPickerSheet
          visible={refreshPickerVisible}
          value={refreshDay}
          onClose={() => setRefreshPickerVisible(false)}
          onSelect={handleSaveRefreshDay}
          saving={saveDetails.isPending}
        />
      )}

      {/* Your own receipt (non-host) */}
      {canUpload && !myReceipt && (
        <BrandButton
          label="Upload Payment Receipt"
          icon="cloud-upload-outline"
          onPress={handleUpload}
          loading={submitReceipt.isPending}
          style={{ marginTop: 12 }}
        />
      )}
      {canUpload && myReceipt && (
        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 12, marginTop: 12 }}>
          <Text className="text-ink font-black" style={{ fontSize: 15, marginBottom: 9 }}>
            {teamCaptains ? `Team Payment Receipt${teamCaptains.get(userId) ? ` · ${teamCaptains.get(userId)}` : ""}` : "Your Payment Receipt"}
          </Text>
          <ReceiptImage uri={myReceipt.image_url} removed={!!myReceipt.image_deleted_at} onPress={() => setViewerUri(myReceipt.image_url)} />
          <StatusLine receipt={myReceipt} />
          {myReceipt.status !== "approved" && (
            <View className="flex-row" style={{ gap: 8, marginTop: 11 }}>
              <BrandButton
                label="Cancel"
                kind="dan"
                small
                icon="trash-outline"
                onPress={handleCancel}
                loading={cancelReceipt.isPending}
                disabled={submitReceipt.isPending}
                style={{ flex: 1 }}
              />
              {myReceipt.status === "rejected" && (
                <BrandButton
                  label="Re-upload"
                  small
                  icon="cloud-upload-outline"
                  onPress={handleUpload}
                  loading={submitReceipt.isPending}
                  disabled={cancelReceipt.isPending}
                  style={{ flex: 1 }}
                />
              )}
            </View>
          )}
        </View>
      )}

      {/* Everyone's receipts — host reviews them; joined members see each other's status. */}
      {showAllReceipts && otherReceipts.length > 0 && (
        <View style={{ marginTop: 16 }}>
          <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", marginBottom: 8 }}>
            Payment Receipts · {otherReceipts.length}
          </Text>
          <ReceiptCarousel>
            {otherReceipts.map((r) => {
              const name = r.profiles?.full_name ?? "Player";
              const busy = reviewingId === r.id;
              return (
                <View key={r.id} className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 12, width: RECEIPT_CARD_WIDTH }}>
                  <View className="flex-row items-center" style={{ gap: 10, marginBottom: 9 }}>
                    <BrandAvatar name={name} uri={r.profiles?.avatar} size={34} />
                    <View className="flex-1">
                      <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{name}</Text>
                      {teamCaptains?.get(r.user_id) ? (
                        <Text className="text-muted" style={{ fontSize: 11.5 }} numberOfLines={1}>Captain · {teamCaptains?.get(r.user_id)}</Text>
                      ) : null}
                    </View>
                  </View>
                  <ReceiptImage uri={r.image_url} removed={!!r.image_deleted_at} onPress={() => setViewerUri(r.image_url)} />
                  <StatusLine receipt={r} />
                  {isHost && r.status === "pending" && (
                    <View className="flex-row" style={{ gap: 8, marginTop: 11 }}>
                      <BrandButton
                        label="Approve"
                        kind="win"
                        small
                        icon="checkmark"
                        onPress={() => handleApprove(r)}
                        loading={busy && !rejecting}
                        disabled={busy}
                        style={{ flex: 1 }}
                      />
                      <BrandButton
                        label="Reject"
                        kind="danf"
                        small
                        icon="close"
                        onPress={() => {
                          setReason("");
                          setRejecting(r);
                        }}
                        disabled={busy}
                        style={{ flex: 1 }}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </ReceiptCarousel>
        </View>
      )}

      {/* Host: reject with an optional reason */}
      <BrandSheet
        visible={!!rejecting}
        onClose={() => {
          if (reviewReceipt.isPending) return;
          setRejecting(null);
        }}
        title="Reject Receipt"
        subtitle={rejecting?.profiles?.full_name ? `${rejecting.profiles.full_name} will see this and can re-upload.` : "The player will see this and can re-upload."}
        footer={
          <BrandButton label="Reject" kind="danf" icon="close" onPress={handleConfirmReject} loading={reviewReceipt.isPending} />
        }
      >
        <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", marginBottom: 7 }}>
          Reason (optional)
        </Text>
        <View>
          <FieldInput
            value={reason}
            onChangeText={(t) => setReason(t.slice(0, 100))}
            placeholder="e.g. Amount doesn't match the entry fee"
            multiline
            maxLength={100}
            style={{ height: 76, textAlignVertical: "top", paddingBottom: 20 }}
          />
          <Text className="text-muted text-xs" style={{ position: "absolute", right: 12, bottom: 8 }}>
            {reason.length}/100
          </Text>
        </View>
      </BrandSheet>

      {/* Host: edit payment details */}
      {editSheet}

      {/* Full-screen receipt viewer */}
      <Modal visible={!!viewerUri} transparent animationType="fade" onRequestClose={() => setViewerUri(null)} statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: "rgba(5,5,10,0.95)", justifyContent: "center" }}>
          {viewerUri ? (
            <Image source={{ uri: viewerUri }} contentFit="contain" style={{ width: "100%", height: "80%" }} />
          ) : (
            <ActivityIndicator color={colors.primary} />
          )}
          <Pressable
            onPress={() => setViewerUri(null)}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={8}
            style={{ position: "absolute", right: 16, top: insets.top + 12, width: 38, height: 38, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}
