import { forwardRef } from "react";
import { View, Text, Image } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import BrandMark from "../BrandMark";
import QrCode from "./QrCode";
import { colors } from "../../constants/theme";
import type { PlayerShareCardData, ShareStatTable } from "../../lib/playerShare/playerShareData";

// The shareable player card — a dark, poster-style summary of one player
// (photo, name, player ID, sport, team, highlights, per-sport stat tables,
// QR code to the public profile). Rendered at CARD_WIDTH and captured at
// 3× (see PlayerShareModal) for a sharp ~1080 px wide image. Fixed brand
// colours only, so it looks the same in light and dark mode.
export const CARD_WIDTH = 360;

const INK = "#F4F3F0";
const SUB = "rgba(244,243,240,0.62)";
const LINE = "rgba(255,255,255,0.09)";
const PANEL = "rgba(255,255,255,0.05)";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function StatTable({ table }: { table: ShareStatTable }) {
  return (
    <View style={{ borderRadius: 14, backgroundColor: PANEL, borderWidth: 1, borderColor: LINE, overflow: "hidden" }}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 7, backgroundColor: "rgba(255,90,31,0.14)" }}>
        <View style={{ width: 3, height: 12, borderRadius: 2, backgroundColor: colors.blaze, marginRight: 7 }} />
        <Text className="font-extrabold" style={{ color: INK, fontSize: 11, letterSpacing: 0.6 }}>
          {table.title.toUpperCase()}
        </Text>
      </View>
      <View style={{ flexDirection: "row", paddingHorizontal: 12, paddingTop: 7, paddingBottom: 4 }}>
        <Text style={{ width: 62, color: SUB, fontSize: 9.5 }} />
        {table.columns.map((c) => (
          <Text key={c} className="font-bold" style={{ flex: 1, color: SUB, fontSize: 9.5, textAlign: "center" }} numberOfLines={1}>
            {c}
          </Text>
        ))}
      </View>
      {table.rows.map((r, i) => (
        <View
          key={r.label}
          style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 6, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: LINE }}
        >
          <Text className="font-bold" style={{ width: 62, color: colors.ember, fontSize: 11 }} numberOfLines={1}>
            {r.label}
          </Text>
          {r.values.map((v, j) => (
            <Text key={j} className="font-extrabold" style={{ flex: 1, color: INK, fontSize: 11.5, textAlign: "center" }} numberOfLines={1}>
              {v}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

type Props = {
  data: PlayerShareCardData;
  // Called once the photo has loaded (or failed / there is none), so the
  // image is only captured with the photo in it.
  onReady?: () => void;
};

const PlayerShareCard = forwardRef<View, Props>(function PlayerShareCard({ data, onReady }, ref) {
  const meta = [
    data.teamName,
    data.jerseyNumber != null ? `#${data.jerseyNumber}` : null,
    data.role,
  ].filter(Boolean) as string[];
  const displayUrl = data.url.replace(/^https?:\/\/(www\.)?/, "");

  return (
    <View ref={ref} collapsable={false} style={{ width: CARD_WIDTH, backgroundColor: colors.obsidian, borderRadius: 24, overflow: "hidden" }}>
      <LinearGradient
        colors={["#1A1A28", colors.obsidian, "#2A1206"]}
        locations={[0, 0.55, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <View style={{ position: "absolute", top: -90, right: -70, width: 220, height: 220, borderRadius: 110, backgroundColor: "rgba(255,90,31,0.16)" }} />

      <View style={{ padding: 18 }}>
        {/* Brand row */}
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <BrandMark size={26} />
          <Text className="font-extrabold" style={{ color: INK, fontSize: 15, marginLeft: 7, letterSpacing: 1 }}>
            HITLIT
          </Text>
          <View style={{ flex: 1 }} />
          {data.sportName ? (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: colors.blaze }}>
              <Text className="font-extrabold" style={{ color: colors.onPrimary, fontSize: 10.5 }} numberOfLines={1}>
                {data.sportName}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Identity */}
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 16 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, padding: 3, backgroundColor: colors.blaze }}>
            {data.avatar ? (
              <Image
                source={{ uri: data.avatar }}
                style={{ width: 78, height: 78, borderRadius: 39, backgroundColor: "#232338" }}
                onLoadEnd={onReady}
                onError={onReady}
              />
            ) : (
              <View style={{ width: 78, height: 78, borderRadius: 39, backgroundColor: "#232338", alignItems: "center", justifyContent: "center" }}>
                <Text className="font-extrabold" style={{ color: INK, fontSize: 26 }}>
                  {initials(data.name)}
                </Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text className="font-extrabold" style={{ color: INK, fontSize: 21, lineHeight: 25 }} numberOfLines={2}>
              {data.name}
            </Text>
            <View style={{ flexDirection: "row", alignItems: "center", marginTop: 5 }}>
              <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, borderWidth: 1, borderColor: "rgba(255,90,31,0.55)" }}>
                <Text className="font-bold" style={{ color: colors.blaze, fontSize: 10.5, letterSpacing: 0.5 }}>
                  ID #{data.userCode}
                </Text>
              </View>
              {data.city ? (
                <View style={{ flexDirection: "row", alignItems: "center", marginLeft: 8, flexShrink: 1 }}>
                  <Ionicons name="location-outline" size={11} color={SUB} />
                  <Text style={{ color: SUB, fontSize: 10.5, marginLeft: 2 }} numberOfLines={1}>
                    {data.city}
                  </Text>
                </View>
              ) : null}
            </View>
            {meta.length ? (
              <Text className="font-semibold" style={{ color: SUB, fontSize: 11, marginTop: 5 }} numberOfLines={1}>
                {meta.join("  •  ")}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Highlights */}
        <View style={{ flexDirection: "row", marginTop: 16, gap: 8 }}>
          {data.highlights.map((h) => (
            <View key={h.label} style={{ flex: 1, borderRadius: 14, paddingVertical: 10, alignItems: "center", backgroundColor: PANEL, borderWidth: 1, borderColor: LINE }}>
              <Text className="font-extrabold" style={{ color: INK, fontSize: 22 }} numberOfLines={1}>
                {h.value}
              </Text>
              <Text className="font-bold" style={{ color: colors.blaze, fontSize: 10, marginTop: 1, letterSpacing: 0.4 }} numberOfLines={1}>
                {h.label.toUpperCase()}
              </Text>
            </View>
          ))}
        </View>

        {/* Sport-specific tables */}
        {data.tables.length ? (
          <View style={{ marginTop: 12, gap: 8 }}>
            {data.tables.map((t) => (
              <StatTable key={t.title} table={t} />
            ))}
          </View>
        ) : null}

        {/* QR + link */}
        <View style={{ flexDirection: "row", alignItems: "center", marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: LINE }}>
          <View style={{ borderRadius: 10, overflow: "hidden" }}>
            <QrCode value={data.url} size={84} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text className="font-extrabold" style={{ color: INK, fontSize: 13 }}>
              Scan to view full profile
            </Text>
            <Text style={{ color: SUB, fontSize: 10, marginTop: 3 }} numberOfLines={2}>
              {displayUrl}
            </Text>
            <Text className="font-bold" style={{ color: colors.ember, fontSize: 10, marginTop: 6 }}>
              Get the HitLit app
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
});

export default PlayerShareCard;
