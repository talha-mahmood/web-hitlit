import { Ionicon } from "../icons/Icon";
import { BrandGameTile } from "../home/BrandVisuals";

export type NewMatchSport = "padel" | "tennis" | "badminton" | "pickleball" | "tableTennis" | "football" | "cricket";

// Cricket's own New Match drawing: three stumps with bails and a ball.
function CricketArt() {
  return (
    <>
      <rect x={17} y={-1} width={15} height={4} rx={2} fill="#C9A46B" />
      <rect x={31} y={-1} width={15} height={4} rx={2} fill="#C9A46B" />
      {[0, 1, 2].map((i) => (
        <rect key={i} x={16 + i * 14} y={4} width={7} height={62} rx={3} fill="#C9A46B" />
      ))}
      <circle cx={61} cy={39} r={17} fill="#DC2626" stroke="#991B1B" />
      <line x1={44} y1={44} x2={78} y2={33} stroke="rgba(255,255,255,0.75)" strokeWidth={1.5} />
    </>
  );
}

const SPORT_INFO: Record<Exclude<NewMatchSport, "cricket">, { name: string; rules: string }> = {
  padel: { name: "Padel", rules: "Points, games & sets — FIP rules" },
  tennis: { name: "Tennis", rules: "Points, games & sets" },
  badminton: { name: "Badminton", rules: "Rally scoring to 21, with the 29-29 golden point rule" },
  pickleball: { name: "Pickleball", rules: "Side-out or rally scoring, singles & doubles" },
  tableTennis: { name: "Table Tennis", rules: "11-point games, best of 5 or 7" },
  football: { name: "Football", rules: "Live match clock, halves, extra time & penalties" },
};

// Brandbook New Match header: back + title in the dark band, then the sport
// tile with its name and a one-line rules summary. Cricket keeps its stumps
// and ball drawing over a deep Blaze mound, as in the app.
export default function SportNewMatchHeader({ sport, title, subtitle, onBack }: { sport: NewMatchSport; title: string; subtitle: string; onBack: () => void }) {
  const titleRow = (
    <div className="relative flex min-h-10 items-center gap-2.5">
      <button type="button" onClick={onBack} aria-label="Back" className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/10 transition hover:bg-white/15 active:scale-90">
        <Ionicon name="chevron-back" size={20} color="#FFFFFF" />
      </button>
      <div className={`min-w-0 flex-1 ${sport === "cricket" ? "pr-32" : ""}`}>
        <h1 className="truncate font-display text-[23px] font-black uppercase italic leading-tight text-white sm:text-[27px]">{title}</h1>
        <p className="mt-0.5 truncate text-xs text-white/65 sm:text-sm">{subtitle}</p>
      </div>
    </div>
  );
  if (sport === "cricket") {
    return (
      <header className="brand-banner relative overflow-hidden rounded-b-[26px] px-4 pb-4 pt-[calc(env(safe-area-inset-top)+16px)] sm:px-6 lg:rounded-hero lg:px-8 lg:pt-5">
        <span className="pointer-events-none absolute -right-[60px] -top-[110px] h-[220px] w-[220px] rounded-full bg-[rgba(255,90,31,0.35)] opacity-50" />
        <span className="pointer-events-none absolute -bottom-[230px] -right-[70px] h-[280px] w-[280px] rounded-full bg-[#C2370A]" />
        <svg className="pointer-events-none absolute bottom-1.5 right-7" width={112} height={70} viewBox="0 0 112 70" aria-hidden>
          <CricketArt />
        </svg>
        {titleRow}
      </header>
    );
  }
  const info = SPORT_INFO[sport];
  return (
    <header className="brand-banner rounded-b-[26px] px-4 pb-[18px] pt-[calc(env(safe-area-inset-top)+10px)] sm:px-6 lg:rounded-hero lg:px-8 lg:pt-5">
      {titleRow}
      <div className="mt-4 flex items-center gap-3">
        <BrandGameTile id={`new-${sport}`} sport={info.name} size={54} />
        <div className="min-w-0 flex-1">
          <p className="pt-0.5 font-display text-[26px] font-black uppercase italic leading-tight text-white">{info.name}</p>
          <p className="mt-px line-clamp-2 text-[11.5px] text-white/70">{info.rules}</p>
        </div>
      </div>
    </header>
  );
}
