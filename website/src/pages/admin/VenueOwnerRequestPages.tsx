import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { colors } from "@app/constants/theme";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { buildVenuePayload, emptyVenueForm, type VenueFormState } from "@/lib/venueForm";
import { approveVenueOwnerRequest, fetchVenueOwnerRequest, fetchVenueOwnerRequests, rejectVenueOwnerRequest, requestToForm, updateVenueOwnerRequest } from "@/lib/venueOwnerRequests";
import { SuperAdminHeader } from "@/components/admin/AdminMenus";
import { AdminPageHeader, EmptyBox, GradientAction, Loading, PageBody, useAdminPaths } from "@/components/admin/AdminParts";
import VenueFormFields from "@/components/admin/VenueFormFields";
import { BrandPill } from "@/components/home/BrandVisuals";
import { Ionicon } from "@/components/icons/Icon";
import { SkeletonCardRows } from "@/components/ui/Skeleton";
import Spinner from "@/components/ui/Spinner";
import { useGoBack } from "@/routes/navigation";

type Status = "pending" | "approved" | "rejected";
const STATUS_TABS: { key: Status; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
];

// Port of VenueOwnerRequestsScreen: venues sent from "Login as Venue Owner",
// waiting for (or already given) a superadmin decision.
export function VenueOwnerRequestsPage() {
  const p = useAdminPaths();
  const [status, setStatus] = useState<Status>("pending");
  const { data, isLoading, isError, error } = useQuery({ queryKey: ["venueOwnerRequests", status], queryFn: () => fetchVenueOwnerRequests(status) });
  return (
    <div className="pb-16">
      <SuperAdminHeader active="ownerRequests" title="Requested Venue Owners" />
      <div className="mx-auto w-full max-w-7xl px-3.5 pt-5 sm:px-4 lg:px-8">
        <div className="mb-3 flex gap-2">
          {STATUS_TABS.map((t) => (
            <button key={t.key} type="button" aria-pressed={status === t.key} onClick={() => setStatus(t.key)}>
              <BrandPill label={t.label} kind={status === t.key ? "pri" : "line"} />
            </button>
          ))}
        </div>
        {isLoading ? (
          <SkeletonCardRows />
        ) : isError ? (
          <EmptyBox icon="cloud-offline-outline" text={getFriendlyErrorMessage(error, "Could not load the requests.")} />
        ) : (data ?? []).length === 0 ? (
          <EmptyBox icon="business-outline" text={`No ${status} requests`} />
        ) : (
          <div className="flex flex-col gap-2.5">
            {data!.map((item) => (
              <Link key={item.id} to={p.ownerRequest(item.id)} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-card transition hover:border-primary/40">
                <span className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[14px] bg-primary-light">
                  <Ionicon name="business" size={22} color={colors.primaryDark} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-black text-ink">{item.name}</span>
                  <span className="mt-0.5 block truncate text-xs text-muted">{[item.profiles?.full_name, item.profiles?.email].filter(Boolean).join(" · ") || "Unknown applicant"}</span>
                  <span className="mt-0.5 block truncate text-[11.5px] text-muted">
                    {[item.city, new Date(item.created_at).toLocaleDateString("en-PK", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}
                  </span>
                </span>
                <Ionicon name="chevron-forward" size={18} color={colors.muted} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// Port of VenueOwnerRequestDetailScreen: everything the applicant submitted,
// editable (Save), then Approve (creates the venue and gives them the venue
// owner dashboard) or Reject (they can apply again).
export function VenueOwnerRequestDetailPage() {
  const { requestId = "" } = useParams();
  const p = useAdminPaths();
  const goBack = useGoBack(p.ownerRequests);
  const qc = useQueryClient();
  const { data: request, isLoading } = useQuery({ queryKey: ["venueOwnerRequest", requestId], queryFn: () => fetchVenueOwnerRequest(requestId) });
  const [form, setForm] = useState<VenueFormState>(emptyVenueForm);
  const [initialized, setInitialized] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "approve" | "reject">(null);

  useEffect(() => {
    if (request && !initialized) {
      setForm(requestToForm(request));
      setInitialized(true);
    }
  }, [request, initialized]);

  const isPending = request?.status === "pending";
  const refreshLists = () => {
    qc.invalidateQueries({ queryKey: ["venueOwnerRequests"] });
    qc.invalidateQueries({ queryKey: ["venueOwnerRequest", requestId] });
    qc.invalidateQueries({ queryKey: ["allVenues"] });
  };

  // Saves any edits first, so Approve always creates the venue on screen.
  const saveEdits = async () => {
    const payload = await buildVenuePayload(form);
    if (!payload) return false;
    await updateVenueOwnerRequest(requestId, payload);
    return true;
  };
  const run = async (kind: "save" | "approve" | "reject", action: () => Promise<void>, fallback: string) => {
    if (busy) return;
    setBusy(kind);
    try {
      await action();
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, fallback));
    } finally {
      setBusy(null);
    }
  };

  const handleSave = () =>
    run(
      "save",
      async () => {
        if (!(await saveEdits())) return;
        refreshLists();
        Alert.alert("Saved", "The request's details were updated.");
      },
      "Could not save the changes."
    );
  const handleApprove = () =>
    Alert.alert("Approve Request", `Create "${form.name.trim() || "this venue"}" and give its owner the venue owner dashboard?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Approve",
        onPress: () =>
          run(
            "approve",
            async () => {
              if (!(await saveEdits())) return;
              await approveVenueOwnerRequest(requestId);
              refreshLists();
              Alert.alert("Approved", "The venue was created and its owner now has full access.");
              goBack();
            },
            "Could not approve the request."
          ),
      },
    ]);
  const handleReject = () =>
    Alert.alert("Reject Request", "The applicant will be told their request was rejected, and can apply again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reject",
        style: "destructive",
        onPress: () =>
          run(
            "reject",
            async () => {
              await rejectVenueOwnerRequest(requestId);
              refreshLists();
              goBack();
            },
            "Could not reject the request."
          ),
      },
    ]);

  if (isLoading || (request && !initialized)) return <Loading />;

  return (
    <>
      <AdminPageHeader narrow title="Venue Request" backTo={p.ownerRequests} right={isPending ? <GradientAction label="Save" onPress={handleSave} pending={busy === "save"} disabled={!!busy} /> : undefined} />
      <PageBody narrow>
        {!request ? (
          <EmptyBox icon="business-outline" text="This request no longer exists." />
        ) : (
          <>
            <div className="mb-[18px] flex items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 shadow-card">
              <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full bg-primary-light">
                <Ionicon name="person" size={20} color={colors.primaryDark} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-ink">{request.profiles?.full_name ?? "Unknown applicant"}</p>
                <p className="truncate text-xs text-muted">{request.profiles?.email ?? ""}</p>
              </div>
              <BrandPill label={request.status === "pending" ? "Pending" : request.status === "approved" ? "Approved" : "Rejected"} kind={request.status === "pending" ? "soft" : request.status === "approved" ? "pri" : "mute"} />
            </div>
            <fieldset disabled={!isPending || !!busy} className={isPending ? undefined : "pointer-events-none opacity-75"}>
              <VenueFormFields value={form} onChange={setForm} showRating={false} showActive={false} />
            </fieldset>
            {isPending && (
              <div className="mt-5 flex gap-2.5">
                <button type="button" onClick={handleReject} disabled={!!busy} className="press flex h-[50px] flex-1 items-center justify-center rounded-xl border-[1.5px] border-danger text-[15px] font-extrabold text-danger hover:bg-danger-light disabled:opacity-60">
                  {busy === "reject" ? <Spinner size={20} color={colors.danger} /> : "Reject"}
                </button>
                <button type="button" onClick={handleApprove} disabled={!!busy} className="press flex h-[50px] flex-1 items-center justify-center rounded-xl bg-brand text-[15px] font-extrabold text-obsidian shadow-cta hover:brightness-105 disabled:opacity-60">
                  {busy === "approve" ? <Spinner size={20} color="#0B0B14" /> : "Approve"}
                </button>
              </div>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}
