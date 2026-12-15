import { forwardRef } from "react";
import type { PlayerShareCardData, ShareStatTable } from "@app/lib/playerShare/playerShareData";
import { Ionicon } from "../icons/Icon";
import BrandMark from "../site/BrandMark";
import QrCode from "../ui/QrCode";

// Port of the app's PlayerShareCard: the dark poster-style player card,
// captured at 3x for a ~1080px image. Fixed brand colours in both themes.
export const CARD_WIDTH = 360;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

export function ShareStatTableView({ table }: { table: ShareStatTable }) {
  return (
    <div className="overflow-hidden rounded-[14px] border border-white/[0.09] bg-white/5">
      <div className="flex items-center bg-[rgba(255,90,31,0.14)] px-3 py-[7px]">
        <span className="mr-[7px] h-3 w-[3px] rounded-sm bg-blaze" />
        <span className="text-[11px] font-extrabold uppercase tracking-[0.05em] text-chalk">{table.title}</span>
      </div>
      <div className="flex px-3 pb-1 pt-[7px] text-[9.5px] font-semibold text-chalk/60">
        <span className="w-[62px] shrink-0" />
        {table.columns.map((c) => (
          <span key={c} className="flex-1 text-center">
            {c}
          </span>
        ))}
      </div>
      {table.rows.map((r, i) => (
        <div key={r.label} className={`flex items-center px-3 py-1.5 ${i === 0 ? "" : "border-t border-white/[0.09]"}`}>
          <span className="w-[62px] shrink-0 truncate text-[11px] font-bold text-ember">{r.label}</span>
          {r.values.map((v, j) => (
            <span key={j} className="flex-1 truncate text-center text-[11.5px] font-extrabold text-chalk">
              {v}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

const PlayerShareCard = forwardRef<HTMLDivElement, { data: PlayerShareCardData }>(function PlayerShareCard({ data }, ref) {
  const meta = [data.teamName, data.jerseyNumber != null ? `#${data.jerseyNumber}` : null, data.role].filter(Boolean);
  return (
    <div
      ref={ref}
      className="relative overflow-hidden rounded-3xl text-left text-chalk"
      style={{ width: CARD_WIDTH, background: "linear-gradient(135deg, #1A1A28 0%, #0B0B14 55%, #2A1206 100%)" }}
    >
      <span className="absolute -right-[70px] -top-[90px] h-[220px] w-[220px] rounded-full bg-blaze/[0.16]" />
      <div className="relative p-[18px]">
        <div className="flex items-center">
          <BrandMark size={26} />
          <span className="ml-[7px] text-[15px] font-extrabold tracking-[0.07em]">HITLIT</span>
          {data.sportName ? <span className="ml-auto truncate rounded-full bg-blaze px-2.5 py-1 text-[10.5px] font-extrabold text-obsidian">{data.sportName}</span> : null}
        </div>

        <div className="mt-4 flex items-center">
          <span className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-full bg-blaze p-[3px]">
            {data.avatar ? (
              <img src={data.avatar} alt="" crossOrigin="anonymous" className="h-full w-full rounded-full bg-[#232338] object-cover" />
            ) : (
              <span className="flex h-full w-full items-center justify-center rounded-full bg-[#232338] text-[26px] font-extrabold">{initials(data.name)}</span>
            )}
          </span>
          <div className="ml-3.5 min-w-0 flex-1">
            <p className="line-clamp-2 text-[21px] font-extrabold leading-[25px]">{data.name}</p>
            <div className="mt-[5px] flex items-center">
              <span className="rounded-md border border-blaze/55 px-[7px] py-0.5 text-[10.5px] font-bold tracking-[0.04em] text-blaze">ID #{data.userCode}</span>
              {data.city ? (
                <span className="ml-2 flex min-w-0 items-center text-[10.5px] text-chalk/60">
                  <Ionicon name="location-outline" size={11} color="rgba(244,243,240,0.62)" />
                  <span className="ml-0.5 truncate">{data.city}</span>
                </span>
              ) : null}
            </div>
            {meta.length ? <p className="mt-[5px] truncate text-[11px] font-semibold text-chalk/60">{meta.join("  •  ")}</p> : null}
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          {data.highlights.map((h) => (
            <div key={h.label} className="min-w-0 flex-1 rounded-[14px] border border-white/[0.09] bg-white/5 py-2.5 text-center">
              <p className="truncate text-[22px] font-extrabold leading-7">{h.value}</p>
              <p className="mt-px truncate text-[10px] font-bold uppercase tracking-[0.04em] text-blaze">{h.label}</p>
            </div>
          ))}
        </div>

        {data.tables.length ? (
          <div className="mt-3 flex flex-col gap-2">
            {data.tables.map((t) => (
              <ShareStatTableView key={t.title} table={t} />
            ))}
          </div>
        ) : null}

        <div className="mt-3.5 flex items-center border-t border-white/[0.09] pt-3.5">
          <span className="shrink-0 overflow-hidden rounded-[10px]">
            <QrCode value={data.url} size={84} />
          </span>
          <div className="ml-3 min-w-0 flex-1">
            <p className="text-[13px] font-extrabold">Scan to view full profile</p>
            <p className="mt-[3px] break-all text-[10px] text-chalk/60">{data.url.replace(/^https?:\/\/(www\.)?/, "")}</p>
            <p className="mt-1.5 text-[10px] font-bold text-ember">Get the HitLit app</p>
          </div>
        </div>
      </div>
    </div>
  );
});

export default PlayerShareCard;
