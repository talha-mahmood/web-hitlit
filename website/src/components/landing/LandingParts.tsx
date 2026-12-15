import type { ReactNode } from "react";
import { Ionicon } from "@/components/icons/Icon";
import { useInView } from "./useScroll";

// The HitLit app's store listings (same links as /download).
export const APP_STORE_URL = "https://apps.apple.com/pk/app/hitlit/id6809699311";
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.playoye.app";

// Headline words filled with the Blaze sunset. The right padding keeps the
// italic overhang of the last letter inside the clipped background.
export function Blaze({ children }: { children: ReactNode }) {
  return <span className="bg-brand bg-clip-text pr-[0.08em] text-transparent">{children}</span>;
}

// Wide-tracked caps used for section meta and labels.
export function Meta({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-bold uppercase tracking-[0.24em] text-muted sm:text-xs ${className}`}>{children}</p>;
}

// Fades its children up the first time they scroll into view.
export function Reveal({ children, className = "", delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const { ref, inView } = useInView<HTMLDivElement>();
  return (
    <div
      ref={ref}
      style={{ transitionDelay: inView ? `${delay}ms` : undefined }}
      className={`transition-[opacity,transform] duration-700 ease-out motion-reduce:transform-none motion-reduce:opacity-100 motion-reduce:transition-none ${
        inView ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
      } ${className}`}
    >
      {children}
    </div>
  );
}

// Section opener: a big condensed headline on the left, section meta on the
// right (stacked under the headline on phones).
export function SectionHeading({ index, label, note, title, aside }: { index: string; label: string; note?: string; title: ReactNode; aside?: ReactNode }) {
  return (
    <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
      <h2 className="max-w-6xl font-display text-[46px] font-black uppercase italic leading-[0.9] text-ink sm:text-[68px] lg:text-[88px]">{title}</h2>
      <div className="flex shrink-0 flex-col gap-4 lg:items-end lg:pb-3 lg:text-right">
        <div className="space-y-2">
          <Meta>
            Section {index} / <span className="text-primary-dark">{label}</span>
          </Meta>
          {note && <Meta>{note}</Meta>}
        </div>
        {aside}
      </div>
    </Reveal>
  );
}

// App Store + Google Play buttons. They invert with the theme: Obsidian on
// light pages, Chalk on dark ones. `onDark` forces the Chalk version.
export function StoreButtons({ onDark = false, className = "" }: { onDark?: boolean; className?: string }) {
  const cls = onDark ? "bg-chalk text-obsidian hover:bg-white" : "bg-ink text-app hover:opacity-90";
  const stores = [
    { href: APP_STORE_URL, icon: "logo-apple", small: "Download on the", big: "App Store" },
    { href: PLAY_STORE_URL, icon: "logo-google-playstore", small: "Get it on", big: "Google Play" },
  ];
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {stores.map((s) => (
        <a
          key={s.big}
          href={s.href}
          target="_blank"
          rel="noopener noreferrer"
          className={`press flex h-[52px] items-center gap-2.5 rounded-full pl-4 pr-5 transition sm:h-[58px] sm:gap-3 sm:pl-5 sm:pr-7 ${cls}`}
        >
          <Ionicon name={s.icon} size={22} />
          <span className="flex flex-col leading-none">
            <span className="text-[9px] font-semibold uppercase tracking-[0.12em] opacity-70 sm:text-[10px] sm:tracking-[0.14em]">{s.small}</span>
            <span className="mt-1 text-[15px] font-bold sm:text-[17px]">{s.big}</span>
          </span>
        </a>
      ))}
    </div>
  );
}

// A phone outline around a real screenshot of the HitLit app.
export function ScreenPhone({ src, alt, className = "", eager = false }: { src: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <div
      className={`w-[260px] shrink-0 rounded-[44px] bg-obsidian p-[9px] shadow-[0_30px_70px_rgba(11,11,20,0.35)] ring-1 ring-white/15 [:root[data-theme=dark]_&]:bg-[#2A2A3E] [:root:not([data-theme])_&]:bg-[#2A2A3E] ${className}`}
    >
      <div className="relative overflow-hidden rounded-[36px] bg-obsidian">
        <img src={src} alt={alt} width={600} height={1301} loading={eager ? "eager" : "lazy"} decoding="async" className="block h-auto w-full" />
        <span aria-hidden className="absolute left-1/2 top-2.5 h-[22px] w-[78px] -translate-x-1/2 rounded-full bg-black" />
      </div>
    </div>
  );
}
