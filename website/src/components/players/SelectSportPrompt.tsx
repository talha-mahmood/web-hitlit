import { colors } from "@app/constants/theme";
import { Ionicon } from "@/components/icons/Icon";

// Shown on a sport tab while "All Sports" is selected (or the sport has no
// scorecard module): the tabs are always visible, so this says what to do.
export default function SelectSportPrompt() {
  return (
    <div className="flex flex-col items-center px-6 pt-12 text-center">
      <Ionicon name="stats-chart-outline" size={32} color={colors.border} />
      <p className="mt-3 text-[13px] text-muted">Select a specific sport to show results</p>
    </div>
  );
}
