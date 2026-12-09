import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { getSportIcon } from "@app/lib/sportIcons";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import { useAppNavigate } from "@/routes/navigation";
import { paths } from "@/routes/paths";

// The search box's sport picker: a styled listbox in place of the native
// <select>, whose option list the browser draws with the dark page colors
// (dark text on a dark list). Same value/onChange as the select it replaces.
function SportPicker({
  sports,
  value,
  onChange,
}: {
  sports: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const options = [{ id: "", name: "All sports" }, ...sports];
  const selectedIndex = Math.max(0, options.findIndex((o) => o.id === value));
  const [hi, setHi] = useState(selectedIndex);
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const selected = options[selectedIndex];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-i="${hi}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, hi]);

  const openList = () => {
    setHi(selectedIndex);
    setOpen(true);
  };
  const pick = (i: number) => {
    onChange(options[i].id);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      if (open) e.preventDefault();
      setOpen(false);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return openList();
      setHi((i) => (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) % options.length);
    } else if (e.key === "Home" && open) {
      e.preventDefault();
      setHi(0);
    } else if (e.key === "End" && open) {
      e.preventDefault();
      setHi(options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) pick(hi);
      else openList();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const selIcon = selected.id ? getSportIcon(selected.name) : null;

  return (
    <div ref={rootRef} className="relative border-t border-[#E6E4DF] pt-2 sm:border-l sm:border-t-0 sm:pt-0" onKeyDown={onKey}>
      <button
        type="button"
        role="combobox"
        aria-label="Sport"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${hi}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        className="group flex h-12 w-full items-center gap-2.5 rounded-xl px-3 text-left outline-none transition-colors hover:bg-[#F4F3F0] focus-visible:ring-2 focus-visible:ring-[#FF5A1F]/40 sm:w-[190px]"
      >
        {selIcon ? (
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: selIcon.bg }}>
            <MCIcon name={selIcon.icon} size={16} color={selIcon.fg} />
          </span>
        ) : (
          <Ionicon name="football-outline" size={18} color="#8A8AA3" />
        )}
        <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-[#0B0B14]">{selected.name}</span>
        <Ionicon name="chevron-down" size={16} color="#5B5B70" className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Sport"
          className="absolute left-0 right-0 top-full z-40 mt-2 max-h-[300px] min-w-[220px] origin-top animate-fadeUp overflow-y-auto rounded-2xl bg-white p-1.5 shadow-[0_24px_60px_rgba(11,11,20,0.35)] ring-1 ring-black/5 sm:left-auto sm:right-0 sm:w-[240px]"
        >
          {options.map((o, i) => {
            const on = i === selectedIndex;
            const ic = o.id ? getSportIcon(o.name) : null;
            return (
              <li
                key={o.id || "all"}
                id={`${listId}-${i}`}
                data-i={i}
                role="option"
                aria-selected={on}
                onMouseEnter={() => setHi(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(i)}
                className={`flex cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 text-[14px] transition-colors ${
                  i === hi ? "bg-[#FFF1EA]" : ""
                } ${on ? "font-semibold text-[#C2370A]" : "font-medium text-[#0B0B14]"}`}
              >
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]"
                  style={{ backgroundColor: ic ? ic.bg : "#0B0B14" }}
                >
                  {ic ? <MCIcon name={ic.icon} size={17} color={ic.fg} /> : <Ionicon name="apps" size={15} color="#FF7A45" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{o.name}</span>
                {on && <Ionicon name="checkmark" size={17} color="#C2370A" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

type Category = "venues" | "games" | "tournaments" | "squads" | "events";

const CATEGORIES: { key: Category; label: string; icon: string; placeholder: string; sport: boolean }[] = [
  { key: "venues", label: "Venues", icon: "location-outline", placeholder: "Search venues or areas…", sport: true },
  { key: "games", label: "Games", icon: "tennisball-outline", placeholder: "Search games…", sport: true },
  { key: "tournaments", label: "Tournaments", icon: "trophy-outline", placeholder: "Search tournaments…", sport: true },
  { key: "squads", label: "Squads", icon: "people-outline", placeholder: "Search squads and teams…", sport: false },
  { key: "events", label: "Events", icon: "calendar-outline", placeholder: "Search events…", sport: false },
];

// Where a search goes: the section's own list page with its existing
// `q` (search text) and `sport` URL filters.
function searchUrl(category: Category, q: string, sportId: string) {
  const params = new URLSearchParams();
  if (category === "tournaments") params.set("type", "TOURNAMENT");
  if (sportId && (category === "venues" || category === "games" || category === "tournaments")) params.set("sport", sportId);
  if (q.trim()) params.set("q", q.trim());
  const base = { venues: "/venues", games: "/games", tournaments: "/games", squads: paths.squads, events: "/events" }[category];
  const s = params.toString();
  return `${base}${s ? `?${s}` : ""}`;
}

export type HeroStat = { label: string; value: number; loading: boolean; icon: string; to: string };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export type HeroSlide = { key: string; title: string; image: string };

const SLIDE_MS = 6000;

// The signed-in home's hero. The app's promo slides crossfade behind it as
// full-bleed artwork: an Obsidian fade covers each slide's own text on the
// left (where the headline and search sit) and lets the photo show on the
// right, with the slide's title and dots in the corner. In front: a personal
// headline, a search box that sends you to the right list page (venues,
// games, tournaments, squads, events) with the search text and sport
// applied, popular sports, and live "near you" counts.
export default function HomeHero({
  firstName,
  sports,
  stats,
  slides,
}: {
  firstName?: string;
  sports: { id: string; name: string }[];
  stats: HeroStat[];
  slides: HeroSlide[];
}) {
  const navigate = useAppNavigate();
  const [category, setCategory] = useState<Category>("venues");
  const [query, setQuery] = useState("");
  const [sportId, setSportId] = useState("");
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const current = CATEGORIES.find((c) => c.key === category)!;

  useEffect(() => {
    if (slides.length < 2 || paused) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % slides.length), SLIDE_MS);
    return () => clearTimeout(t);
  }, [active, paused, slides.length]);

  const go = (url: string) => navigate(url, category === "venues" ? { state: { tab: "venues" } } : undefined);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    go(searchUrl(category, query, sportId));
  };

  return (
    <section className="relative isolate z-10 bg-[#0B0B14]" aria-label="Welcome">
      {/* Background: the highlight slides, crossfading. */}
      <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
        {slides.map((s, i) => (
          <img
            key={s.key}
            src={s.image}
            alt=""
            loading={i === 0 ? "eager" : "lazy"}
            className={`absolute inset-0 h-full w-full object-cover object-[72%_center] transition-[opacity,transform] duration-[1200ms] ease-out ${
              i === active ? "scale-100 opacity-100" : "scale-[1.04] opacity-0"
            }`}
          />
        ))}
        {/* Phones/tablets: text spans the width, so the whole image is dimmed. */}
        <div className="absolute inset-0 bg-[#0B0B14]/90 lg:hidden" />
        {/* Desktop: solid behind the content column (covers the slide's own
            text), fading to the photo on the right. Stops follow the centred
            content column on wide screens. */}
        <div
          className="absolute inset-0 hidden lg:block"
          style={{
            backgroundImage:
              "linear-gradient(90deg, #0B0B14 0%, #0B0B14 max(38%, calc(50% - 38rem + 480px)), rgba(11,11,20,0.9) max(50%, calc(50% - 38rem + 660px)), rgba(11,11,20,0.45) max(66%, calc(50% - 38rem + 920px)), rgba(11,11,20,0.12) max(84%, calc(50% - 38rem + 1180px)), rgba(11,11,20,0.05) 100%)",
          }}
        />
        <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#0B0B14]/80 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#0B0B14]/50 to-transparent" />
        {/* Brand devices: speed trails over the dark side and a Blaze
            floodlight glow behind the headline. */}
        <div className="speed-trails absolute inset-0" />
        <div className="absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(255,90,31,0.22),rgba(255,90,31,0)_65%)]" />
      </div>

      <div className="site-container relative flex min-h-[520px] flex-col justify-center pb-20 pt-10 sm:py-14 lg:min-h-[600px] lg:py-16">
        <div className="min-w-0 max-w-[640px] animate-fadeUp">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-[#F4F3F0] ring-1 ring-white/15 backdrop-blur-sm">
            <span aria-hidden>👋</span>
            {greeting()}
            {firstName ? `, ${firstName}` : ""}
          </p>
          <h1 className="mt-4 text-[34px] font-black leading-[1.02] text-[#F4F3F0] sm:text-[48px] lg:text-[58px]">
            What do you want to <span className="text-blaze">play</span> today?
          </h1>
          <p className="mt-3 max-w-xl text-base text-white/85 sm:text-lg">Search venues, games, squads and events near you.</p>

          <form onSubmit={submit} role="search" aria-label="Search HitLit" className="relative z-20 mt-7">
            <div role="tablist" aria-label="Search in" className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1 pb-3">
              {CATEGORIES.map((c) => {
                const on = c.key === category;
                return (
                  <button
                    key={c.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setCategory(c.key)}
                    className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${
                      on ? "bg-white text-[#0B0B14]" : "text-white/85 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Ionicon name={c.icon} size={16} color={on ? "#C2370A" : "rgba(255,255,255,0.85)"} />
                    {c.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 rounded-card bg-white p-2 shadow-[0_20px_50px_rgba(0,0,0,0.35)] sm:flex-row sm:items-center">
              <label className="flex min-w-0 flex-1 items-center gap-2.5 px-3">
                <Ionicon name="search-outline" size={20} color="#8A8AA3" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={current.placeholder}
                  aria-label={current.placeholder.replace("…", "")}
                  className="h-12 w-full min-w-0 bg-transparent text-[15px] text-[#0B0B14] outline-none placeholder:text-[#8A8AA3]"
                />
              </label>
              {current.sport && <SportPicker sports={sports} value={sportId} onChange={setSportId} />}
              <button type="submit" className="press flex h-12 items-center justify-center gap-2 rounded-btn bg-brand px-6 text-[17px] font-extrabold text-obsidian shadow-cta transition hover:brightness-105">
                <Ionicon name="search" size={17} color="#0B0B14" />
                Search
              </button>
            </div>
          </form>

          {current.sport && sports.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium text-white/80">Popular:</span>
              {sports.slice(0, 5).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => go(searchUrl(category, "", s.id))}
                  className="rounded-full border border-white/25 bg-[#0B0B14]/40 px-3 py-1 text-[13px] font-medium text-white/90 backdrop-blur-sm transition-colors hover:border-white/50 hover:bg-white/10 hover:text-white"
                >
                  {s.name}
                </button>
              ))}
            </div>
          )}

          <div className="mt-8 border-t border-white/15 pt-6">
            <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-white/80">
              <span className="h-2 w-2 animate-skeleton rounded-full bg-blaze" />
              Near you right now
            </p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {stats.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => navigate(s.to)}
                  className="group flex items-center gap-3 rounded-card bg-white/[0.07] px-3 py-2.5 text-left ring-1 ring-white/10 backdrop-blur-sm transition hover:bg-white/[0.12] hover:ring-blaze/50"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blaze/15">
                    <Ionicon name={s.icon} size={17} color="#FF7A45" />
                  </span>
                  <span className="min-w-0">
                    <span className="block font-display text-[26px] font-black leading-none text-[#F4F3F0]">{s.loading ? "–" : s.value}</span>
                    <span className="block truncate text-xs text-white/80">{s.label}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Current highlight: title + dots (pauses while hovered). */}
      {slides.length > 0 && (
        <div
          className="absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full sm:left-auto sm:translate-x-0 bg-[#0B0B14]/70 py-2 pl-3.5 pr-3 ring-1 ring-white/15 backdrop-blur-md sm:right-6 lg:bottom-8 lg:right-[max(2rem,calc((100vw-80rem)/2+2rem))]"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <Ionicon name="sparkles" size={14} color="#FF7A45" />
          <span className="hidden max-w-[220px] truncate text-[13px] font-semibold text-white sm:block" aria-live="polite">
            {slides[active]?.title}
          </span>
          <span className="flex items-center gap-1.5">
            {slides.map((s, i) => (
              <button
                key={s.key}
                type="button"
                aria-label={`Show highlight ${i + 1}: ${s.title}`}
                aria-current={i === active ? "true" : undefined}
                onClick={() => setActive(i)}
                className={`h-1.5 rounded-full transition-all ${i === active ? "w-5 bg-blaze" : "w-1.5 bg-white/45 hover:bg-white/70"}`}
              />
            ))}
          </span>
        </div>
      )}
    </section>
  );
}
