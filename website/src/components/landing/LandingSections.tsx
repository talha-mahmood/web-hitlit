import { useRef, useState, type ReactNode } from "react";
import { Ionicon } from "@/components/icons/Icon";
import { colors } from "@app/constants/theme";
import cricketArt from "@/assets/web/sport-outdoor-cricket-lg.webp";
import footballArt from "@/assets/web/sport-football-lg.webp";
import padelArt from "@/assets/web/sport-padel-lg.webp";
import tennisArt from "@/assets/web/sport-tennis-lg.webp";
import badmintonArt from "@/assets/web/sport-badminton-lg.webp";
import pickleballArt from "@/assets/web/sport-pickleball-lg.webp";
import tableTennisArt from "@/assets/web/sport-table-tennis-lg.webp";
import screenHome from "@/assets/web/app/screen-home.webp";
import screenVenues from "@/assets/web/app/screen-venues.webp";
import screenVenue from "@/assets/web/app/screen-venue.webp";
import screenGames from "@/assets/web/app/screen-games.webp";
import screenTeams from "@/assets/web/app/screen-teams.webp";
import screenScorecard from "@/assets/web/app/screen-scorecard.webp";
import screenCommunity from "@/assets/web/app/screen-community.webp";
import { Blaze, Meta, Reveal, ScreenPhone, SectionHeading, StoreButtons } from "./LandingParts";
import { useSectionProgress } from "./useScroll";

// ── Facts strip ──────────────────────────────────────────────────────────
const FACTS: { value: string; label: string }[] = [
  { value: "07", label: "Sports with live scoring" },
  { value: "06", label: "Ways to play" },
  { value: "01", label: "Account for all of it" },
  { value: "Free", label: "To sign up" },
];

