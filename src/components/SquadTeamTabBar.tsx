import { colors } from "../constants/theme";
import { View, ScrollView, Pressable, Text } from "react-native";

export type SquadTeamTab = "detail" | "manage" | "overview" | "players" | "matches" | "tournaments" | "statistics" | "compare";

// Same underlined-text tab-bar look HubTabBar (TournamentHubScreen.tsx)
// uses for Tournament/Game — restyled from this screen's own previous
// gradient-pill look for visual consistency across all three.
export default function SquadTeamTabBar({
  value,
  onChange,
  showStatistics,
  showManage,
  fullTeamTabs = true,
  dark = false,
}: {
  value: SquadTeamTab;
  onChange: (v: SquadTeamTab) => void;
  // Statistics (Bat/Bowl/Field/MVP breakdowns) only exists for cricket teams
  // — there's no real per-player data to populate it with for any other sport.
  showStatistics: boolean;
  // Host/co-host only — mirrors Event's own MANAGE tab, omitted entirely
  // for everyone else rather than shown disabled.
  showManage: boolean;
  // A 'team' squad keeps its full Overview/Players/Matches/Tournaments/
  // Statistics/Compare suite; every other group_type ('group'/'club'/
  // 'training_camp') gets the same two-tab Home+Manage shape Event uses.
  fullTeamTabs?: boolean;
  // Brandbook: rendered inside the dark hero — faded white labels, the
  // active one white with a Blaze underline.
  dark?: boolean;
}) {
  const manageTab: [SquadTeamTab, string][] = showManage ? [["manage", "Manage"]] : [];
  const tabs: [SquadTeamTab, string][] = fullTeamTabs
    ? [
        ["detail", "Home"],
        ...manageTab,
        ["overview", "Overview"],
        ["players", "Players"],
        ["matches", "Matches"],
        ["tournaments", "Tournaments"],
        ...(showStatistics ? ([["statistics", "Statistics"]] as [SquadTeamTab, string][]) : []),
        ["compare", "Compare"],
      ]
    : [["detail", "Home"], ...manageTab];

  if (dark) {
    return (
      <View style={{ marginTop: 16, marginHorizontal: -16, borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.1)" }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 18 }}>
          {tabs.map(([key, label]) => {
            const isActive = value === key;
            return (
              <Pressable key={key} onPress={() => onChange(key)} style={{ paddingTop: 13 }}>
                <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15, color: isActive ? "#FFFFFF" : "rgba(255,255,255,0.5)", letterSpacing: 1.4, textTransform: "uppercase" }}>
                  {label.toUpperCase()}
                </Text>
                <View style={{ height: 3, marginTop: 10, borderRadius: 2, backgroundColor: isActive ? colors.blaze : "transparent" }} />
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={{ backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
        {tabs.map(([key, label]) => {
          const isActive = value === key;
          return (
            <Pressable key={key} onPress={() => onChange(key)} style={{ paddingHorizontal: 10, paddingTop: 12, paddingBottom: 10 }}>
              <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 15, color: isActive ? colors.ink : colors.muted, letterSpacing: 1.2, textTransform: "uppercase" }}>
                {label.toUpperCase()}
              </Text>
              <View style={{ height: 3, marginTop: 7, borderRadius: 2, backgroundColor: isActive ? colors.primary : "transparent" }} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
