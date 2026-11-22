import { useEffect, useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { SunsetBackdrop } from "./GradientFill";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import Image from "./images/OptimizedImage";
import { getSportCardThumb, getSportImage } from "../lib/sportImages";
import { getSportIcon } from "../lib/sportIcons";

// Brandbook v2 card visuals (Home): solid-colour sport tiles for teams/clubs,
// calendar tiles for events, dark gradient tiles for games, and the court
// illustration used when a venue has no photo. Purely visual.

const TILE_COLORS = ["#FF5A1F", "#2F5BFF", "#6D28D9", "#0369A1", "#C2370A", "#15803D"];
const GAME_GRADIENTS: [string, string][] = [
  ["#3A1609", "#14141F"],
  ["#1A35A8", "#14141F"],
  ["#4A2A06", "#14141F"],
];

function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) | 0;
  return list[Math.abs(h) % list.length];
}

function SportArt({ sport, size, thumb }: { sport?: string | null; size: number; thumb?: boolean }) {
  const name = sport ?? "";
  const img = name ? (thumb ? getSportCardThumb(name) : getSportImage(name)) : null;
  if (img) return <Image source={img} style={{ width: size, height: size }} resizeMode="contain" />;
  const { icon } = getSportIcon(name);
  return <MaterialCommunityIcons name={icon} size={size * 0.72} color="#FFFFFF" />;
}

// 38px team / club tile — colour block with the sport cut-out.
export function BrandSquadTile({ id, sport, imageUrl, size = 38 }: { id: string; sport?: string | null; imageUrl?: string | null; size?: number }) {
  const radius = Math.round(size * 0.29);
  if (imageUrl) {
    return (
      <View style={{ width: size, height: size, borderRadius: radius, overflow: "hidden" }}>
        <Image source={{ uri: imageUrl }} style={{ width: size, height: size }} resizeMode="cover" />
      </View>
    );
  }
  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: "hidden", backgroundColor: pick(TILE_COLORS, id), alignItems: "center", justifyContent: "center" }}>
      {pick(TILE_COLORS, id) === "#FF5A1F" ? <SunsetBackdrop radius={radius} /> : null}
      <SportArt sport={sport} size={Math.round(size * 0.84)} />
    </View>
  );
}

// 38px event tile — Blaze or Court-blue block with a calendar glyph.
export function BrandEventTile({ id, imageUrl, size = 38 }: { id: string; imageUrl?: string | null; size?: number }) {
  const radius = Math.round(size * 0.29);
  if (imageUrl) {
    return (
      <View style={{ width: size, height: size, borderRadius: radius, overflow: "hidden" }}>
        <Image source={{ uri: imageUrl }} style={{ width: size, height: size }} resizeMode="cover" />
      </View>
    );
  }
  const blaze = pick([true, false], id);
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: blaze ? "#FF5A1F" : "#2F5BFF", alignItems: "center", justifyContent: "center" }}>
      {blaze ? <SunsetBackdrop radius={radius} /> : null}
      <Ionicons name="calendar-outline" size={Math.round(size * 0.52)} color={blaze ? "#0B0B14" : "#FFFFFF"} />
    </View>
  );
}

// 62px game / tournament tile — dark gradient with the sport cut-out.
export function BrandGameTile({ id, sport, imageUrl, size = 62, style }: { id: string; sport?: string | null; imageUrl?: string | null; size?: number; style?: StyleProp<ViewStyle> }) {
  // Until the logo has actually loaded (or if it fails), the sport tile is
  // shown in its place — otherwise a slow/failed logo left an empty square.
  const [logoLoaded, setLogoLoaded] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  useEffect(() => {
    setLogoLoaded(false);
    setLogoFailed(false);
  }, [imageUrl]);
  const fallback = (
    <LinearGradient
      colors={pick(GAME_GRADIENTS, id)}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[{ width: size, height: size, borderRadius: 16, alignItems: "center", justifyContent: "center" }, style]}
    >
      <SportArt sport={sport} size={Math.round(size * 0.77)} thumb />
    </LinearGradient>
  );
  if (!imageUrl || logoFailed) return fallback;
  return (
    <View style={[{ width: size, height: size, borderRadius: 16, overflow: "hidden" }, style]}>
      {!logoLoaded && <View style={{ position: "absolute", top: 0, left: 0 }}>{fallback}</View>}
      <Image
        source={{ uri: imageUrl }}
        style={{ width: size, height: size }}
        resizeMode="cover"
        onLoad={() => setLogoLoaded(true)}
        onError={() => setLogoFailed(true)}
      />
    </View>
  );
}

const TURF_SPORTS = new Set(["cricket", "hard ball", "tape ball", "football", "futsal"]);

// Court illustration for a venue with no photo: striped turf (cricket /
// football) or a blue hard court, white court lines, the sport cut-out.
export function BrandCourtArt({ sport }: { sport?: string | null }) {
  const key = (sport ?? "").trim().toLowerCase();
  const turf = TURF_SPORTS.has(key) || !key;
  const img = key ? getSportImage(key) : null;
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }}>
      {turf ? (
        <View style={{ flex: 1, flexDirection: "row", backgroundColor: "#1A6B33" }}>
          {Array.from({ length: 10 }).map((_, i) => (
            <View key={i} style={{ width: 22, backgroundColor: i % 2 === 0 ? "#1F7A3A" : "#1A6B33" }} />
          ))}
        </View>
      ) : (
        <LinearGradient colors={["#2F5BFF", "#2448D6"]} style={{ flex: 1 }} />
      )}
      <Svg viewBox="0 0 172 118" preserveAspectRatio="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} width="100%" height="100%">
        <Rect x={14} y={14} width={144} height={90} fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth={1.6} />
        <Line x1={86} y1={14} x2={86} y2={104} stroke="rgba(255,255,255,0.7)" strokeWidth={1.6} />
        <Circle cx={86} cy={59} r={14} fill="none" stroke="rgba(255,255,255,0.6)" strokeWidth={1.4} />
      </Svg>
      <LinearGradient
        colors={["rgba(11,11,20,0)", "rgba(11,11,20,0.45)"]}
        locations={[0.4, 1]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      {img ? (
        <Image
          source={img}
          resizeMode="contain"
          style={{ position: "absolute", right: 8, top: 18, width: 64, height: 64, transform: [{ rotate: "-12deg" }] }}
        />
      ) : null}
    </View>
  );
}
