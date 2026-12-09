import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { useFriendsList } from "@app/hooks/useFriends";
import type { Friend } from "@app/lib/api/friends";
import { Ionicon } from "@/components/icons/Icon";
import { Avatar } from "@/components/ui/Avatar";
import PlainHeader from "@/components/ui/PlainHeader";
import Spinner from "@/components/ui/Spinner";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

function FriendRow({ friend, divider, onOpen, onChat }: { friend: Friend; divider: boolean; onOpen: () => void; onChat: () => void }) {
  const name = friend.fullName ?? "Player";
  return (
    <div className={`flex items-center gap-[11px] bg-surface px-3.5 py-[11px] md:rounded-[18px] md:border md:border-border md:px-4 md:py-4 md:shadow-card transition-colors hover:bg-gray-50 ${divider ? "border-t border-border" : ""}`}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-[11px] text-left">
        <Avatar url={friend.avatar} name={name} size={38} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13.5px] font-bold text-ink md:text-[15px]">{name}</span>
          <span className="mt-px block truncate text-[11.5px] text-muted md:text-[12.5px]">{friend.userCode ? `Friend · ID ${friend.userCode}` : "Friend"}</span>
        </span>
      </button>
      <button type="button" onClick={onChat} aria-label={`Message ${name}`} title="Message" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-light transition hover:brightness-95">
        <Ionicon name="chatbox-outline" size={16} color={colors.primaryDark} />
      </button>
    </div>
  );
}

// Port of FriendsListScreen: the signed-in user's friends, each opening the
// player's profile, with a shortcut to the direct chat.
export default function FriendsListPage() {
  const navigate = useAppNavigate();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: friends, isLoading } = useFriendsList(userId);
  const count = friends?.length ?? 0;

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader wide title="Friends" subtitle={`${count} friend${count === 1 ? "" : "s"}`} backFallback={paths.profile} crumbs={[{ label: "Home", to: paths.home }, { label: "Profile", to: paths.profile }]} />
      <div className="px-3.5 pb-16 pt-5 lg:px-0">
        {isLoading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : count === 0 ? (
          <div className="mt-12 flex flex-col items-center gap-3 text-center">
            <Ionicon name="people-outline" size={48} color={colors.border} />
            <p className="text-[19px] font-black text-ink">No friends yet</p>
            <p className="px-8 text-sm text-muted">Send a friend request from a player's profile to get started.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[18px] border border-border md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:rounded-none md:border-0 xl:grid-cols-3">
            {friends!.map((f, i) => (
              <FriendRow
                key={f.friendshipId}
                friend={f}
                divider={i > 0}
                onOpen={() => navigate(paths.player(f.userId))}
                onChat={() => navigate(paths.directChat(f.friendshipId, { userId: f.userId, name: f.fullName }))}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
