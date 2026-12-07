import { View, Text } from "react-native";
import { colors } from "../constants/theme";

export type LifecycleStatus = "upcoming" | "live" | "completed" | "cancelled";

// Live / Upcoming / Completed pill on a details page's Home tab (games,
// tournaments, events, training camps).
export default function LifecycleStatusPill({ status }: { status: LifecycleStatus }) {
  const meta =
    status === "live"
      ? { label: "Live", bg: "#E11D48" }
      : status === "completed"
        ? { label: "Completed", bg: "#15803D" }
        : status === "cancelled"
          ? { label: "Cancelled", bg: colors.muted }
          : { label: "Upcoming", bg: "#2F5BFF" };
  return (
    <View
      className="flex-row items-center"
      accessibilityLabel={`Status: ${meta.label}`}
      style={{ backgroundColor: meta.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, gap: 5 }}
    >
      {status === "live" ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: "#FFFFFF" }} /> : null}
      <Text className="font-bold" style={{ color: "white", fontSize: 11 }}>{meta.label}</Text>
    </View>
  );
}

// Same rule for anything with a start date/time and an end date/time in
// Pakistan time (events, training camps).
export function scheduleLifecycle(
  startDate: string | null | undefined,
  startTime: string | null | undefined,
  endDate: string | null | undefined,
  endTime: string | null | undefined
): LifecycleStatus | null {
  if (!startDate || !startTime || !endTime) return null;
  const now = Date.now();
  const start = new Date(`${startDate}T${startTime}+05:00`).getTime();
  const end = new Date(`${endDate ?? startDate}T${endTime}+05:00`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  if (end < now) return "completed";
  if (start <= now) return "live";
  return "upcoming";
}
