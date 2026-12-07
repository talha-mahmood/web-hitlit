import { useEffect, useState } from "react";
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Modal, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { SunsetBackdrop } from "../../components/GradientFill";
import VenueFormFields, { buildVenuePayload, emptyVenueForm, type VenueFormState } from "../../components/VenueFormFields";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { useAuthStore } from "../../store/authStore";
import { useLoginIntentStore } from "../../store/loginIntentStore";
import { useProfileStore } from "../../store/profileStore";
import { signOutGoogle } from "../../lib/googleAuth";
import { signOutWithPushCleanup } from "../../lib/pushNotifications";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import {
  acknowledgeVenueOwnerRejection,
  checkVenueOwnerEligible,
  fetchMyLatestVenueOwnerRequest,
  submitVenueOwnerRequest,
  type VenueOwnerRequest,
} from "../../lib/api/venueOwnerRequests";

// Shown (by RootNavigator) to someone who signed in from "Login as Venue
// Owner" and isn't an owner yet:
//   • no request (or an already-seen rejection) → the Create Venue form;
//     Save sends it to the superadmin → "Request sent" popup.
//   • a pending request → only the "waiting for approval" popup.
//   • a just-rejected request → "Your request has been rejected" popup; the
//     next venue-owner login shows a fresh form to apply again (a new
//     request — the rejected one stays as history).
//   • an account that was already a normal player account → "delete your
//     existing account first" popup (role-conflict rule, also enforced by
//     the backend insert policy). The account itself is never changed.
// Approval flips the profile to 'owner' (live, via the profile subscription)
// and RootNavigator then shows the full venue owner dashboard instead.
type Phase = "loading" | "form" | "sent" | "pending" | "rejected" | "conflict" | "error";

// Grace for clock skew between the device and the server when deciding
// whether the profile existed before this venue-owner sign-in started.
const SIGN_IN_SKEW_MS = 10 * 60 * 1000;

export default function VenueOwnerGateScreen() {
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const setIntent = useLoginIntentStore((s) => s.setIntent);
  const ownerSignInAt = useLoginIntentStore((s) => s.ownerSignInAt);
  const profileCreatedAt = useProfileStore((s) => s.profile?.created_at);
  const [phase, setPhase] = useState<Phase>("loading");
  const [request, setRequest] = useState<VenueOwnerRequest | null>(null);
  const [form, setForm] = useState<VenueFormState>(emptyVenueForm);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!userId) return;
    setPhase("loading");
    try {
      const latest = await fetchMyLatestVenueOwnerRequest(userId);
      setRequest(latest);
      if (!latest) {
        // Never applied before: only a brand-new account (made by this
        // venue-owner sign-in) can apply — never an existing player account.
        const existedBefore =
          !!ownerSignInAt && !!profileCreatedAt && new Date(profileCreatedAt).getTime() < ownerSignInAt - SIGN_IN_SKEW_MS;
        const eligible = existedBefore ? false : await checkVenueOwnerEligible();
        setPhase(eligible ? "form" : "conflict");
      } else if (latest.status === "pending") setPhase("pending");
      else if (latest.status === "rejected" && !latest.rejection_seen) setPhase("rejected");
      else setPhase("form");
    } catch {
      setPhase("error");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  // "Back" — leaves the venue-owner flow and returns to the Login screen.
  const backToLogin = async () => {
    if (phase === "rejected" && request) {
      await acknowledgeVenueOwnerRejection(request.id).catch(() => undefined);
    }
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
      // Backend refused: the insert policy's role-conflict rule, or an open
      // request already exists (never create a duplicate).
      if (/row-level security/i.test(message)) setPhase("conflict");
      else if (/venue_owner_requests_one_pending|duplicate key/i.test(message)) setPhase("pending");
      else Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send your request."));
    } finally {
      setSaving(false);
    }
  };

  const popup =
    phase === "sent"
      ? { icon: "paper-plane" as const, title: "Request Submitted", body: "Your request has been submitted to the admin. Please wait for approval." }
      : phase === "pending"
        ? { icon: "time" as const, title: "Waiting for Approval", body: "Your request has been submitted to the admin. Please wait for approval." }
        : phase === "rejected"
          ? { icon: "close-circle" as const, title: "Request Rejected", body: "Your venue owner registration request has been rejected." }
          : phase === "conflict"
            ? { icon: "person-circle" as const, title: "Existing User Account", body: "Please delete your existing user account from Account Settings before registering as a Venue Owner." }
          : phase === "error"
            ? { icon: "cloud-offline" as const, title: "Couldn't Load", body: "Please check your internet connection and try again." }
            : null;

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 8 }}>
        <BrandIconButton onPress={backToLogin} />
        <View className="flex-1">
          <Text className="font-bold" style={{ fontSize: 10.5, letterSpacing: 1.5, color: colors.blaze }}>VENUE OWNER</Text>
          <Text numberOfLines={1} className="text-ink font-black" style={{ fontSize: 23 }}>Create Venue</Text>
        </View>
      </BrandHeader>

      {phase === "loading" ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : phase === "form" ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 20, paddingBottom: 60 + insets.bottom }} keyboardShouldPersistTaps="handled">
          <Text className="text-muted" style={{ fontSize: 12.5, lineHeight: 18, marginBottom: 16 }}>
            Fill in your venue's details and tap Save. The HitLit team will review it — once approved, you'll get your venue owner dashboard.
          </Text>
          <VenueFormFields value={form} onChange={setForm} showRating={false} showActive={false} requireContact />
          <Pressable
            onPress={handleSave}
            disabled={saving}
            accessibilityRole="button"
            className="w-full items-center justify-center rounded-xl"
            style={{ marginTop: 22, height: 50, overflow: "hidden", opacity: saving ? 0.6 : 1, ...primaryButtonShadow }}
          >
            <SunsetBackdrop radius={12} />
            {saving ? <ActivityIndicator color={colors.onPrimary} /> : <Text className="font-extrabold" style={{ fontSize: 15, color: colors.onPrimary }}>Save</Text>}
          </Pressable>
        </ScrollView>
      ) : (
        <View className="flex-1" />
      )}

      <Modal visible={!!popup} transparent animationType="fade" onRequestClose={backToLogin} statusBarTranslucent>
        <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.55)" }}>
          {popup ? (
            <View className="w-full items-center bg-surface rounded-2xl" style={{ maxWidth: 420, padding: 24, ...cardShadow }}>
              <View className="items-center justify-center" style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: colors.primaryLight }}>
                <Ionicons name={popup.icon} size={30} color={colors.primaryDark} />
              </View>
              <Text className="text-ink font-black text-center" style={{ fontSize: 20, marginTop: 14 }}>{popup.title}</Text>
              <Text className="text-muted text-center" style={{ fontSize: 14, lineHeight: 20, marginTop: 8 }}>{popup.body}</Text>
              {phase === "error" ? (
                <Pressable onPress={load} hitSlop={6} style={{ marginTop: 14 }}>
                  <Text className="font-bold" style={{ color: colors.primaryDark }}>Try Again</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={backToLogin}
                accessibilityRole="button"
                className="w-full items-center justify-center rounded-xl"
                style={{ marginTop: 20, height: 48, overflow: "hidden", ...primaryButtonShadow }}
              >
                <SunsetBackdrop radius={12} />
                <Text className="font-extrabold" style={{ fontSize: 15, color: colors.onPrimary }}>Back</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
