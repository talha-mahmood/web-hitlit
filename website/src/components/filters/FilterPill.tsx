// The list screens' filter-row pill (the app's BrandHeaderPill): glass on
// the dark banner (or a surface pill on a light page), filled with the Blaze
// sunset and an Obsidian label once its filter is active.
import { Ionicon } from "../icons/Icon";

export default function FilterPill({ icon, label, active, onPress, trailingIcon }: { icon?: string; label: string; active: boolean; onPress: () => void; trailingIcon?: string }) {
  const iconColor = active ? "#0B0B14" : "#FF7A45";
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={active}
      className={`flex h-[34px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-bold transition sm:h-9 sm:text-[13px] ${
        active ? "bg-brand font-sans-only text-obsidian" : "border border-border bg-surface text-ink hover:border-primary/50"
      }`}
    >
      {icon && <Ionicon name={icon} size={14} color={iconColor} />}
      <span className="max-w-[160px] truncate">{label}</span>
      {trailingIcon && <Ionicon name={trailingIcon} size={14} color={iconColor} />}
    </button>
  );
}
