import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@app/lib/supabase";
import { playerCodeFromSlug } from "@app/lib/playerShare/playerLinks";
import type { ShareStatTable } from "@app/lib/playerShare/playerShareData";
import { StoreButtons } from "@/components/landing/LandingParts";
import { ShareStatTableView } from "@/components/players/PlayerShareCard";
import BrandMark from "@/components/site/BrandMark";
import Spinner from "@/components/ui/Spinner";

// The shared player link (/player/<name>-<PLAYERID>) for visitors who aren't
// signed in. Port of deep-link-setup/web/player.html: the server function
// returns only public-safe fields, and nothing for a private profile.
type Figures = Record<string, number | boolean | null | undefined>;
type PublicCard = {
  status: "ok" | "private" | "not_found";
  user_code?: string;
  full_name?: string | null;
  avatar?: string | null;
  city?: string | null;
  jersey_number?: number | null;
  member_since?: string | null;
  stats?: Record<string, unknown>;
  teams?: { name: string; sport: string | null }[];
  imported_cricket?: { sport: string | null; stats: { formats?: Record<string, { batting?: Figures; bowling?: Figures }> } | null }[];
};

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const dec = (v: unknown) => (num(v) > 0 ? num(v).toFixed(2) : "-");
const FORMATS = [
  ["T10", "T10"],
  ["T20", "T20"],
  ["Club", "Test"],
  ["ODI", "OD"],
];

function careerTables(card: PublicCard): ShareStatTable[] {
  const out: ShareStatTable[] = [];
  for (const imp of card.imported_cricket ?? []) {
    const label = imp.sport ? ` · ${imp.sport}` : "";
    const bat: ShareStatTable = { title: `Career Batting${label}`, columns: ["M", "Inn", "Runs", "Avg", "SR", "HS"], rows: [] };
    const bowl: ShareStatTable = { title: `Career Bowling${label}`, columns: ["Inn", "Wkts", "Econ", "Avg", "Best"], rows: [] };
    for (const [key, name] of FORMATS) {
      const b = imp.stats?.formats?.[key]?.batting;
      const w = imp.stats?.formats?.[key]?.bowling;
      if (b && num(b.innings) > 0) {
        bat.rows.push({ label: name, values: [`${num(b.matches)}`, `${num(b.innings)}`, `${num(b.runs)}`, dec(b.average), dec(b.strikeRate), `${num(b.highScore)}`] });
      }
      if (w && num(w.innings) > 0) {
        bowl.rows.push({ label: name, values: [`${num(w.innings)}`, `${num(w.wickets)}`, dec(w.economy), dec(w.average), w.hasBest ? `${num(w.bestWickets)}/${num(w.bestRuns)}` : "-"] });
      }
    }
    if (bat.rows.length) out.push(bat);
    if (bowl.rows.length) out.push(bowl);
  }
  return out;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2.5 font-display text-lg font-extrabold uppercase italic">{title}</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

function Message({ title, body }: { title: string; body: string }) {
  return (
    <div className="py-12 text-center">
      <h1 className="font-display text-3xl font-black uppercase italic">{title}</h1>
      <p className="mt-2 text-sm text-chalk/60">{body}</p>
    </div>
  );
}

const CHIP = "rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold";

function Profile({ card }: { card: PublicCard }) {
  const s = card.stats ?? {};
  const name = card.full_name || "HitLit Player";
  let tiles: [string, number][] = [
    ["Games", num(s.games_played)],
    ["Matches Won", num(s.matches_won)],
    ["Hours", Math.round(num(s.hours_played))],
  ];
  if (num(s.total_runs) > 0 || num(s.total_wickets) > 0) tiles = [["Matches", num(s.matches_played)], ["Runs", num(s.total_runs)], ["Wickets", num(s.total_wickets)]];
  else if (num(s.total_goals) > 0) tiles = [["Matches", num(s.matches_played)], ["Goals", num(s.total_goals)], ["Assists", num(s.total_assists)]];
  const meta = [
    card.city,
    card.jersey_number != null ? `#${card.jersey_number}` : null,
    card.member_since ? `Member since ${new Date(card.member_since).toLocaleDateString("en-PK", { month: "short", year: "numeric" })}` : null,
  ].filter(Boolean);
  const breakdown = (Array.isArray(s.sport_breakdown) ? s.sport_breakdown : []) as { sportName: string; count: number }[];
  const sports = breakdown.filter((x) => num(x.count) > 0).sort((a, b) => num(b.count) - num(a.count));
  return (
    <>
      <div className="flex items-center gap-4">
        <span className="flex h-[88px] w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-blaze bg-[#232338] text-3xl font-extrabold">
          {card.avatar?.startsWith("https://") ? <img src={card.avatar} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="font-display text-[32px] font-black uppercase italic leading-none">{name}</h1>
          <p className="mt-2 inline-block rounded-md border border-blaze/55 px-2 py-0.5 text-xs font-bold text-blaze">ID #{card.user_code}</p>
          {meta.length ? <p className="mt-1.5 text-xs text-chalk/60">{meta.join("  •  ")}</p> : null}
        </div>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-2.5">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-white/5 py-3.5 text-center">
            <p className="text-2xl font-extrabold">{value}</p>
            <p className="mt-0.5 text-[11px] font-bold uppercase text-blaze">{label}</p>
          </div>
        ))}
      </div>
      {sports.length ? (
        <Section title="Sports Played">
          {sports.map((x) => (
            <span key={x.sportName} className={CHIP}>
              {x.sportName} <b className="ml-1 text-ember">{num(x.count)}</b>
            </span>
          ))}
        </Section>
      ) : null}
      {careerTables(card).map((t) => (
        <div key={t.title} className="mt-4">
          <ShareStatTableView table={t} />
        </div>
      ))}
      {card.teams?.length ? (
        <Section title="Teams & Clubs">
          {card.teams.map((t) => (
            <span key={`${t.name}-${t.sport}`} className={CHIP}>
              {t.name}
              {t.sport ? ` · ${t.sport}` : ""}
            </span>
          ))}
        </Section>
      ) : null}
    </>
  );
}

