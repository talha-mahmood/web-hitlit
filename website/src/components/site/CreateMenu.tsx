import { useState } from "react";
import { useNavigate } from "react-router";
import { colors } from "@app/constants/theme";
import { getSportImage } from "@app/lib/sportImages";
import { imageUrl } from "@/lib/cn";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import { paths, type MatchSport } from "@/routes/paths";

// Port of the app's CreateMenuSheet ("Create — choose type" in the
// brandbook): a 2-column grid of cards (Sunset icon tile, condensed title,
// one-line description) plus a wide Scorecard card, which opens a second
// step to pick the sport to score. Used in the header's Create dropdown and
// the mobile drawer.

type Icon = { lib: "ion" | "mci"; name: string };

const ITEMS: { key: string; title: string; sub: string; icon: Icon; to: string }[] = [
  { key: "game", title: "Game", sub: "Invite players to your game", icon: { lib: "ion", name: "football" }, to: paths.createGame({ gameType: "REGULAR" }) },
  { key: "tournament", title: "Tournament", sub: "Bring players together and compete", icon: { lib: "ion", name: "trophy" }, to: paths.createGame({ gameType: "TOURNAMENT" }) },
  { key: "event", title: "Event", sub: "Host an event or meetup", icon: { lib: "ion", name: "calendar" }, to: paths.hostEvent },
  { key: "team", title: "Team", sub: "Build your squad", icon: { lib: "ion", name: "people" }, to: paths.createSquadWith({ presetType: "team", lockType: true }) },
  { key: "club", title: "Club", sub: "Start a sports club", icon: { lib: "ion", name: "shield" }, to: paths.createSquadWith({ presetType: "club", lockType: true }) },
  { key: "training_camp", title: "Training Camp", sub: "Coach & train players", icon: { lib: "ion", name: "flame" }, to: paths.createSquadWith({ presetType: "training_camp", lockType: true }) },
];

// Same sports, order and photos as the Scorecard tab's sport list.
const SPORTS: { sport: string; title: string; sub: string; route: MatchSport }[] = [
  { sport: "cricket", title: "Cricket", sub: "Ball-by-ball scoring", route: "cricket" },
  { sport: "padel", title: "Padel", sub: "FIP scoring rules", route: "padel" },
  { sport: "football", title: "Football", sub: "Live match clock", route: "football" },
  { sport: "badminton", title: "Badminton", sub: "Rally scoring to 21", route: "badminton" },
  { sport: "pickleball", title: "Pickleball", sub: "Singles & doubles", route: "pickleball" },
  { sport: "tennis", title: "Tennis", sub: "Games, sets & points", route: "tennis" },
  { sport: "table tennis", title: "Table Tennis", sub: "11-point games", route: "table_tennis" },
];

function TypeCard({ title, sub, photo, icon, wide, onClick }: { title: string; sub: string; photo?: string | null; icon?: Icon; wide?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={title}
      className={`press flex items-center justify-center rounded-2xl border-2 border-transparent bg-surface px-2.5 shadow-card transition hover:border-primary/40 active:border-primary ${
        wide ? "col-span-2 flex-row gap-2.5 py-2.5" : "flex-col py-[11px]"
      }`}
    >
      {photo ? (
        <img src={photo} alt="" className="h-[38px] w-[38px] shrink-0 object-contain" />
      ) : icon ? (
        <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-brand">
          {icon.lib === "ion" ? <Ionicon name={icon.name} size={20} color={colors.onPrimary} /> : <MCIcon name={icon.name} size={21} color={colors.onPrimary} />}
        </span>
      ) : null}
      <span className={`flex min-w-0 shrink flex-col ${wide ? "items-start" : "items-center"}`}>
        <span className={`truncate font-display text-[16px] font-black uppercase leading-[19px] text-ink ${wide ? "" : "mt-1"}`}>{title}</span>
        <span className={`w-full truncate text-[10.5px] leading-[14px] text-muted ${wide ? "text-left" : "text-center"}`}>{sub}</span>
      </span>
    </button>
  );
}

export default function CreateMenu({ onDone }: { onDone?: () => void }) {
  const navigate = useNavigate();
  const [step, setStep] = useState<"menu" | "sport">("menu");
  const go = (to: string) => {
    onDone?.();
    setStep("menu");
    navigate(to);
  };

  return (
    <div>
      <div className="flex items-start gap-2.5 px-1 pb-3 pt-1">
        {step === "sport" && (
          <button type="button" onClick={() => setStep("menu")} aria-label="Back" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-surface-raised hover:brightness-95">
            <Ionicon name="chevron-back" size={18} color={colors.ink} />
          </button>
        )}
        <div className="min-w-0 flex-1">
          <p className="font-display text-[25px] font-black uppercase leading-[27px] text-ink">{step === "sport" ? "Create a Match" : "Create"}</p>
          <p className="mt-0.5 text-[13.5px] text-muted">{step === "sport" ? "Pick the sport to score" : "What do you want to create?"}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {step === "menu" ? (
          <>
            {ITEMS.map((item) => (
              <TypeCard key={item.key} title={item.title} sub={item.sub} icon={item.icon} onClick={() => go(item.to)} />
            ))}
            {/* Scorecard — one card for every sport; the sport is picked next. */}
            <TypeCard wide title="Scorecard" sub="Pick a sport, then score it live" icon={{ lib: "mci", name: "scoreboard-outline" }} onClick={() => setStep("sport")} />
          </>
        ) : (
          SPORTS.map((sp) => (
            <TypeCard key={sp.route} title={sp.title} sub={sp.sub} photo={imageUrl(getSportImage(sp.sport))} onClick={() => go(paths.newMatch(sp.route))} />
          ))
        )}
      </div>
    </div>
  );
}
