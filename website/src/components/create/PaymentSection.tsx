import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { pickImages } from "@app/lib/upload";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import {
  usePaymentOverview,
  useCancelPaymentReceipt,
  useReviewPaymentReceipt,
  useSavePaymentDetails,
  useSubmitPaymentReceipt,
} from "@app/hooks/usePaymentReceipts";
import { ordinalDay, paymentDetailsToInput, type PaymentDetailsInput, type PaymentEntityType, type PaymentReceipt } from "@app/lib/api/paymentReceipts";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import { BrandButton } from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { BrandPill } from "@/components/home/BrandVisuals";
import { PaymentDetailsInputs, RefreshDayPickerSheet } from "./PaymentDetailsField";

// Port of the app's PaymentSection.tsx — the "Payment Details" block on a
// game / tournament / event / club / training camp details page. Only shows
// once the host added payment details (the host alone sees "Add Payment
// Details" before that). Non-host users who joined (or asked to join)
// upload a payment receipt; the host approves or rejects it (optional
// reason, max 100 characters); a rejected receipt can be re-uploaded until
// approved. Every joined member sees everyone's receipt status.

const OK = "#15803D";
const DANGER = "#E11D48";
const WARN = "#B45309";

function DetailRow({ label, value, first }: { label: string; value: string; first?: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the value stays selectable.
    }
  };
  return (
    <div className={`flex items-center gap-2.5 py-[9px] ${first ? "" : "border-t border-border"}`}>
      <div className="min-w-0 flex-1">
        <p className="text-[11.5px] text-muted">{label}</p>
        <p className="mt-px select-text break-words text-[14px] font-bold text-ink">{value}</p>
      </div>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`}>
        <BrandPill label={copied ? "Copied" : "Copy"} kind="soft" />
      </button>
    </div>
  );
}

function GroupLabel({ title, icon }: { title: string; icon: string }) {
  return (
    <div className="mb-0.5 mt-1 flex items-center gap-1.5">
      <Ionicon name={icon} size={14} color={colors.primaryDark} />
      <span className="text-[10.5px] font-bold uppercase tracking-[0.13em] text-primary-dark">{title}</span>
    </div>
  );
}

function StatusLine({ receipt }: { receipt: PaymentReceipt }) {
  if (receipt.status === "approved") {
    return (
      <p className="mt-[9px] flex items-center gap-1.5 text-[13px] font-bold" style={{ color: OK }}>
        <Ionicon name="checkmark-circle" size={20} color={OK} />
        Approved
      </p>
    );
  }
  if (receipt.status === "rejected") {
    return (
      <div className="mt-[9px]">
        <p className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: DANGER }}>
          <Ionicon name="close-circle" size={20} color={DANGER} />
          Rejected
        </p>
        {receipt.reject_reason ? (
          <p className="mt-1 text-[12.5px] leading-[17px] text-ink">
            <span className="text-muted">Reason: </span>
            {receipt.reject_reason}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <p className="mt-[9px] flex items-center gap-1.5 text-[13px] font-bold" style={{ color: WARN }}>
      <Ionicon name="time-outline" size={18} color={WARN} />
      Waiting for host approval
    </p>
  );
}

function ReceiptImage({ uri, onPress, removed }: { uri: string; onPress: () => void; removed?: boolean }) {
  // The image file is cleared 24h after a game/event finishes; the receipt
  // and its approved/rejected status stay.
  if (removed) {
    return (
      <div className="flex h-[170px] w-full flex-col items-center justify-center gap-1.5 rounded-xl bg-surface-raised">
        <Ionicon name="image-outline" size={26} color={colors.muted} />
        <p className="text-[12.5px] font-bold text-muted">Receipt image removed</p>
      </div>
    );
  }
  return (
    <button type="button" onClick={onPress} aria-label="View payment receipt" className="relative block w-full">
      <img src={uri} alt="Payment receipt" className="h-[170px] w-full rounded-xl bg-surface-raised object-cover" />
      <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-lg bg-[rgba(11,11,20,0.6)] px-[7px] py-1 text-[11px] font-bold text-white">
        <Ionicon name="expand-outline" size={12} color="#FFFFFF" />
        View
      </span>
    </button>
  );
}

const RECEIPT_CARD_WIDTH = 250;
const RECEIPT_CARD_GAP = 10;

// Horizontal row of receipt cards with a scroll arrow on each side; an
// arrow dims once there's nothing more to scroll that way.
function ReceiptCarousel({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);
  const update = () => {
    const el = ref.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 2);
    setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
  };
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  });
  const scrollBy = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * (RECEIPT_CARD_WIDTH + RECEIPT_CARD_GAP), behavior: "smooth" });
  const arrow = (side: "left" | "right", enabled: boolean) => (
    <button
      type="button"
      onClick={() => scrollBy(side === "left" ? -1 : 1)}
      disabled={!enabled}
      aria-label={side === "left" ? "Scroll left" : "Scroll right"}
      className={`absolute top-[110px] z-[2] flex h-[34px] w-[34px] items-center justify-center rounded-full border border-border bg-surface shadow-card ${side === "left" ? "-left-1.5" : "-right-1.5"}`}
      style={{ opacity: enabled ? 1 : 0.4 }}
    >
      <Ionicon name={side === "left" ? "chevron-back" : "chevron-forward"} size={18} color={enabled ? colors.primaryDark : colors.muted} />
    </button>
  );
  return (
    <div className="relative">
      <div ref={ref} onScroll={update} className="no-scrollbar flex snap-x snap-mandatory items-start overflow-x-auto px-0.5 py-1" style={{ gap: RECEIPT_CARD_GAP }}>
        {children}
      </div>
      {arrow("left", canLeft)}
      {arrow("right", canRight)}
    </div>
  );
}

export default function PaymentSection({
  entityType,
  entityId,
  viewerKey,
  allowMonthlyRefresh,
  teamCaptains,
  className = "",
}: {
  entityType: PaymentEntityType;
  entityId: string;
  // Changes whenever the viewer's membership changes (joined / requested /
  // left) so their upload access is re-checked straight away.
  viewerKey?: string;
  // Training camps and clubs: monthly receipt refresh (toggle and date).
  allowMonthlyRefresh?: boolean;
  // Tournaments and "as a Team" games: the fee is per team and only each
  // team's captain pays and uploads the receipt (captain user id → team name).
  teamCaptains?: Map<string, string>;
  className?: string;
}) {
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
  const [refreshPickerOpen, setRefreshPickerOpen] = useState(false);

  useEffect(() => {
    if (!viewerUri) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setViewerUri(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewerUri]);

  const details = data?.details;
  if (!data || !userId) return null;

  const role = data.role;
  const isHost = role === "host";
  const teamMode = !!teamCaptains;

  const handleSaveDetails = () => {
    if (!draft) return;
    saveDetails.mutate(draft, {
      onSuccess: () => setEditVisible(false),
      onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save payment details. Try again.")),
    });
  };

  const editSheet = (
    <Modal
      open={editVisible}
      onClose={() => {
        if (saveDetails.isPending) return;
        setEditVisible(false);
      }}
      title="Payment Details"
      subtitle="Leave every field empty to remove payment details."
      footer={<BrandButton label="Save" onClick={handleSaveDetails} loading={saveDetails.isPending} />}
    >
      <div className="pb-2">{draft && <PaymentDetailsInputs value={draft} onChange={setDraft} showEntryFee allowMonthlyRefresh={allowMonthlyRefresh} perTeamFee={teamMode} />}</div>
    </Modal>
  );

  const openEdit = () => {
    setDraft(paymentDetailsToInput(details ?? null));
    setEditVisible(true);
  };

  // No payment details yet: only the host sees a way to add them.
  if (!details) {
    if (!isHost) return null;
    return (
      <div className={className}>
        <BrandButton label="Add Payment Details" kind="out" icon="card-outline" onClick={openEdit} />
        {editSheet}
      </div>
    );
  }

  const canUpload = (role === "member" || role === "pending") && (!teamCaptains || teamCaptains.has(userId));
  const myReceipt = data.receipts.find((r) => r.user_id === userId) ?? null;
  const otherReceipts = data.receipts.filter((r) => r.user_id !== userId);
  const showAllReceipts = isHost || role === "member";

  const hasBank = !!(details.bank_name || details.account_title || details.account_number);
  const hasWallet = !!(details.wallet_name || details.wallet_account_title || details.wallet_number);
  const refreshDay = allowMonthlyRefresh ? (details.monthly_refresh_day ?? null) : null;
  const handleSaveRefreshDay = (day: number) =>
    saveDetails.mutate(
      { ...paymentDetailsToInput(details), refreshDay: String(day) },
      {
        onSuccess: () => setRefreshPickerOpen(false),
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the refresh date. Try again.")),
      }
    );
  const entryFee = details.individual_entry_fee != null && details.individual_entry_fee > 0 ? details.individual_entry_fee : null;
  const editPill = isHost ? (
    <button type="button" onClick={openEdit} aria-label="Edit payment details">
      <BrandPill label="Edit" kind="soft" />
    </button>
  ) : null;

  const handleUpload = async () => {
    if (submitReceipt.isPending) return;
    const assets = await pickImages({});
    if (!assets[0]) return;
    submitReceipt.mutate(
      // The web asset has the same uri/mimeType shape the app's hook expects.
      { userId, asset: assets[0] as never },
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
    <div className={className}>
      {/* Individual Entry Fee — Blaze card above the payment details. */}
      {entryFee !== null && (
        <div className={`relative flex items-center gap-2.5 overflow-hidden rounded-2xl bg-brand px-3 py-[9px] text-obsidian shadow-card ${hasBank || hasWallet ? "mb-4" : ""}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[11px] bg-[rgba(11,11,20,0.14)]">
            <Ionicon name="cash-outline" size={19} color={colors.onPrimary} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-sans-only text-[9.5px] font-bold uppercase tracking-[0.13em] text-obsidian">{teamMode ? "Team" : "Individual"} Entry Fee</p>
            <p className="flex items-baseline gap-1.5">
              <span className="truncate pr-1 font-display text-[24px] font-extrabold leading-7 text-obsidian">Rs {entryFee.toLocaleString()}</span>
              <span className="shrink-0 font-sans-only text-[11px] font-semibold text-obsidian">per {teamMode ? "team" : "player"}</span>
            </p>
          </div>
          {!(hasBank || hasWallet) && editPill}
        </div>
      )}

      {(hasBank || hasWallet) && (
        <>
          <div className="mb-3 flex items-center gap-[7px]">
            <Ionicon name="wallet" size={17} color={colors.primaryDark} />
            <h2 className="flex-1 text-[18.5px] font-black text-ink">Payment Details</h2>
            {editPill}
          </div>

          {/* Details card — Blaze border so it stands out for players. */}
          <div className={`overflow-hidden rounded-[18px] bg-surface shadow-card ${isHost ? "border border-border" : "border-[1.5px] border-primary"}`}>
            {!isHost && (
              <div className="flex items-center gap-2 bg-primary-light px-3.5 py-2.5">
                <Ionicon name="information-circle" size={17} color={colors.primaryDark} />
                <p className="flex-1 text-[12.5px] font-bold text-primary-dark">{teamMode ? "Team captains: pay the host using these details, then upload your team's receipt." : "Pay the host using these details, then upload your receipt."}</p>
              </div>
            )}
            <div className="px-3.5 pb-1.5 pt-2.5">
              {hasBank && (
                <div>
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
                </div>
              )}
              {hasWallet && (
                <div className={hasBank ? "mt-2.5" : ""}>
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
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Training camps and clubs: receipts are cleared every month on this date. */}
      {refreshDay ? (
        <div className="mt-3 flex items-center gap-2.5 rounded-[18px] border border-border bg-surface px-3.5 py-[11px] shadow-card">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-light">
            <Ionicon name="refresh" size={17} color={colors.primaryDark} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold text-ink">Receipts refresh monthly</p>
            <p className="mt-px text-[11.5px] text-muted">Every month on the {ordinalDay(refreshDay)}</p>
          </div>
          {isHost && (
            <button type="button" onClick={() => setRefreshPickerOpen(true)} aria-label="Change refresh date">
              <BrandPill label="Change" kind="soft" />
            </button>
          )}
        </div>
      ) : null}
      {isHost && allowMonthlyRefresh && (
        <RefreshDayPickerSheet open={refreshPickerOpen} value={refreshDay} onClose={() => setRefreshPickerOpen(false)} onSelect={handleSaveRefreshDay} saving={saveDetails.isPending} />
      )}

      {/* Your own receipt (non-host) */}
      {canUpload && !myReceipt && (
        <BrandButton label="Upload Payment Receipt" icon="cloud-upload-outline" onClick={handleUpload} loading={submitReceipt.isPending} className="mt-3" />
      )}
      {canUpload && myReceipt && (
        <div className="mt-3 rounded-[18px] border border-border bg-surface p-3 shadow-card sm:max-w-sm">
          <p className="mb-[9px] text-[15px] font-black text-ink">{teamCaptains ? `Team Payment Receipt${teamCaptains.get(userId) ? ` · ${teamCaptains.get(userId)}` : ""}` : "Your Payment Receipt"}</p>
          <ReceiptImage uri={myReceipt.image_url} removed={!!myReceipt.image_deleted_at} onPress={() => setViewerUri(myReceipt.image_url)} />
          <StatusLine receipt={myReceipt} />
          {myReceipt.status !== "approved" && (
            <div className="mt-[11px] flex gap-2">
              <BrandButton label="Cancel" kind="dan" small icon="trash-outline" onClick={handleCancel} loading={cancelReceipt.isPending} disabled={submitReceipt.isPending} className="flex-1" />
              {myReceipt.status === "rejected" && (
                <BrandButton label="Re-upload" small icon="cloud-upload-outline" onClick={handleUpload} loading={submitReceipt.isPending} disabled={cancelReceipt.isPending} className="flex-1" />
              )}
            </div>
          )}
        </div>
      )}

      {/* Everyone's receipts — host reviews them; joined members see each other's status. */}
      {showAllReceipts && otherReceipts.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Payment Receipts · {otherReceipts.length}</p>
          <ReceiptCarousel>
            {otherReceipts.map((r) => {
              const name = r.profiles?.full_name ?? "Player";
              const busy = reviewingId === r.id;
              return (
                <div key={r.id} className="shrink-0 snap-start rounded-[18px] border border-border bg-surface p-3 shadow-card" style={{ width: RECEIPT_CARD_WIDTH }}>
                  <div className="mb-[9px] flex items-center gap-2.5">
                    <Avatar url={r.profiles?.avatar} name={name} size={34} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold text-ink">{name}</p>
                      {teamCaptains?.get(r.user_id) && <p className="truncate text-[11.5px] text-muted">Captain · {teamCaptains.get(r.user_id)}</p>}
                    </div>
                  </div>
                  <ReceiptImage uri={r.image_url} removed={!!r.image_deleted_at} onPress={() => setViewerUri(r.image_url)} />
                  <StatusLine receipt={r} />
                  {isHost && r.status === "pending" && (
                    <div className="mt-[11px] flex gap-2">
                      <BrandButton label="Approve" kind="win" small icon="checkmark" onClick={() => handleApprove(r)} loading={busy && !rejecting} disabled={busy} className="flex-1" />
                      <BrandButton
                        label="Reject"
                        kind="danf"
                        small
                        icon="close"
                        onClick={() => {
                          setReason("");
                          setRejecting(r);
                        }}
                        disabled={busy}
                        className="flex-1"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </ReceiptCarousel>
        </div>
      )}

      {/* Host: reject with an optional reason */}
      <Modal
        open={!!rejecting}
        onClose={() => {
          if (reviewReceipt.isPending) return;
          setRejecting(null);
        }}
        title="Reject Receipt"
        subtitle={rejecting?.profiles?.full_name ? `${rejecting.profiles.full_name} will see this and can re-upload.` : "The player will see this and can re-upload."}
        footer={<BrandButton label="Reject" kind="danf" icon="close" onClick={handleConfirmReject} loading={reviewReceipt.isPending} />}
      >
        <div className="pb-2">
          <p className="mb-[7px] text-[10.5px] font-bold uppercase tracking-[0.13em] text-muted">Reason (optional)</p>
          <div className="relative">
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 100))}
              placeholder="e.g. Amount doesn't match the entry fee"
              maxLength={100}
              aria-label="Reason for rejecting"
              className="block h-[76px] w-full resize-none rounded-2xl border-[1.5px] border-border bg-surface px-4 pb-5 pt-3 text-ink outline-none placeholder:text-muted focus:border-primary focus:bg-primary-light"
            />
            <span className="absolute bottom-2 right-3 text-xs text-muted">{reason.length}/100</span>
          </div>
        </div>
      </Modal>

      {/* Host: edit payment details */}
      {editSheet}

      {/* Full-screen receipt viewer */}
      {viewerUri &&
        createPortal(
          <div className="fixed inset-0 z-[95] flex items-center justify-center bg-[rgba(5,5,10,0.95)]" onClick={() => setViewerUri(null)}>
            <img src={viewerUri} alt="Payment receipt" className="max-h-[85dvh] max-w-[92vw] object-contain" onClick={(e) => e.stopPropagation()} />
            <button
              type="button"
              onClick={() => setViewerUri(null)}
              aria-label="Close"
              className="absolute right-4 top-[calc(env(safe-area-inset-top)+12px)] flex h-[38px] w-[38px] items-center justify-center rounded-xl bg-white/[0.14] hover:bg-white/20"
            >
              <Ionicon name="close" size={20} color="#FFFFFF" />
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}