export function FactsStrip() {
  return (
    <section aria-label="HitLit in numbers" className="border-y border-border">
      <div className="grid grid-cols-2 lg:grid-cols-4">
        {FACTS.map((f, i) => (
          <Reveal
            key={f.label}
            delay={i * 80}
            className={`border-border px-5 py-8 sm:px-8 lg:py-10 ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} ${i === 2 ? "lg:border-l" : ""}`}
          >
            <p className="font-display text-[56px] font-black italic leading-none text-ink sm:text-[72px]">
              {f.value}
              <span className="text-blaze">.</span>
            </p>
            <Meta className="mt-3">{f.label}</Meta>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ── Sport marquee ────────────────────────────────────────────────────────
const MARQUEE = ["Cricket", "Football", "Padel", "Tennis", "Badminton", "Pickleball", "Table Tennis"];
const MARQUEE_STYLES = [
  "text-ink",
  "text-transparent [-webkit-text-stroke:1.5px_rgb(var(--jz-ink)/0.55)]",
  "bg-brand bg-clip-text pr-[0.08em] text-transparent",
];

export function SportMarquee() {
  const row = (hidden: boolean) => (
    <div aria-hidden={hidden || undefined} className="flex shrink-0 items-center">
      {MARQUEE.map((s, i) => (
        <span key={s} className="flex items-center">
          <span className={`whitespace-nowrap px-8 font-display text-[56px] font-black uppercase italic leading-none sm:px-12 sm:text-[88px] ${MARQUEE_STYLES[i % 3]}`}>{s}</span>
          <span className="h-3 w-3 rotate-45 bg-blaze" />
        </span>
      ))}
    </div>
  );
  return (
    <section aria-label="Sports on HitLit" className="overflow-hidden border-b border-border py-8 sm:py-10">
      <div className="flex w-max animate-marquee motion-reduce:animate-none">
        {row(false)}
        {row(true)}
      </div>
    </section>
  );
}

// ── Sports showcase ──────────────────────────────────────────────────────
const SPORTS: { name: string; art: string; note: string }[] = [
  { name: "Cricket", art: cricketArt, note: "Ball-by-ball, full innings" },
  { name: "Football", art: footballArt, note: "Match clock, extra time, penalties" },
  { name: "Padel", art: padelArt, note: "Points, games and sets" },
  { name: "Tennis", art: tennisArt, note: "Break, set and match point" },
  { name: "Badminton", art: badmintonArt, note: "Rally scoring to 21" },
  { name: "Pickleball", art: pickleballArt, note: "Side-out or rally scoring" },
  { name: "Table Tennis", art: tableTennisArt, note: "11-point games, best of 5 or 7" },
];
// Card colourways cycle: surface, Blaze, Obsidian.
const SPORT_CARD = [
  { card: "border border-border bg-surface", num: "text-muted", title: "text-ink", note: "text-muted", tile: "bg-gradient-to-br from-[#3A1609] to-[#14141F]" },
  { card: "bg-brand", num: "text-obsidian/60", title: "text-obsidian", note: "text-obsidian/70", tile: "bg-obsidian/90" },
  { card: "border border-white/10 bg-obsidian", num: "text-white/50", title: "text-chalk", note: "text-white/60", tile: "bg-gradient-to-br from-[#2A2A3E] to-[#0B0B14]" },
];

export function SportsShowcase() {
  const rail = useRef<HTMLDivElement>(null);
  const scrollBy = (dir: 1 | -1) => {
    const el = rail.current;
    if (!el) return;
    const card = el.querySelector<HTMLElement>("[data-card]");
    el.scrollBy({ left: dir * ((card?.offsetWidth ?? 300) + 20), behavior: "smooth" });
  };
  const arrow = (dir: 1 | -1) => (
    <button
      type="button"
      onClick={() => scrollBy(dir)}
      aria-label={dir === 1 ? "Next sports" : "Previous sports"}
      className="flex h-14 w-14 items-center justify-center rounded-full border border-border text-ink transition hover:border-primary hover:bg-brand hover:text-obsidian"
    >
      <Ionicon name={dir === 1 ? "arrow-forward" : "arrow-back"} size={20} />
    </button>
  );
  return (
    <section id="sports" className="scroll-mt-20 py-20 lg:py-28">
      <div className="site-container">
        <SectionHeading
          index="01"
          label="Sports"
          note="7 sports · one scorecard"
          title={
            <>
              Pick a sport. <Blaze>Keep the score.</Blaze>
            </>
          }
          aside={
            <div className="hidden gap-3 sm:flex">
              {arrow(-1)}
              {arrow(1)}
            </div>
          }
        />
      </div>
      <div className="site-container">
      <div
        ref={rail}
        className="no-scrollbar mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth -mx-4 scroll-px-4 px-4 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 lg:mx-0 lg:scroll-px-0 lg:px-0"
      >
        {SPORTS.map((s, i) => {
          const c = SPORT_CARD[i % 3];
          return (
            <article key={s.name} data-card className={`group flex w-[260px] shrink-0 snap-start flex-col rounded-[28px] p-5 sm:w-[300px] lg:w-[calc((100%-40px)/3)] xl:w-[calc((100%-60px)/4)] 2xl:w-[calc((100%-80px)/5)] ${c.card}`}>
              <div className="flex items-center justify-between">
                <span className={`font-sans-only text-[11px] font-bold uppercase tracking-[0.2em] ${c.num}`}>No. {String(i + 1).padStart(2, "0")}</span>
                {i === 0 && <span className="rounded-full bg-obsidian px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-blaze-hot">Ball-by-ball</span>}
              </div>
              <div className={`mt-4 flex aspect-square items-center justify-center overflow-hidden rounded-[20px] p-8 ${c.tile}`}>
                <img src={s.art} alt="" loading="lazy" className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3" />
              </div>
              <h3 className={`mt-5 font-display text-[34px] font-black uppercase italic leading-none ${c.title}`}>{s.name}</h3>
              <p className={`mt-2 flex items-center justify-between gap-3 text-[13px] ${c.note}`}>
                {s.note}
                <Ionicon name="arrow-forward" size={14} />
              </p>
            </article>
          );
        })}
      </div>
      </div>
    </section>
  );
}

// ── How it works ─────────────────────────────────────────────────────────
const STEPS: { title: string; body: string; tag: string }[] = [
  { title: "Sign in", body: "One tap with Google creates your profile. Add your sports and city so HitLit shows what's near you.", tag: "Profile ready" },
  { title: "Find your game", body: "Pick a venue, join an open game or squad, or challenge a team that plays your sport.", tag: "Game on" },
  { title: "Play it live", body: "Score the match live, share the summary and build your player stats over time.", tag: "Stats saved" },
];

export function StepsSection() {
  const ref = useRef<HTMLElement>(null);
  const progress = useSectionProgress(ref);
  const active = Math.min(STEPS.length - 1, Math.floor(progress * STEPS.length * 1.05));
  return (
    <section id="how-it-works" ref={ref} className="scroll-mt-20 border-t border-border py-20 lg:py-28">
      <div className="site-container">
        <SectionHeading
          index="02"
          label="How it works"
          note={`Step ${String(active + 1).padStart(2, "0")} / 03`}
          title={
            <>
              Three steps. <Blaze>First whistle.</Blaze>
            </>
          }
        />
        <div className="relative mt-14 grid overflow-hidden rounded-[28px] border border-border md:grid-cols-3">
          {/* A Blaze trail that draws itself across the steps as you scroll. */}
          <svg aria-hidden viewBox="0 0 1200 400" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-10 hidden h-full w-full opacity-80 md:block">
            <path
              d="M0 380 C 200 40, 400 40, 600 260 S 1000 420, 1200 60"
              fill="none"
              stroke="url(#landingTrail)"
              strokeWidth="3"
              strokeLinecap="round"
              pathLength={1}
              strokeDasharray="1"
              strokeDashoffset={1 - progress}
              vectorEffect="non-scaling-stroke"
            />
            <defs>
              <linearGradient id="landingTrail" x1="0" x2="1">
                <stop offset="0" stopColor="#FFC049" />
                <stop offset="0.5" stopColor="#FF8A2A" />
                <stop offset="1" stopColor="#D93A16" />
              </linearGradient>
            </defs>
          </svg>
          {STEPS.map((s, i) => {
            const on = i <= active;
            return (
              <div
                key={s.title}
                className={`relative border-border p-7 transition-colors duration-500 sm:p-10 ${i ? "border-t md:border-l md:border-t-0" : ""} ${on ? "bg-surface" : "bg-gray-50/60"}`}
              >
                <p className={`font-display text-[88px] font-black italic leading-none transition-colors duration-500 sm:text-[110px] ${on ? "text-blaze" : "text-muted/30"}`}>0{i + 1}</p>
                <h3 className={`mt-6 font-display text-[34px] font-black uppercase italic leading-none transition-colors duration-500 ${on ? "text-ink" : "text-muted/60"}`}>{s.title}</h3>
                <p className={`mt-3 max-w-xs text-[15px] leading-relaxed transition-colors duration-500 ${on ? "text-ink-secondary" : "text-muted/60"}`}>{s.body}</p>
                <span
                  className={`mt-6 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] transition-colors duration-500 ${
                    on ? "bg-primary-light text-primary-dark" : "bg-gray-100 text-muted/60"
                  }`}
                >
                  <Ionicon name="checkmark-circle" size={13} />
                  {s.tag}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ── The app ──────────────────────────────────────────────────────────────
// Real screenshots of the HitLit iOS app.
const SCREENS: { title: string; body: string; src: string }[] = [
  { title: "Your home", body: "Venues, teams and games near you, on one screen.", src: screenHome },
  { title: "Find a venue", body: "Courts and turfs near you, with photos, sports and prices.", src: screenVenues },
  { title: "Know before you go", body: "Opening hours, amenities, and a call or WhatsApp away.", src: screenVenue },
  { title: "Join tournaments", body: "Dates, venues and spots left for tournaments near you.", src: screenGames },
  { title: "Build your team", body: "Join a team near you or start your own.", src: screenTeams },
  { title: "Score it live", body: "Seven sports, each with its own scoring rules.", src: screenScorecard },
];

export function AppSection() {
  return (
    <section id="the-app" className="scroll-mt-20 border-t border-border py-20 lg:py-28">
      <div className="site-container">
        <SectionHeading
          index="03"
          label="The app"
          note="iOS & Android"
          title={
            <>
              The app, <Blaze>in your pocket.</Blaze>
            </>
          }
          aside={<StoreButtons />}
        />
      </div>
      <div className="no-scrollbar mt-14 flex snap-x snap-mandatory gap-8 overflow-x-auto scroll-px-6 px-6 pb-6 md:mx-auto md:grid md:max-w-5xl md:grid-cols-3 xl:max-w-7xl md:gap-x-10 md:gap-y-16 md:overflow-visible md:px-8">
        {SCREENS.map((s, i) => (
          <Reveal key={s.title} delay={(i % 3) * 120} className="flex shrink-0 snap-center flex-col items-center">
            <ScreenPhone src={s.src} alt={`HitLit app: ${s.title}`} className={i % 3 === 1 ? "md:-translate-y-6" : ""} />
            <Meta className="mt-8 text-primary-dark">No. {String(i + 1).padStart(2, "0")}</Meta>
            <h3 className="mt-2 text-center font-display text-[30px] font-black uppercase italic leading-none text-ink">{s.title}</h3>
            <p className="mt-2 max-w-[260px] text-center text-[15px] leading-relaxed text-muted">{s.body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

// ── Features (dark band) ─────────────────────────────────────────────────
const FEATURES: { icon: string; title: string; body: string }[] = [
  { icon: "location", title: "Courts & turfs near you", body: "Browse venues with photos, sports, prices and opening hours, sorted by distance." },
  { icon: "tennisball", title: "Games & tournaments", body: "Join pickup games, enter tournaments with fixtures and standings, or organise your own." },
  { icon: "people", title: "Squads & teams", body: "Build a squad for your regulars, manage members and keep everyone in the loop." },
  { icon: "flash", title: "Challenge a team", body: "Send match requests to teams near you and turn accepted challenges into fixtures." },
  { icon: "stats-chart", title: "Live scorecards", body: "Seven sports with full match summaries and player stats." },
  { icon: "chatbubbles", title: "Community & events", body: "Find top players, chat with the community, and discover events and training camps." },
];

export function FeaturesSection() {
  return (
    <section id="features" className="relative isolate scroll-mt-20 overflow-hidden bg-obsidian py-20 text-chalk lg:py-28">
      <div aria-hidden className="speed-trails absolute inset-0 -z-10" />
      <div aria-hidden className="absolute -right-40 top-1/3 -z-10 h-[520px] w-[520px] rounded-full bg-blaze/20 blur-[120px]" />
      <div className="site-container">
        <Reveal>
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-white/50 sm:text-xs">
            Section 04 / <span className="text-blaze-hot">Match day</span>
          </p>
          <h2 className="mt-5 max-w-4xl font-display text-[46px] font-black uppercase italic leading-[0.9] sm:text-[68px] lg:text-[88px]">
            Every part of match day. <Blaze>One app.</Blaze>
          </h2>
        </Reveal>
        <div className="mt-14 grid items-start gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-16">
          <Reveal>
          <ol className="divide-y divide-white/10 border-y border-white/10">
            {FEATURES.map((f, i) => (
                <li key={f.title} className="group flex gap-5 py-5">
                  <span className="pt-1 font-mono text-[13px] font-bold text-blaze-hot">{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex-1">
                    <span className="flex items-center gap-2.5 text-[17px] font-bold text-chalk sm:text-lg">
                      <Ionicon name={f.icon} size={18} color={colors.primary} />
                      {f.title}
                    </span>
                    <span className="mt-1.5 block text-[15px] leading-relaxed text-white/60">{f.body}</span>
                  </span>
                </li>
            ))}
          </ol>
          </Reveal>
          <Reveal delay={150} className="lg:sticky lg:top-28">
            <div className="relative mx-auto flex h-[560px] max-w-[520px] justify-center sm:h-[600px]">
              <ScreenPhone src={screenGames} alt="HitLit app: tournaments" className="absolute left-4 top-10 hidden w-[240px] -rotate-6 sm:block" />
              <ScreenPhone src={screenCommunity} alt="HitLit app: community" className="absolute top-0 w-[250px] rotate-3 sm:right-4" />
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

// ── FAQ ──────────────────────────────────────────────────────────────────
export function FaqSection({ items }: { items: { q: string; a: ReactNode }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-20 py-20 lg:py-28">
      <div className="site-container">
        <SectionHeading
          index="05"
          label="FAQ"
          title={
            <>
              Questions, <Blaze>answered.</Blaze>
            </>
          }
        />
        <div className="mt-12 border-t-2 border-ink">
          {items.map((it, i) => {
            const isOpen = open === i;
            return (
              <div key={it.q} className="border-b border-border">
                <h3>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="group flex w-full items-center gap-5 py-6 text-left sm:gap-8 sm:py-7"
                  >
                    <span className="w-6 shrink-0 font-mono text-[13px] font-bold text-muted">{String(i + 1).padStart(2, "0")}</span>
                    <span className="flex-1 text-xl font-bold text-ink transition-colors group-hover:text-primary-dark sm:text-[26px]">{it.q}</span>
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
                        isOpen ? "rotate-45 border-transparent bg-brand text-obsidian" : "border-border text-ink"
                      }`}
                    >
                      <Ionicon name="add" size={20} />
                    </span>
                  </button>
                </h3>
                <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
                  <div className="overflow-hidden">
                    <div className="max-w-3xl pb-7 pl-11 text-[16px] leading-relaxed text-muted sm:pl-14">{it.a}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
