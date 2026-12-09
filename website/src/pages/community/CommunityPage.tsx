import PlainHeader from "@/components/ui/PlainHeader";
import type { ReactNode } from "react";
import { Ionicon } from "@/components/icons/Icon";
import { ChatIllustration, CrowdIllustration, EventsIllustration, FindPlayersIllustration, WhistleIllustration } from "@/components/community/CommunityIcons";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";
import PlayersDashboardContent from "../players/PlayersDashboardContent";
import CommunityChatContent from "./CommunityChatContent";

type Segment = "community" | "players" | "chat";

// Brandbook community card: a coloured picture panel (icon chip + tilted
// drawn illustration) over a caption with the condensed title. Both halves
// are the same height, and every card is the same size.
function BrandCommunityCard({ title, description, icon, art, background, dark, onPress }: { title: string; description: string; icon: string; art: (size: number) => ReactNode; background: string; dark?: boolean; onPress: () => void }) {
  const [first, ...rest] = title.split(" ");
  return (
    <button type="button" onClick={onPress} className="press lift group flex w-full flex-col overflow-hidden rounded-[18px] border border-border bg-surface text-left shadow-card">
      <span className="relative flex h-[116px] items-center justify-center overflow-hidden sm:h-[150px] lg:h-[180px]" style={{ background }}>
        {dark && <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(225deg, rgba(255,90,31,0.6) 0%, rgba(255,90,31,0) 70%)" }} />}
        <span className="relative -rotate-[8deg] transition-transform duration-300 group-hover:scale-105" style={{ filter: "drop-shadow(0 8px 7px rgba(0,0,0,0.28))" }}>
          <span className="sm:hidden">{art(70)}</span>
          <span className="hidden sm:block lg:hidden">{art(90)}</span>
          <span className="hidden lg:block">{art(112)}</span>
        </span>
        <span className="absolute left-2.5 top-2.5 flex h-[34px] w-[34px] items-center justify-center rounded-[11px] bg-[rgba(11,11,20,0.5)]">
          <Ionicon name={icon} size={18} color="#FFFFFF" />
        </span>
      </span>
      <span className="flex h-[116px] flex-col justify-center px-3 sm:h-[110px] lg:h-[132px] lg:px-5">
        <span className="block pt-0.5 font-display text-[21px] font-black uppercase leading-[21px] text-ink lg:text-[26px] lg:leading-[26px]">
          {first}
          <br />
          {rest.join(" ")}
        </span>
        <span className="mt-[5px] line-clamp-2 block text-[11.5px] leading-[15.5px] text-muted lg:mt-2 lg:text-[14px] lg:leading-5">{description}</span>
      </span>
    </button>
  );
}

// Port of CommunityScreen. The app swaps three segments in place under one
// header; here each is its own URL (/community, /community/players,
// /community/chat) so back/forward and shared links behave as expected.
// The header's back arrow returns from a segment to the cards first.
export default function CommunityPage({ segment }: { segment: Segment }) {
  const navigate = useAppNavigate();
  const title = segment === "players" ? "Top Players" : segment === "chat" ? "Community Chat" : "Community";

  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={segment === "community" ? [{ label: "Home", to: paths.home }] : [{ label: "Home", to: paths.home }, { label: "Community", to: paths.community }]}
        title={title}
        subtitle={segment === "players" ? "Discover the top players and people near you" : segment === "chat" ? "Talk sport with the whole community" : undefined}
      />

      {segment === "community" && (
        <div className="px-4 pb-8 pt-3 sm:px-6 lg:px-0">
          {/* Brandbook banner: Obsidian with a Blaze glow, faint stripes,
              the crowd illustration and "Play together, stay active". */}
          <div className="relative flex h-32 flex-col justify-end overflow-hidden rounded-[20px] bg-obsidian p-4 sm:h-40 sm:p-6">
            <span aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(240deg, rgba(255,90,31,0.7) 0%, rgba(255,90,31,0.18) 40%, rgba(255,90,31,0) 75%)" }} />
            <span aria-hidden className="absolute inset-0" style={{ background: "repeating-linear-gradient(108deg, rgba(255,255,255,0.04) 0 2px, transparent 2px 32px)" }} />
            <span className="pointer-events-none absolute right-3 top-2.5 sm:right-8 sm:top-6" style={{ filter: "drop-shadow(0 12px 10px rgba(0,0,0,0.5))" }}>
              <CrowdIllustration width={76} height={60} />
            </span>
            <p className="relative pt-1 font-display text-[31px] font-black uppercase leading-[28px] text-white sm:text-[40px] sm:leading-[36px]">
              Play Together,
              <br />
              <span className="text-blaze">Stay Active</span>
            </p>
            <p className="relative mt-1.5 text-[11.5px] text-white/70">HitLit Community</p>
          </div>
          <div className="mt-[18px] grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
            <BrandCommunityCard
              title="Community Chat"
              description="Chat with the community"
              icon="chatbox-outline"
              art={(sz) => <ChatIllustration size={sz} c="#0B0B14" k="#FF8A2A" />}
              background="linear-gradient(135deg, #FFC049 0%, #FF8A2A 42%, #F2541D 78%, #D93A16 100%)"
              onPress={() => navigate(paths.communityChat)}
            />
            <BrandCommunityCard
              title="Find Players"
              description="Discover players near you"
              icon="people"
              art={(sz) => <FindPlayersIllustration size={sz} c="#FFFFFF" k="#2F5BFF" />}
              background="linear-gradient(135deg, #2F5BFF, #1A35A8)"
              onPress={() => navigate(paths.communityPlayers)}
            />
            <BrandCommunityCard
              title="Explore Events"
              description="Discover upcoming events"
              icon="calendar-outline"
              art={(sz) => <EventsIllustration size={sz} c="#0B0B14" k="#FFC21A" />}
              background="linear-gradient(135deg, #FFC21A, #F29A00)"
              onPress={() => navigate(paths.events())}
            />
            <BrandCommunityCard
              title="Explore Training Camps"
              description="Find training camps near you"
              icon="trophy-outline"
              art={(sz) => <WhistleIllustration size={sz} c="#FF8A2A" k="#14141F" />}
              background="#14141F"
              dark
              onPress={() => navigate(paths.trainingCamps)}
            />
          </div>
        </div>
      )}

      {segment === "players" && (
        <div className="mt-3 lg:mt-6">
          <PlayersDashboardContent onPressPlayer={(userId, sport) => navigate(paths.player(userId, sport))} />
        </div>
      )}

      {segment === "chat" && (
        <div className="mt-3 lg:mt-6">
          <CommunityChatContent onReply={(rootId) => navigate(paths.commentThread(rootId))} onOpenProfile={(userId) => navigate(paths.player(userId))} />
        </div>
      )}
    </div>
  );
}
