import { useEffect, useState, type ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { supabase } from "@app/lib/supabase";
import { signOutGoogle } from "@app/lib/googleAuth";
import { signOutWithPushCleanup } from "@app/lib/pushNotifications";
import { useProfileStore } from "@app/store/profileStore";
import { useAuthStore } from "@app/store/authStore";
import { isValidName, NAME_REQUIREMENT_HINT } from "@app/lib/nameValidation";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Ionicon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";
import Spinner from "@/components/ui/Spinner";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import PlainHeader from "@/components/ui/PlainHeader";
import { BrandButton } from "@/components/ui/Button";
import Switch from "@/components/ui/Switch";

// Brandbook settings card: small caps label (or a red condensed title for
// the danger zone), the control, and the helper line.
function SectionCard({ title, subtitle, danger, children }: { title?: string; subtitle?: string; danger?: boolean; children: ReactNode }) {
  return (
    <section className="mb-3 rounded-[18px] border border-border bg-surface p-3.5 shadow-card">
      {danger ? (
        <>
          <h2 className="font-display text-[19px] font-black uppercase italic text-[#F43F5E]">{title}</h2>
          <p className="mb-3 mt-1 text-xs leading-[17px] text-muted">{subtitle}</p>
        </>
      ) : title ? (
        <h2 className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-muted">{title}</h2>
      ) : null}
      {children}
    </section>
  );
}

function SettingsRow({ icon, label, value, onPress, isLast }: { icon: string; label: string; value?: string; onPress?: () => void; isLast?: boolean }) {
  const border = isLast ? "" : "border-b border-border";
  if (value !== undefined) {
    return (
      <div className={`flex items-center gap-3 px-3.5 py-[11px] ${border}`}>
        <span className="flex-1 text-[12.5px] font-medium text-muted">{label}</span>
        <span className="min-w-0 truncate text-[12.5px] font-bold text-ink">{value}</span>
      </div>
    );
  }
  return (
    <button type="button" onClick={onPress} className={`flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-gray-50 ${border}`}>
      <span className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-primary-light">
        <Ionicon name={icon} size={17} color={colors.primaryDark} />
      </span>
      <span className="flex-1 truncate text-[13.5px] font-semibold text-ink">{label}</span>
      <Ionicon name="chevron-forward" size={15} color={colors.muted} />
    </button>
  );
}

const signOut = () =>
  Alert.alert("Log Out", "Are you sure you want to log out?", [
    { text: "Cancel", style: "cancel" },
    {
      text: "Log Out",
      style: "destructive",
      onPress: async () => {
        await signOutGoogle();
        signOutWithPushCleanup();
      },
    },
  ]);

// Port of AccountSettingsScreen (brandbook): Logout in the banner; the
// Account group (email, Help, Blocked Users); display name, jersey number,
// the visibility switch and the type-DELETE account deletion.
export default function AccountSettingsPage() {
  const navigate = useAppNavigate();
  const profile = useProfileStore((s) => s.profile);
  const updateProfile = useProfileStore((s) => s.updateProfile);
  const userId = useAuthStore((s) => s.session?.user.id);

  const [name, setName] = useState(profile?.full_name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [jerseyNumber, setJerseyNumber] = useState(profile?.jersey_number != null ? String(profile.jersey_number) : "");
  const [savingJersey, setSavingJersey] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const visibility = profile?.visibility ?? "public";

  const nameChanged = name.trim() !== (profile?.full_name ?? "").trim();
  const nameValid = isValidName(name);
  const jerseyChanged = jerseyNumber !== (profile?.jersey_number != null ? String(profile.jersey_number) : "");
  const jerseyValid = jerseyNumber === "" || /^\d{1,3}$/.test(jerseyNumber);

  const save = async (changes: Parameters<typeof updateProfile>[1], setBusy: (b: boolean) => void, done?: string) => {
    if (!userId) return;
    setBusy(true);
    try {
      await updateProfile(userId, changes);
      if (done) Alert.alert("Saved", done);
    } catch (err) {
      Alert.alert("Could not save", getFriendlyErrorMessage(err, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  };

  const closeDelete = () => {
    setDeleteModalOpen(false);
    setDeleteConfirmText("");
  };

  useEffect(() => {
    if (!deleteModalOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !isDeleting && closeDelete();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleteModalOpen, isDeleting]);

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const { error } = await supabase.rpc("delete_own_account");
      if (error) throw error;
      await signOutGoogle();
      await signOutWithPushCleanup();
    } catch (err) {
      Alert.alert("Couldn't delete account", getFriendlyErrorMessage(err, "Something went wrong. Please try again."));
    } finally {
      setIsDeleting(false);
      closeDelete();
    }
  };

  return (
    <div className="mx-auto max-w-7xl pb-10 lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={[{ label: "Home", to: "/" }, { label: "Profile", to: "/profile" }]}
        title="Account Settings"
        subtitle="Manage your account details"
        right={
          <button type="button" onClick={signOut} className="flex h-[34px] items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/10 px-3.5 text-[12.5px] font-bold text-white transition hover:bg-white/15">
            <Ionicon name="power" size={15} color="#FF7A45" />
            Logout
          </button>
        }
      />

      {/* Desktop: two columns — account + privacy on the left, the editable
          profile fields on the right. Phones keep the single column order. */}
      <div className="px-3.5 pt-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:px-0 lg:pt-6">
        <div className="lg:col-start-1">
        <p className="mb-[7px] text-[10.5px] font-bold tracking-[0.12em] text-muted">ACCOUNT</p>
        <div className="mb-3 overflow-hidden rounded-[18px] border border-border bg-surface shadow-card">
          <SettingsRow icon="mail-outline" label="Email" value={profile?.email ?? "—"} />
          <SettingsRow icon="book-outline" label="Help & User Guide" onPress={() => navigate(paths.helpGuide)} />
          <SettingsRow icon="hand-left-outline" label="Blocked Users" onPress={() => navigate(paths.blockedUsers)} isLast />
        </div>
        </div>

        <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <SectionCard title="Display Name">
          <form onSubmit={(e) => e.preventDefault()}>
            <FieldInput value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={60} aria-label="Display name" />
            <p className="mt-2 text-[11.5px] text-muted">This name will be visible to other players.</p>
            {!nameValid && name.length > 0 && <p className="mt-2 text-xs text-red-500">Name must be {NAME_REQUIREMENT_HINT}.</p>}
            <BrandButton
              type="submit"
              small
              label="Save Name"
              kind={nameChanged && nameValid ? "pri" : "mute"}
              disabled={!(nameChanged && nameValid) || savingName}
              loading={savingName}
              onClick={() => nameValid && save({ full_name: name.trim() }, setSavingName, "Your display name has been updated.")}
              className="mt-3"
            />
          </form>
        </SectionCard>

        <SectionCard title="Jersey Number">
          <form onSubmit={(e) => e.preventDefault()}>
            <FieldInput
              value={jerseyNumber}
              onChange={(e) => setJerseyNumber(e.target.value.replace(/[^\d]/g, "").slice(0, 3))}
              placeholder="e.g. 11"
              inputMode="numeric"
              maxLength={3}
              aria-label="Jersey number"
            />
            <p className="mt-2 text-[11.5px] text-muted">Shown on your profile and player card.</p>
            {!jerseyValid && <p className="mt-2 text-xs text-red-500">Jersey number must be up to 3 digits.</p>}
            <BrandButton
              type="submit"
              small
              label="Save Jersey Number"
              kind={jerseyChanged && jerseyValid ? "pri" : "mute"}
              disabled={!(jerseyChanged && jerseyValid) || savingJersey}
              loading={savingJersey}
              onClick={() => jerseyValid && save({ jersey_number: jerseyNumber === "" ? null : Number(jerseyNumber) }, setSavingJersey, "Your jersey number has been updated.")}
              className="mt-3"
            />
          </form>
        </SectionCard>
        </div>

        <div className="lg:col-start-1">
        <SectionCard>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <p className="text-[13.5px] font-bold text-ink">Profile Visibility: {visibility === "public" ? "Public" : "Private"}</p>
              <p className="mt-0.5 text-[11.5px] leading-[15px] text-muted">Public players can be found and invited to teams/clubs. Private players are hidden from Invite Players search.</p>
            </div>
            {savingVisibility ? (
              <Spinner size={18} />
            ) : (
              <Switch label="Public profile" checked={visibility === "public"} onChange={() => userId && save({ visibility: visibility === "public" ? "private" : "public" }, setSavingVisibility)} />
            )}
          </div>
        </SectionCard>

        <SectionCard danger title="Danger Zone" subtitle="Permanently delete your account and everything tied to it. This can't be undone.">
          <BrandButton label="Delete Account" kind="dan" icon="trash-outline" onClick={() => setDeleteModalOpen(true)} />
        </SectionCard>
        </div>
      </div>

      {deleteModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center px-8">
          <div className="absolute inset-0 bg-black/40" onClick={() => !isDeleting && closeDelete()} />
          <div role="alertdialog" aria-modal="true" aria-labelledby="delete-title" className="relative flex w-full max-w-sm animate-pop flex-col items-center rounded-2xl bg-surface p-5">
            <span className="mb-3 flex h-[52px] w-[52px] items-center justify-center rounded-full bg-red-50">
              <Ionicon name="warning-outline" size={26} color={colors.danger} />
            </span>
            <h2 id="delete-title" className="mb-1 text-[21px] font-black text-ink">
              Delete Account
            </h2>
            <p className="mb-4 text-center text-sm text-muted">This permanently deletes your account and everything tied to it — games you've hosted, squads you've created, bookings, and messages. This can't be undone.</p>
            <p className="mb-2 self-start text-sm text-muted">Type DELETE to confirm.</p>
            <input
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              placeholder="DELETE"
              aria-label="Type DELETE to confirm"
              autoFocus
              className="mb-4 w-full rounded-xl border border-border px-4 py-3 text-ink outline-none focus:border-danger"
            />
            <button
              type="button"
              disabled={deleteConfirmText !== "DELETE" || isDeleting}
              onClick={handleDeleteAccount}
              className="flex w-full items-center justify-center rounded-xl bg-danger py-3 font-semibold text-white"
              style={{ opacity: deleteConfirmText === "DELETE" && !isDeleting ? 1 : 0.4 }}
            >
              {isDeleting ? <Spinner size={18} color="white" /> : "Delete My Account"}
            </button>
            <button type="button" disabled={isDeleting} onClick={closeDelete} className="mt-1 w-full py-3 font-medium text-muted hover:text-ink">
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
