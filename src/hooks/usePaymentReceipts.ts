import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type * as ImagePicker from "expo-image-picker";
import { supabase } from "../lib/supabase";
import { useAuthStore } from "../store/authStore";
import { uniqueChannelName } from "../lib/realtimeChannel";
import {
  cancelPaymentReceipt,
  fetchPaymentOverview,
  reviewPaymentReceipt,
  savePaymentDetails,
  submitPaymentReceipt,
  type PaymentDetailsInput,
  type PaymentEntityType,
} from "../lib/api/paymentReceipts";

const overviewKey = (entityType: PaymentEntityType, entityId: string | undefined) =>
  ["paymentOverview", entityType, entityId] as const;

// Payment details + receipts for one game/event/squad, kept live: any
// receipt upload, cancel, approve or reject (by anyone) refetches it.
// `viewerKey` (e.g. the screen's joined/requested state) refetches the
// caller's role the moment they join, leave or get approved.
export function usePaymentOverview(
  entityType: PaymentEntityType,
  entityId: string | undefined,
  userId: string | undefined,
  viewerKey?: string
) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: [...overviewKey(entityType, entityId), userId, viewerKey ?? ""],
    queryFn: () => fetchPaymentOverview(entityType, entityId as string),
    enabled: !!entityId && !!userId,
    staleTime: 10_000,
    retry: 1,
    // Keep showing the section while a new viewerKey refetches.
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (!entityId || !userId) return;
    const invalidate = () => qc.invalidateQueries({ queryKey: overviewKey(entityType, entityId) });
    const channel = supabase
      .channel(uniqueChannelName(`paymentOverview:${entityType}:${entityId}`))
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment_receipts", filter: `entity_id=eq.${entityId}` },
        invalidate
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "entity_payment_details", filter: `entity_id=eq.${entityId}` },
        invalidate
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [entityType, entityId, userId, qc]);

  return query;
}

export function useSavePaymentDetails(entityType: PaymentEntityType, entityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentDetailsInput) => savePaymentDetails(entityType, entityId, input),
    onSettled: () => qc.invalidateQueries({ queryKey: overviewKey(entityType, entityId) }),
  });
}

export function useSubmitPaymentReceipt(entityType: PaymentEntityType, entityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ userId, asset }: { userId: string; asset: ImagePicker.ImagePickerAsset }) =>
      submitPaymentReceipt(entityType, entityId, userId, asset),
    onSettled: () => qc.invalidateQueries({ queryKey: overviewKey(entityType, entityId) }),
  });
}

export function useCancelPaymentReceipt(entityType: PaymentEntityType, entityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => cancelPaymentReceipt(entityType, entityId),
    onSettled: () => qc.invalidateQueries({ queryKey: overviewKey(entityType, entityId) }),
  });
}

export function useReviewPaymentReceipt(entityType: PaymentEntityType, entityId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ receiptId, approve, reason }: { receiptId: string; approve: boolean; reason: string | null }) =>
      reviewPaymentReceipt(receiptId, approve, reason),
    onSettled: () => qc.invalidateQueries({ queryKey: overviewKey(entityType, entityId) }),
  });
}

// Each user's receipt status for one game/event/squad (user id → status) —
// drives the green (approved) / red (rejected) star on member avatars and
// team cards. Only what the viewer is allowed to see (their own receipt, or
// everyone's for the host and joined members).
export function usePaymentStatusMap(entityType: PaymentEntityType, entityId: string | undefined) {
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data } = usePaymentOverview(entityType, entityId, userId);
  const map = new Map<string, "pending" | "approved" | "rejected">();
  (data?.receipts ?? []).forEach((r) => map.set(r.user_id, r.status as "pending" | "approved" | "rejected"));
  return map;
}
