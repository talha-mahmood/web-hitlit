import { useEffect, useMemo, useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { SvgUri, SvgXml } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";
import OptimizedImage from "./images/OptimizedImage";
import { generateVisualAsset, type VisualAssetInput, type VisualAssetKind } from "../services/assets/assetGenerator";
import { colors } from "../constants/theme";

type Props = VisualAssetInput & {
  imageUrl?: string | null;
  size?: number;
  style?: StyleProp<ViewStyle>;
};

function isSvgUrl(url: string): boolean {
  return /\.svg(?:[?#]|$)/i.test(url);
}

// Same icon vocabulary the @mention filter pills use for these kinds, kept
// consistent rather than inventing new iconography for this placeholder.
const PLACEHOLDER_ICON: Record<VisualAssetKind, keyof typeof Ionicons.glyphMap> = {
  team: "shirt-outline",
  squad: "people-outline",
  tournament: "trophy-outline",
  league: "trophy-outline",
  event: "calendar-outline",
  game: "game-controller-outline",
  challenge: "flag-outline",
  player: "person-outline",
  sport: "apps-outline",
  activity: "apps-outline",
};

/**
 * Uses a saved custom/generated image when present; otherwise renders a
 * plain neutral placeholder (not the colorful per-entity generated artwork
 * — that's only ever produced on explicit request now, via each entity's
 * own "Use Generated Icon" option, never automatically for newly created
 * entities). The one exception is a "player" kind with no id/seed tied to a
 * real entity (e.g. a stats leaderboard row's decorative avatar) — that
 * still gets the colorful generated swatch, since there's no "created
 * entity" or upload option involved there at all.
 */
export default function GeneratedEntityVisual({ imageUrl, size = 48, style, ...asset }: Props) {
  const xml = useMemo(() => generateVisualAsset(asset), [asset.id, asset.kind, asset.name, asset.seed, asset.sport]);
  const [remoteSvgFailed, setRemoteSvgFailed] = useState(false);

  useEffect(() => setRemoteSvgFailed(false), [imageUrl]);

  return (
    <View style={[{ width: size, height: size, overflow: "hidden", borderRadius: size * 0.2 }, style]}>
      {imageUrl && isSvgUrl(imageUrl) && !remoteSvgFailed ? (
        <SvgUri
          uri={imageUrl}
          width={size}
          height={size}
          fallback={<SvgXml xml={xml} width={size} height={size} />}
          onError={() => setRemoteSvgFailed(true)}
        />
      ) : imageUrl ? (
        <OptimizedImage source={{ uri: imageUrl }} style={{ width: size, height: size }} resizeMode="cover" />
      ) : asset.kind === "player" ? (
        <SvgXml xml={xml} width={size} height={size} />
      ) : (
        <View
          className="items-center justify-center"
          style={{ width: size, height: size, backgroundColor: colors.surfaceOverlay }}
        >
          <Ionicons name={PLACEHOLDER_ICON[asset.kind]} size={size * 0.46} color={colors.muted} />
        </View>
      )}
    </View>
  );
}
