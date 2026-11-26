import { useEffect } from "react";
import { View, Text, useWindowDimensions } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import BrandMark from "../components/BrandMark";
import { colors } from "../constants/theme";
import LitText from "../components/LitText";

// Brandbook 001 "Splash": Obsidian with a Blaze floodlight glow and faint
// diagonal stripes, the Strike logo, the HITLIT wordmark and a sunset
// loading bar. Always dark (same in light and dark mode), as in the
// brandbook. Shown while the session loads — no buttons.
const BAR_WIDTH = 120;
const FILL_WIDTH = Math.round(BAR_WIDTH * 0.45);

function LoadingBar() {
  const x = useSharedValue(-FILL_WIDTH);
  useEffect(() => {
    x.value = withRepeat(withTiming(BAR_WIDTH, { duration: 1100, easing: Easing.inOut(Easing.ease) }), -1, false);
  }, [x]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View style={{ width: BAR_WIDTH, height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.12)", overflow: "hidden" }}>
      <Animated.View style={[{ width: FILL_WIDTH, height: 4, borderRadius: 2, overflow: "hidden" }, style]}>
        <LinearGradient colors={colors.sunset} locations={colors.sunsetLocations} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
    </View>
  );
}

export default function SplashScreen() {
  const { width, height } = useWindowDimensions();
  const stripeCount = Math.ceil(height / 42) + 12;

  return (
    <View style={{ flex: 1, backgroundColor: "#0B0B14", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {/* Floodlight glow — radial, centred 28% from the top. */}
      <Svg width={width} height={height} style={{ position: "absolute", top: 0, left: 0 }}>
        <Defs>
          <RadialGradient id="flood" cx="50%" cy="28%" rx="70%" ry="45%" fx="50%" fy="28%">
            <Stop offset="0" stopColor="#FF5A1F" stopOpacity={0.5} />
            <Stop offset="0.7" stopColor="#FF5A1F" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={width} height={height} fill="url(#flood)" />
      </Svg>
      {/* Faint diagonal stripes. */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
        {Array.from({ length: stripeCount }).map((_, i) => (
          <View
            key={i}
            style={{ position: "absolute", left: -width, top: -240 + i * 42, width: width * 3, height: 2, backgroundColor: "rgba(255,255,255,0.035)", transform: [{ rotate: "-18deg" }] }}
          />
        ))}
      </View>

      <View style={{ shadowColor: colors.blaze, shadowOpacity: 0.6, shadowRadius: 20, shadowOffset: { width: 0, height: 16 } }}>
        <BrandMark size={120} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 16, paddingTop: 6 }}>
        <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 56, lineHeight: 52, color: "#FFFFFF", textTransform: "uppercase" }}>Hit</Text>
        <LitText fontSize={56} />
      </View>
      <View style={{ marginTop: 28 }}>
        <LoadingBar />
      </View>
      <Text style={{ marginTop: 10, fontSize: 11, letterSpacing: 2.2, color: "#8A8AA3" }} className="font-bold">
        LOADING
      </Text>
    </View>
  );
}
