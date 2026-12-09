import { useBlockedUsers, useUnblockUser } from "@app/hooks/useModeration";
import { useAuthStore } from "@app/store/authStore";
import type { BlockedUser } from "@app/lib/api/moderation";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Avatar } from "@/components/ui/Avatar";
import Spinner from "@/components/ui/Spinner";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import PlainHeader from "@/components/ui/PlainHeader";
import { BrandPill } from "@/components/home/BrandVisuals";

// Port of BlockedUsersScreen: everyone you've blocked, tap the avatar for
// their profile, Unblock (with confirmation).
export default function BlockedUsersPage() {
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: blocked, isLoading } = useBlockedUsers(userId);
  const unblockUser = useUnblockUser(userId);

  const handleUnblock = (user: BlockedUser) =>
    Alert.alert(`Unblock ${user.profiles?.full_name ?? "this user"}?`, "You'll see their messages again in chat.", [
      { text: "Cancel", style: "cancel" },
      { text: "Unblock", onPress: () => unblockUser.mutate(user.blocked_id, { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not unblock user.")) }) },
    ]);

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader wide crumbs={[{ label: "Home", to: "/" }, { label: "Profile", to: "/profile" }, { label: "Account Settings", to: "/profile/settings" }]} title="Blocked Users" subtitle="People you have blocked can't message or invite you" />

      {isLoading ? (
        <div className="flex justify-center py-20">
          <Spinner />
        </div>
      ) : (blocked ?? []).length === 0 ? (
        <p className="px-6 py-20 text-center text-sm text-muted">You haven't blocked anyone.</p>
      ) : (
        <ul className="mx-3.5 mt-5 overflow-hidden rounded-[18px] border border-border md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:rounded-none md:border-0 xl:grid-cols-3 lg:mx-0">
          {(blocked ?? []).map((item, i) => {
            const name = item.profiles?.full_name ?? "Player";
            return (
              <li key={item.blocked_id} className={`flex items-center gap-[11px] bg-surface px-3.5 py-[11px] md:rounded-[18px] md:border md:border-border md:px-4 md:py-4 md:shadow-card ${i > 0 ? "border-t border-border" : ""}`}>
                <button type="button" onClick={() => navigate(paths.player(item.blocked_id))} aria-label={`View ${name}'s profile`}>
                  <Avatar url={item.profiles?.avatar} name={name} size={38} />
                </button>
                <span className="flex-1 truncate text-[13.5px] font-bold text-ink md:text-[15px]">{name}</span>
                <button type="button" onClick={() => handleUnblock(item)} className="transition hover:brightness-95">
                  <BrandPill label="Unblock" kind="soft" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
