import { useMemo, useState } from "react";
import { colors } from "@app/constants/theme";
import { USER_GUIDE, type GuideChapter } from "@app/content/userGuide";
import { Ionicon } from "@/components/icons/Icon";
import PlainHeader, { BannerSearch } from "@/components/ui/PlainHeader";

// A chapter survives a search if its title/intro or any section matches.
function searchableChapter(chapter: GuideChapter, query: string): GuideChapter | null {
  if (!query) return chapter;
  const q = query.trim().toLocaleLowerCase();
  const chapterMatches = `${chapter.title} ${chapter.intro}`.toLocaleLowerCase().includes(q);
  const sections = chapterMatches
    ? chapter.sections
    : chapter.sections.filter((s) => `${s.title} ${s.body} ${(s.steps ?? []).join(" ")} ${s.tip ?? ""}`.toLocaleLowerCase().includes(q));
  return sections.length ? { ...chapter, sections } : null;
}

// Port of HelpGuideScreen: the offline user guide (same chapters as the
// app), searchable, with a chapter strip that jumps to and opens a chapter.
export default function HelpGuidePage() {
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(USER_GUIDE[0]?.id ?? null);
  const chapters = useMemo(() => USER_GUIDE.map((c) => searchableChapter(c, query)).filter((c): c is GuideChapter => c !== null), [query]);
  const searching = query.trim().length > 0;

  const openChapter = (chapter: GuideChapter) => {
    setExpandedId(chapter.id);
    requestAnimationFrame(() => document.getElementById(`guide-${chapter.id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-10 lg:px-8 lg:pt-6">
      <PlainHeader
        flush
        crumbs={[{ label: "Home", to: "/" }, { label: "Profile", to: "/profile" }, { label: "Account Settings", to: "/profile/settings" }]}
        title="Help & User Guide"
        subtitle="Learn your way around HitLit"
      >
        <BannerSearch value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search the guide..." aria-label="Search the user guide" />
      </PlainHeader>

      <section className="relative mb-3 mt-5 overflow-hidden rounded-[18px] border border-border bg-surface p-3.5 shadow-card">
        <span aria-hidden className="pointer-events-none absolute inset-0 bg-[linear-gradient(225deg,rgba(255,90,31,0.28),rgba(255,90,31,0)_55%)]" />
        <h2 className="relative pt-0.5 font-display text-2xl font-black uppercase italic text-ink">Your HitLit playbook</h2>
        <p className="relative mt-0.5 text-[11.5px] text-muted">A practical guide to finding games, organizing teams, following scores, booking venues, and using your account.</p>
      </section>

      {/* Desktop: documentation layout — a sticky chapter index on the left,
          the chapters on the right. Phones keep the chip strip above. */}
      <div className={searching ? "" : "lg:grid lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start lg:gap-8"}>
      {!searching && (
        <div className="mb-5 lg:sticky lg:top-[calc(var(--header-h)+16px)] lg:mb-0 lg:rounded-[18px] lg:border lg:border-border lg:bg-surface lg:p-4 lg:shadow-card">
          <p className="mb-2 text-[10.5px] font-bold tracking-[0.12em] text-muted lg:mb-3">BROWSE CHAPTERS</p>
          <div className="no-scrollbar flex gap-2 overflow-x-auto py-0.5 sm:flex-wrap lg:flex-col lg:flex-nowrap lg:gap-1">
            {USER_GUIDE.map((c, i) => (
              <button key={c.id} type="button" onClick={() => openChapter(c)} aria-label={`Open chapter ${i + 1}: ${c.title}`} className={`font-sans-only flex h-[34px] shrink-0 items-center rounded-full px-3.5 text-[12.5px] font-bold transition lg:h-auto lg:gap-2.5 lg:rounded-xl lg:border-0 lg:px-3 lg:py-2.5 lg:text-left lg:text-[13.5px] ${expandedId === c.id ? "bg-brand text-obsidian" : "border border-border bg-surface text-ink-secondary hover:border-primary/40 lg:hover:bg-surface-raised"}`}>
                <span className="hidden w-6 shrink-0 text-[11px] font-extrabold opacity-60 lg:inline">{String(i + 1).padStart(2, "0")}</span>
                {c.title}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="min-w-0">

      <div className="mb-2 flex items-center justify-between">
        <p className="text-[18.5px] font-black text-ink">{searching ? "Search results" : "Guide chapters"}</p>
        <p className="text-xs text-muted">
          {chapters.length} {chapters.length === 1 ? "chapter" : "chapters"}
        </p>
      </div>

      {chapters.length === 0 ? (
        <div className="flex flex-col items-center rounded-[18px] border border-border bg-surface px-5 py-8 text-center shadow-card">
          <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-raised">
            <Ionicon name="search-outline" size={22} color={colors.muted} />
          </span>
          <p className="font-bold text-ink">No guide results</p>
          <p className="mt-1 text-sm text-muted">Try another feature name or clear your search.</p>
        </div>
      ) : (
        chapters.map((chapter) => {
          const expanded = searching || expandedId === chapter.id;
          const index = USER_GUIDE.findIndex((c) => c.id === chapter.id);
          return (
            <article key={chapter.id} id={`guide-${chapter.id}`} className="mb-3 lg:mb-4 scroll-mt-[calc(var(--header-h)+16px)] overflow-hidden rounded-[18px] border border-border bg-surface shadow-card">
              <button type="button" onClick={() => setExpandedId(expanded ? null : chapter.id)} aria-expanded={expanded} className="flex w-full items-center gap-3 p-4 text-left lg:px-6 lg:py-5">
                <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl bg-primary-light">
                  <Ionicon name={chapter.icon} size={20} color={colors.primary} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-bold tracking-wider text-primary">CHAPTER {String(index + 1).padStart(2, "0")}</span>
                  <span className="mt-0.5 block text-[17px] font-black text-ink lg:text-[19px]">{chapter.title}</span>
                  {!expanded && <span className="mt-1 line-clamp-2 block text-xs text-muted">{chapter.intro}</span>}
                </span>
                <Ionicon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
              </button>
              {expanded && (
                <div className="px-4 pb-4 lg:px-6 lg:pb-6">
                  <p className="mb-3 text-sm leading-5 text-muted">{chapter.intro}</p>
                  {chapter.sections.map((section, si) => (
                    <div key={section.title} className="mb-2.5 rounded-xl border border-border bg-surface-raised p-3">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 flex h-[23px] w-[23px] shrink-0 items-center justify-center rounded-full bg-primary-light text-[10px] font-extrabold text-primary">{si + 1}</span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-ink">{section.title}</p>
                          <p className="mt-1 text-sm leading-5 text-muted">{section.body}</p>
                          {section.steps?.map((step, i) => (
                            <p key={i} className="mt-2 flex gap-2 text-xs leading-5 text-ink-secondary">
                              <span className="font-bold text-primary">{i + 1}.</span>
                              <span className="flex-1">{step}</span>
                            </p>
                          ))}
                          {section.tip && (
                            <p className="mt-3 flex gap-[7px] rounded-lg bg-primary-light px-2.5 py-2 text-xs leading-4 text-ink-secondary">
                              <Ionicon name="bulb-outline" size={15} color={colors.primary} />
                              <span className="flex-1">{section.tip}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </article>
          );
        })
      )}
      </div>
      </div>

      <p className="mt-2 px-3 text-center text-[11px] leading-4 text-muted">Screens and options can vary by sport, membership, account permissions, and available data.</p>
    </div>
  );
}
