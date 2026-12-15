import type * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";
import { supabase } from "../supabase";
import { uploadImage } from "../upload";
import type { Database } from "../../types/database.types";

// Optional host payment details (bank account / digital wallet) on a game,
// tournament, event, team, club or training camp, plus each non-host user's
// payment receipt (pending → approved / rejected with an optional reason).
// Every write goes through a SECURITY DEFINER RPC that checks the caller's
// role — see supabase/migrations/20261130_payment_details_and_receipts.sql.

export type PaymentEntityType = "game" | "event" | "squad";
export type PaymentViewerRole = "host" | "member" | "pending" | "none";
export type PaymentDetailsRow = Database["public"]["Tables"]["entity_payment_details"]["Row"];
export type PaymentReceiptStatus = "pending" | "approved" | "rejected";

export type PaymentDetailsInput = {
  // Whole rupees, digits only ("" = not set).
  entryFee: string;
  bankName: string;
  accountTitle: string;
  accountNumber: string;
  walletName: string;
  walletAccountTitle: string;
  walletNumber: string;
  // Training camps only: day of the month (1–31) on which every payment
  // receipt is cleared so members upload a new one ("" = off).
  refreshDay: string;
};

export const EMPTY_PAYMENT_DETAILS: PaymentDetailsInput = {
  entryFee: "",
  bankName: "",
  accountTitle: "",
  accountNumber: "",
  walletName: "",
  walletAccountTitle: "",
  walletNumber: "",
  refreshDay: "",
};

export type PaymentReceipt = Database["public"]["Tables"]["payment_receipts"]["Row"] & {
  status: PaymentReceiptStatus;
  profiles: { id: string; full_name: string | null; avatar: string | null } | null;
};

export type PaymentOverview = {
  details: PaymentDetailsRow | null;
  role: PaymentViewerRole;
  receipts: PaymentReceipt[];
};

export function parseEntryFee(value: string): number | null {
  const n = parseInt(value.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function parseRefreshDay(value: string): number | null {
  const n = parseInt(value, 10);
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

// "1st", "2nd", "3rd", "4th" … "21st", "31st".
export function ordinalDay(day: number): string {
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  const suffix = day % 10 === 1 ? "st" : day % 10 === 2 ? "nd" : day % 10 === 3 ? "rd" : "th";
  return `${day}${suffix}`;
}

// Bank account / digital wallet only (not the entry fee).
export function hasBankOrWalletDetails(input: PaymentDetailsInput): boolean {
  const { entryFee: _fee, refreshDay: _day, ...rest } = input;
  return Object.values(rest).some((v) => v.trim().length > 0);
}

export function hasPaymentDetails(input: PaymentDetailsInput): boolean {
  return hasBankOrWalletDetails(input) || parseEntryFee(input.entryFee) !== null;
}

export function paymentDetailsToInput(row: PaymentDetailsRow | null): PaymentDetailsInput {
  if (!row) return { ...EMPTY_PAYMENT_DETAILS };
  return {
    entryFee: row.individual_entry_fee != null && row.individual_entry_fee > 0 ? String(row.individual_entry_fee) : "",
    bankName: row.bank_name ?? "",
    accountTitle: row.account_title ?? "",
    accountNumber: row.account_number ?? "",
    walletName: row.wallet_name ?? "",
    walletAccountTitle: row.wallet_account_title ?? "",
    walletNumber: row.wallet_number ?? "",
    refreshDay: row.monthly_refresh_day ? String(row.monthly_refresh_day) : "",
  };
}

export async function fetchPaymentOverview(
  entityType: PaymentEntityType,
  entityId: string
): Promise<PaymentOverview> {
  const [detailsRes, roleRes, receiptsRes] = await Promise.all([
    supabase
      .from("entity_payment_details")
      .select("*")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .maybeSingle(),
    supabase.rpc("payment_viewer_role", { p_type: entityType, p_id: entityId }),
    supabase
      .from("payment_receipts")
      .select("*, profiles(id, full_name, avatar)")
      .eq("entity_type", entityType)
      .eq("entity_id", entityId)
      .order("created_at", { ascending: true }),
  ]);
  if (detailsRes.error) throw detailsRes.error;
  if (roleRes.error) throw roleRes.error;
  if (receiptsRes.error) throw receiptsRes.error;
  return {
    details: detailsRes.data ?? null,
    role: ((roleRes.data as string | null) ?? "none") as PaymentViewerRole,
    receipts: (receiptsRes.data ?? []) as unknown as PaymentReceipt[],
  };
}

export async function savePaymentDetails(
  entityType: PaymentEntityType,
  entityId: string,
  input: PaymentDetailsInput
): Promise<void> {
  const { error } = await supabase.rpc("save_payment_details", {
    p_type: entityType,
    p_id: entityId,
    p_bank_name: input.bankName.trim(),
    p_account_title: input.accountTitle.trim(),
    p_account_number: input.accountNumber.trim(),
    p_wallet_name: input.walletName.trim(),
    p_wallet_account_title: input.walletAccountTitle.trim(),
    p_wallet_number: input.walletNumber.trim(),
    p_individual_entry_fee: parseEntryFee(input.entryFee),
    p_monthly_refresh_day: parseRefreshDay(input.refreshDay),
  });
  if (error) throw error;
}

// Called by the create pages right after the game/event/squad row exists.
// Nothing filled in → nothing saved. A failure never undoes the create; the
// host can add the details later from the details page.
export async function savePaymentDetailsAfterCreate(
  entityType: PaymentEntityType,
  entityId: string,
  input: PaymentDetailsInput,
  noun: string
): Promise<void> {
  if (!hasPaymentDetails(input)) return;
  try {
    await savePaymentDetails(entityType, entityId, input);
  } catch {
    Alert.alert(
      "Payment details not saved",
      `Your ${noun} was created, but its payment details couldn't be saved. You can add them from its details page.`
    );
  }
}

export async function submitPaymentReceipt(
  entityType: PaymentEntityType,
  entityId: string,
  userId: string,
  asset: ImagePicker.ImagePickerAsset
): Promise<void> {
  const { publicUrl } = await uploadImage(asset, { bucket: "payment-receipts", pathPrefix: userId });
  const { error } = await supabase.rpc("submit_payment_receipt", {
    p_type: entityType,
    p_id: entityId,
    p_image_url: publicUrl,
  });
  if (error) throw error;
}

export async function cancelPaymentReceipt(entityType: PaymentEntityType, entityId: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_payment_receipt", { p_type: entityType, p_id: entityId });
  if (error) throw error;
}

export async function reviewPaymentReceipt(receiptId: string, approve: boolean, reason: string | null): Promise<void> {
  const { error } = await supabase.rpc("review_payment_receipt", {
    p_receipt_id: receiptId,
    p_approve: approve,
    p_reason: reason,
  });
  if (error) throw error;
}
