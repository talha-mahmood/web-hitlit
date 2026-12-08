import { useEffect, useRef, useState } from "react";

// Round avatar: the photo if there is one (and it loads), else the first
// letter on primary-light — same fallback the app uses everywhere.
export function Avatar({
  url,
  name,
  size = 40,
  className,
  ring,
}: {
  url?: string | null;
  name?: string | null;
  size?: number;
  className?: string;
  ring?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const letter = (name ?? "?").trim().charAt(0).toUpperCase() || "?";
  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-light ${
        ring ? "border-[1.5px] border-white" : ""
      } ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      {url && !failed ? (
        <img
          src={url}
          alt={name ?? ""}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="font-bold text-primary" style={{ fontSize: size * 0.42 }}>
          {letter}
        </span>
      )}
    </div>
  );
}

type Person = { avatar: string | null; name: string | null };

// Overlapping avatars with a "+N" bubble (the app's AvatarStack).
// `fit`: take only the width left over in its row (e.g. next to a Join /
// Challenge button on a narrow card) and show as many avatars as fit there,
// folding the rest into the "+N" bubble — same as the app's AvatarStack.
export function AvatarStack({ people, size = 24, max = 3, fit }: { people: Person[]; size?: number; max?: number; fit?: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    if (!fit || !boxRef.current) return;
    const el = boxRef.current;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [fit]);
  const step = size * 0.65;
  let shown = Math.min(max, people.length);
  if (fit && width !== null) {
    const circles = width < size ? 0 : 1 + Math.floor((width - size) / step);
    shown = people.length <= Math.min(max, circles) ? people.length : Math.max(0, Math.min(max, circles - 1));
  }
  const visible = people.slice(0, shown);
  const extra = people.length - visible.length;
  const showExtra = extra > 0 && (!fit || width === null || width >= size);
  const stack = (
    <div className="flex items-center">
      {visible.map((p, i) => (
        <div key={i} style={{ marginLeft: i === 0 ? 0 : -size * 0.35, zIndex: visible.length - i }}>
          <Avatar url={p.avatar} name={p.name} size={size} ring />
        </div>
      ))}
      {showExtra && (
        <div
          className="flex shrink-0 items-center justify-center rounded-full border-[1.5px] border-white bg-gray-100 font-bold text-muted"
          style={{ marginLeft: visible.length === 0 ? 0 : -size * 0.35, width: size, height: size, fontSize: size * 0.34 }}
        >
          +{extra}
        </div>
      )}
    </div>
  );
  if (!fit) return stack;
  return (
    <div ref={boxRef} className="min-w-0 flex-1 overflow-hidden" style={{ opacity: width === null ? 0 : 1 }}>
      {stack}
    </div>
  );
}
