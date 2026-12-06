import { colors } from "@app/constants/theme";
import { getSportImage } from "@app/lib/sportImages";
import { getSportIcon } from "@app/lib/sportIcons";
import { imageUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import { useAppNavigate } from "@/routes/navigation";
import { paths, type MatchSport } from "@/routes/paths";
import PlainHeader from "@/components/ui/PlainHeader";

const SPORTS: { sportName: string; slug: MatchSport; title: string; subtitle: string }[] = [
  { sportName: "cricket", slug: "cricket", title: "Cricket", subtitle: "Ball-by-ball scoring with full innings & wickets" },
  { sportName: "padel", slug: "padel", title: "Padel", subtitle: "Points, games & sets — FIP scoring rules" },
  { sportName: "football", slug: "football", title: "Football", subtitle: "Live match clock, halves, extra time & penalties" },
  { sportName: "badminton", slug: "badminton", title: "Badminton", subtitle: "Rally scoring to 21, with the 29-29 golden point rule" },
  { sportName: "pickleball", slug: "pickleball", title: "Pickleball", subtitle: "Side-out or rally scoring, singles & doubles" },
  { sportName: "tennis", slug: "tennis", title: "Tennis", subtitle: "Points, games & sets with game/break/set/match point" },
  { sportName: "table tennis", slug: "table_tennis", title: "Table Tennis", subtitle: "11-point games, best of 5 or 7" },
];

// Brandbook 061 sport row: the sport photo on a dark Blaze-tinted tile,
// condensed title, one-line description and a chevron chip that fills
// with the sunset on hover / press.
function SportCard({ sportName, title, subtitle, onPress }: { sportName: string; title: string; subtitle: string; onPress: () => void }) {
  const photo = imageUrl(getSportImage(sportName));
  const { icon, fg } = getSportIcon(sportName);
  return (
    <button
      type="button"
      onClick={onPress}
      className="group flex w-full items-center gap-2.5 rounded-3xl border-[1.5px] border-border bg-surface p-[9px] text-left shadow-card transition hover:border-primary hover:bg-gradient-to-br hover:from-[#FFE8DE] hover:to-primary-light active:scale-[0.97]"
    >
      <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#3A1609] to-[#14141F] p-[7px]">
        {photo ? <img src={photo} alt="" className="h-full w-full object-contain" /> : <MCIcon name={icon} size={28} color={fg} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-[18px] font-black uppercase italic leading-tight text-ink group-hover:text-[#0B0B14]">{title}</span>
        <span className="mt-0.5 block text-[11.5px] leading-[15px] text-muted group-hover:text-[#5E5E73]">{subtitle}</span>
      </span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-light transition group-hover:bg-brand group-hover:shadow-cta">
        <Ionicon name="chevron-forward" size={15} color={colors.primaryDark} className="group-hover:hidden" />
        <Ionicon name="chevron-forward" size={15} color="#0B0B14" className="hidden group-hover:block" />
      </span>
    </button>
  );
}

// Port of ScorecardHomeScreen: the seven scorecard sports.
export default function ScorecardHomePage() {
  const navigate = useAppNavigate();
  return (
    <div className="mx-auto max-w-5xl lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={[{ label: "Home", to: "/" }]}
        title="Scorecard"
        subtitle="Live score your game"
      />

      <div className="grid gap-[15px] px-4 pb-6 pt-3.5 md:grid-cols-2 lg:px-0 lg:pt-4 xl:grid-cols-3">
        {SPORTS.map((s) => (
          <SportCard key={s.slug} sportName={s.sportName} title={s.title} subtitle={s.subtitle} onPress={() => navigate(`${paths.scorecard}/${s.slug}`)} />
        ))}
      </div>
    </div>
  );
}
