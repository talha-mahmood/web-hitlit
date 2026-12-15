import { useCallback, useEffect, useState } from "react";
import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { useLoginIntentStore } from "@app/store/loginIntentStore";
import { useProfileStore } from "@app/store/profileStore";
import { signOutGoogle } from "@app/lib/googleAuth";
import { signOutWithPushCleanup } from "@app/lib/pushNotifications";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { buildVenuePayload, emptyVenueForm, type VenueFormState } from "@/lib/venueForm";
import { acknowledgeVenueOwnerRejection, checkVenueOwnerEligible, fetchMyLatestVenueOwnerRequest, submitVenueOwnerRequest, type VenueOwnerRequest } from "@/lib/venueOwnerRequests";
import { GlassIconButton, Loading, PageBody } from "@/components/admin/AdminParts";
import VenueFormFields from "@/components/admin/VenueFormFields";
import { Ionicon } from "@/components/icons/Icon";
import Spinner from "@/components/ui/Spinner";

// Port of VenueOwnerGateScreen, shown to someone who signed in from "Login as
// Venue Owner" and isn't an owner yet: the Create Venue form, or a pop-up for
// a sent / pending / rejected request or an existing player account.
// Approval flips the profile to 'owner' live and RootGate then opens the
// venue dashboard.
type Phase = "loading" | "form" | "sent" | "pending" | "rejected" | "conflict" | "error";

// Allows for clock differences between this device and the server when
// deciding whether the profile existed before this sign-in started.
const SIGN_IN_SKEW_MS = 10 * 60 * 1000;

const POPUPS: Partial<Record<Phase, { icon: string; title: string; body: string }>> = {
  sent: { icon: "paper-plane", title: "Request Sent", body: "Your request has been sent to the admin. Please wait for approval." },
  pending: { icon: "time", title: "Waiting for Approval", body: "Your request has been sent to the admin. Please wait for approval." },
  rejected: { icon: "close-circle", title: "Request Rejected", body: "Your request has been rejected." },
  conflict: { icon: "person-circle", title: "Existing User Account", body: "Please delete your account from Account Settings first, then try to log in as a Venue Owner." },
  error: { icon: "cloud-offline", title: "Couldn't Load", body: "Please check your internet connection and try again." },
};

export default function VenueOwnerGatePage() {
  const userId = useAuthStore((s) => s.session?.user.id);
  const setIntent = useLoginIntentStore((s) => s.setIntent);
  const ownerSignInAt = useLoginIntentStore((s) => s.ownerSignInAt);
  const profileCreatedAt = useProfileStore((s) => s.profile?.created_at);
  const [phase, setPhase] = useState<Phase>("loading");
  const [request, setRequest] = useState<VenueOwnerRequest | null>(null);
  const [form, setForm] = useState<VenueFormState>(emptyVenueForm);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setPhase("loading");
    try {
      const latest = await fetchMyLatestVenueOwnerRequest(userId);
      setRequest(latest);
      if (!latest) {
        // Never applied before: only a brand-new account (made by this
        // venue-owner sign-in) can apply, never an existing player account.
        const existedBefore = !!ownerSignInAt && !!profileCreatedAt && new Date(profileCreatedAt).getTime() < ownerSignInAt - SIGN_IN_SKEW_MS;
        const eligible = existedBefore ? false : await checkVenueOwnerEligible();
        setPhase(eligible ? "form" : "conflict");
      } else if (latest.status === "pending") setPhase("pending");
      else if (latest.status === "rejected" && !latest.rejection_seen) setPhase("rejected");
      else setPhase("form");
    } catch {
      setPhase("error");
    }
    // Only the signed-in account decides when to reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  // "Back" leaves the venue-owner flow and returns to the sign-in page.
  const backToLogin = async () => {
    if (leaving) return;
    setLeaving(true);
    if (phase === "rejected" && request) await acknowledgeVenueOwnerRejection(request.id).catch(() => undefined);
    setIntent("user");
    await signOutGoogle().catch(() => undefined);
    await signOutWithPushCleanup();
  };

  const handleSave = async () => {
    if (!userId || saving) return;
    setSaving(true);
    try {
      const payload = await buildVenuePayload(form, { requireContact: true });
      if (!payload) return;
      await submitVenueOwnerRequest(userId, payload);
      setPhase("sent");
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      // Refused by the database: an existing player account, or a request
      // that is already open (never create a duplicate).
      if (/row-level security/i.test(message)) setPhase("conflict");
      else if (/already have a request|venue_owner_requests_one_pending|duplicate key/i.test(message)) setPhase("pending");
      else Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send your request."));
    } finally {
      setSaving(false);
    }
  };

  const popup = POPUPS[phase];

  return (
    <div className="min-h-dvh bg-app">
      <div className="mx-auto w-full max-w-2xl sm:px-4 sm:pt-5 lg:px-8">
        <header className="brand-banner rounded-b-[26px] px-4 pb-4 pt-[calc(env(safe-area-inset-top)+12px)] sm:rounded-hero sm:px-6 sm:pb-5 sm:pt-5">
          <div className="flex min-h-[40px] items-center gap-2.5">
            <GlassIconButton icon="chevron-back" label="Back to sign in" onPress={backToLogin} />
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-bold tracking-[0.15em] text-blaze">VENUE OWNER</p>
              <h1 className="truncate text-[21px] font-black leading-tight text-[#F4F3F0] sm:text-[23px]">Create Venue</h1>
            </div>
          </div>
        </header>
      </div>

      {phase === "loading" ? (
        <Loading />
      ) : phase === "form" ? (
        <PageBody narrow>
          <form onSubmit={(e) => (e.preventDefault(), void handleSave())}>
            <p className="mb-4 text-[12.5px] leading-[18px] text-muted">
              Fill in your venue's details and tap Save. The HitLit team will review it. Once approved, you'll get your venue owner dashboard.
            </p>
            <VenueFormFields value={form} onChange={setForm} showRating={false} showActive={false} requireContact />
            <button type="submit" disabled={saving} className="press mt-2 flex h-[50px] w-full items-center justify-center rounded-xl bg-brand text-[15px] font-extrabold text-obsidian shadow-cta transition hover:brightness-105 disabled:opacity-60">
              {saving ? <Spinner size={20} color="#0B0B14" /> : "Save"}
            </button>
          </form>
        </PageBody>
      ) : null}

      {popup && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/55 px-6">
          <div role="dialog" aria-modal="true" aria-label={popup.title} className="flex w-full max-w-[420px] animate-fadeUp flex-col items-center rounded-2xl bg-surface p-6 text-center shadow-hero">
            <span className="flex h-[60px] w-[60px] items-center justify-center rounded-full bg-primary-light">
              <Ionicon name={popup.icon} size={30} color={colors.primaryDark} />
            </span>
            <h2 className="mt-3.5 text-[20px] font-black text-ink">{popup.title}</h2>
            <p className="mt-2 text-sm leading-5 text-muted">{popup.body}</p>
            {phase === "error" && (
              <button type="button" onClick={() => void load()} className="mt-3.5 text-sm font-bold text-primary-dark hover:underline">
                Try Again
              </button>
            )}
            <button type="button" onClick={backToLogin} disabled={leaving} className="press mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-brand text-[15px] font-extrabold text-obsidian shadow-cta transition hover:brightness-105 disabled:opacity-60">
              {leaving ? <Spinner size={20} color="#0B0B14" /> : "Back"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
