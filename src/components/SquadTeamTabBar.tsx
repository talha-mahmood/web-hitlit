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

  return (
    <View style={{ backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12 }}>
        {tabs.map(([key, label]) => {
          const isActive = value === key;
          return (
            <Pressable key={key} onPress={() => onChange(key)} style={{ paddingHorizontal: 10, paddingTop: 12, paddingBottom: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: isActive ? "800" : "600", color: isActive ? colors.ink : colors.muted, letterSpacing: 0.3 }}>
                {label.toUpperCase()}
              </Text>
              <View style={{ height: 2.5, marginTop: 8, borderRadius: 2, backgroundColor: isActive ? colors.ink : "transparent" }} />
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
