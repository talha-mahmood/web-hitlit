import { colors } from "@app/constants/theme";
import { useSports } from "@app/hooks/useSports";
import { classifySportKind } from "@app/lib/genericSportStats";
import { useSportFilterStore } from "@app/store/sportFilterStore";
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
function SportCard({ sportName, title, subtitle, picked, onPress }: { picked: boolean; sportName: string; title: string; subtitle: string; onPress: () => void }) {
  const photo = imageUrl(getSportImage(sportName));
  const { icon, fg } = getSportIcon(sportName);
  // Phones: the app's sport row. Tablets and up: a tile with the sport
  // photo on top, the title and description, and a "Start scoring" footer.
  return (
    <button
      type="button"
      onClick={onPress}
      className={`group flex w-full items-center gap-2.5 rounded-3xl border-[1.5px] ${picked ? "border-primary" : "border-border"} bg-surface p-[9px] text-left shadow-card transition hover:border-primary hover:bg-gradient-to-br hover:from-[#FFE8DE] hover:to-primary-light active:scale-[0.97] md:h-full md:flex-col md:items-stretch md:gap-0 md:p-0 md:hover:-translate-y-0.5 md:hover:bg-none md:hover:shadow-[0_18px_40px_rgba(0,0,0,0.22)] md:active:scale-100`}
    >
      <span className="flex h-[60px] w-[60px] shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#3A1609] to-[#14141F] p-[7px] md:h-[128px] md:w-full md:rounded-b-none md:rounded-t-[22px] md:p-5">
        {photo ? <img src={photo} alt="" className="h-full w-full object-contain transition-transform duration-300 md:group-hover:scale-105" /> : <MCIcon name={icon} size={28} color={fg} />}
      </span>
      <span className="min-w-0 flex-1 md:flex md:flex-col md:px-4 md:pb-4 md:pt-3">
        <span className="block font-display text-[18px] font-black uppercase italic leading-tight text-ink group-hover:text-[#0B0B14] md:text-[20px] md:group-hover:text-ink">{title}</span>
        <span className="mt-0.5 block text-[11.5px] leading-[15px] text-muted group-hover:text-[#5E5E73] md:mt-1 md:text-[12.5px] md:leading-[18px] md:group-hover:text-muted">{subtitle}</span>
        <span className="mt-auto hidden pt-3 md:block">
          <span className="flex items-center justify-between border-t border-border pt-3">
            <span className="text-[13px] font-bold text-primary-dark">Start scoring</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary-light transition group-hover:bg-brand group-hover:shadow-cta">
              <Ionicon name="arrow-forward" size={15} color={colors.primaryDark} className="group-hover:hidden" />
              <Ionicon name="arrow-forward" size={15} color="#0B0B14" className="hidden group-hover:block" />
            </span>
          </span>
        </span>
      </span>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-primary-light transition group-hover:bg-brand group-hover:shadow-cta md:hidden">
        <Ionicon name="chevron-forward" size={15} color={colors.primaryDark} className="group-hover:hidden" />
        <Ionicon name="chevron-forward" size={15} color="#0B0B14" className="hidden group-hover:block" />
      </span>
    </button>
  );
}

// Port of ScorecardHomeScreen: the seven scorecard sports.
export default function ScorecardHomePage() {
  const navigate = useAppNavigate();
  // The site-wide sport pick is outlined and listed first.
  const sportId = useSportFilterStore((s) => s.sportId);
  const { data: allSports } = useSports();
  const pickedName = allSports?.find((s) => s.id === sportId)?.name;
  const kind = classifySportKind(pickedName);
  const picked = pickedName ? SPORTS.find((s) => s.sportName === pickedName.trim().toLowerCase() || s.sportName === kind)?.sportName : undefined;
  const ordered = [...SPORTS].sort((a, b) => Number(b.sportName === picked) - Number(a.sportName === picked));
  return (
    <div className="mx-auto max-w-7xl lg:px-8 lg:pt-6">
      <PlainHeader
        wide
        crumbs={[{ label: "Home", to: "/" }]}
        title="Scorecard"
        subtitle="Live score your game"
      />

      <div className="grid gap-[15px] px-4 pb-10 pt-3.5 sm:px-6 md:grid-cols-3 md:gap-4 lg:grid-cols-4 lg:px-0 lg:pt-6 xl:grid-cols-5">
        {ordered.map((s) => (
          <SportCard key={s.slug} sportName={s.sportName} title={s.title} subtitle={s.subtitle} picked={s.sportName === picked} onPress={() => navigate(`${paths.scorecard}/${s.slug}`)} />
        ))}
      </div>
    </div>
  );
}