export default function PublicPlayerPage() {
  const code = playerCodeFromSlug(useLocation().pathname.split("/")[2] ?? "");
  const { data: card, isLoading, error } = useQuery({
    queryKey: ["publicPlayerCard", code],
    enabled: !!code,
    queryFn: async () => {
      const { data, error: rpcError } = await supabase.rpc(
        // Not in the generated database types yet.
        "get_public_player_card" as never,
        { p_code: code } as never
      );
      if (rpcError) throw new Error(rpcError.message);
      return data as unknown as PublicCard;
    },
  });

  return (
    <div className="min-h-dvh bg-obsidian px-4 py-6 text-chalk sm:py-10">
      <main className="mx-auto max-w-[560px]">
        <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-[0.07em]">
          <BrandMark size={32} /> HITLIT
        </Link>
        <div className="mt-6 rounded-3xl border border-white/10 p-5 sm:p-7" style={{ background: "linear-gradient(135deg, #1A1A28 0%, #0B0B14 55%, #2A1206 100%)" }}>
          {isLoading ? (
            <div className="flex justify-center py-20">
              <Spinner />
            </div>
          ) : error ? (
            <Message title="Couldn't load this profile" body="Please check your connection and try again." />
          ) : card?.status === "ok" ? (
            <Profile card={card} />
          ) : card?.status === "private" ? (
            <Message title="Private profile" body={`Player #${card.user_code} keeps their profile private. Sign in to HitLit to connect with them.`} />
          ) : (
            <Message title="Player not found" body="This player profile is no longer available." />
          )}
        </div>
        <Link to="/" className="press mt-5 flex h-12 items-center justify-center rounded-btn bg-brand font-display text-[17px] font-extrabold uppercase italic text-obsidian">
          Join HitLit
        </Link>
        <div className="mt-5 flex justify-center">
          <StoreButtons onDark />
        </div>
      </main>
    </div>
  );
}
