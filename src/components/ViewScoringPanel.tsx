import { useState } from "react";
import { View, Text, TextInput } from "react-native";
import { colors, cardShadow } from "../constants/theme";
import { BrandButton } from "./BrandForm";

// Shared by every sport's "View Scoring" tab (see e.g.
// CricketScorecardHomeScreen) — looks up a match by the short scoring code
// shown on its Live Scoring screen, for anyone who wants to watch without
// being a player/host. Each sport supplies its own lookup (findXMatchByCode)
// and is responsible for navigating to FullScorecard once one resolves.
export default function ViewScoringPanel({
  onLookup,
}: {
  // Resolves to the matchId to open, or null if no match has this code.
  onLookup: (code: string) => Promise<string | null>;
}) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const trimmed = code.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    try {
      const matchId = await onLookup(trimmed);
      if (!matchId) setError("No match found with this scoring ID. Double-check the code and try again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  // Brandbook card: condensed title, help line, code field + View
  // Scorecard button side by side.
  return (
    <View className="px-3.5">
      <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14 }}>
        <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 21, textTransform: "uppercase" }}>View a Match's Scoring</Text>
        <Text className="text-muted" style={{ fontSize: 12, lineHeight: 17, marginTop: 4 }}>
          Enter the scoring ID shared by the host to watch this match's scorecard — you don't need to be a player.
        </Text>
        <View className="flex-row items-center" style={{ gap: 8, marginTop: 12 }}>
          <View className="flex-1" style={{ height: 46, borderRadius: 13, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, justifyContent: "center", paddingHorizontal: 13 }}>
            <TextInput
              value={code}
              onChangeText={(t) => {
                setCode(t.toUpperCase());
                setError(null);
              }}
              onSubmitEditing={handleSubmit}
              placeholder="e.g. 7K2M9P"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={6}
              style={{ color: colors.ink, fontSize: 14, letterSpacing: 1.5 }}
            />
          </View>
          <BrandButton label="View Scorecard" small onPress={handleSubmit} disabled={!code.trim()} loading={loading} style={{ height: 46, borderRadius: 13 }} />
        </View>
        {error ? <Text className="text-danger text-sm" style={{ marginTop: 10 }}>{error}</Text> : null}
      </View>
    </View>
  );
}
