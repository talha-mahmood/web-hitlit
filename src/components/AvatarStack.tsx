import { useState } from "react";
import { View, Text } from "react-native";
import Image from "./images/OptimizedImage";
import { colors } from "../constants/theme";

type Person = { avatar: string | null; name: string | null };

// Overlapping circular avatars (like "2 Going" on an event card) — up to
// `max` shown, with a "+N" bubble for the rest.
//
// `fit`: take only the width left over in its row (e.g. next to a Join /
// Challenge button on a narrow card) and show as many avatars as fit there,
// folding the rest into the "+N" bubble — so the stack never pushes the
// button outside the card, however many members there are.
export default function AvatarStack({
  people,
  size = 24,
  max = 3,
  fit,
}: {
  people: Person[];
  size?: number;
  max?: number;
  fit?: boolean;
}) {
  const [width, setWidth] = useState<number | null>(null);
  const step = size * 0.65;

  let shown = Math.min(max, people.length);
  if (fit && width !== null) {
    // How many circles (avatars + the "+N" bubble) fit in the width.
    const circles = width < size ? 0 : 1 + Math.floor((width - size) / step);
    if (people.length <= Math.min(max, circles)) {
      shown = people.length;
    } else {
      shown = Math.max(0, Math.min(max, circles - 1));
    }
  }
  const visible = people.slice(0, shown);
  const extra = people.length - visible.length;
  const showExtra = extra > 0 && (!fit || width === null || width >= size);

  const stack = (
    <View className="flex-row items-center">
      {visible.map((p, i) => (
        <View
          key={i}
          style={{
            marginLeft: i === 0 ? 0 : -size * 0.35,
            zIndex: visible.length - i,
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1.5,
            borderColor: "white",
            backgroundColor: colors.primaryLight,
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {p.avatar ? (
            <Image source={{ uri: p.avatar }} style={{ width: size, height: size }} />
          ) : (
            <Text style={{ fontSize: size * 0.42, fontWeight: "700", color: colors.primary }}>
              {(p.name ?? "?").charAt(0).toUpperCase()}
            </Text>
          )}
        </View>
      ))}
      {showExtra && (
        <View
          style={{
            marginLeft: visible.length === 0 ? 0 : -size * 0.35,
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1.5,
            borderColor: "white",
            backgroundColor: colors.surfaceOverlay,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: size * 0.34, fontWeight: "700", color: colors.muted }} numberOfLines={1}>
            +{extra}
          </Text>
        </View>
      )}
    </View>
  );

  if (!fit) return stack;
  return (
    <View
      style={{ flex: 1, minWidth: 0, overflow: "hidden", opacity: width === null ? 0 : 1 }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {stack}
    </View>
  );
}
