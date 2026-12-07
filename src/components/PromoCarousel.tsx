import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  FlatList,
  type ImageSourcePropType,
  Dimensions,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from "react-native";
import Image from "./images/OptimizedImage";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { SunsetBackdrop } from "./GradientFill";
import { colors } from "../constants/theme";
import { OnDarkBannerContext } from "../lib/fontPolyfill";

export type PromoSlide = {
  key: string;
  title: string;
  subtitle: string;
  cta: string;
  icon: keyof typeof Ionicons.glyphMap;
  bgColor: string;
  // Optional real gradient for the card background — when given, this
  // renders instead of the flat `bgColor` fill (bgColor is still used as a
  // plain reference color for text/icon contrast on top of accentColor).
  bgGradient?: readonly [string, string, ...string[]];
  accentColor: string;
  // When set, the slide is just this picture, edge to edge (it carries its
  // own design), instead of the generated title/subtitle/CTA card — the
  // text fields above are then unused. The slide is only tappable if
  // onPress is given.
  image?: ImageSourcePropType;
  // Brand card extras (brandbook Home): the sport cut-out tilted in the
  // bottom-right corner, the title/subtitle colour and the CTA chip colours.
  art?: ImageSourcePropType;
  // Drawn icon matching the banner's text (Community-card style) — shown
  // on the right instead of `art` / the faint Ionicon.
  artIcon?: (size: number) => ReactNode;
  textColor?: string;
  ctaBg?: string;
  ctaTextColor?: string;
  onPress?: () => void;
};

// Fallback estimate used only until the container's real width is measured
// via onLayout (below) — avoids a zero-width flash on first paint. The real
// width is whatever the parent gives this component (full column width,
// screen-edge-to-edge, etc.), so this component makes no assumption about
// its own placement/padding.
const FALLBACK_WIDTH = Dimensions.get("window").width - 28;
const DEFAULT_CARD_HEIGHT = 160;
// Below this height the card switches to a compact one-row banner layout.
const COMPACT_BELOW = 120;
// Between COMPACT_BELOW and this height: a medium layout — a one-line title
// (shrinks a little if long), two-line subtitle and a smaller button, all
// centred with even padding so nothing touches or overflows the card's edges.
const MEDIUM_BELOW = 160;
const AUTO_ADVANCE_MS = 4500;

function PromoCard({ slide, width, height: CARD_HEIGHT }: { slide: PromoSlide; width: number; height: number }) {
  const compact = CARD_HEIGHT < COMPACT_BELOW;
  const medium = !compact && CARD_HEIGHT < MEDIUM_BELOW;
  const artSize = compact ? Math.round(CARD_HEIGHT * 0.72) : 96;
  if (slide.image) {
    return (
      <Pressable
        onPress={slide.onPress}
        disabled={!slide.onPress}
        accessibilityLabel={slide.title}
        style={{ width, height: CARD_HEIGHT }}
        className="rounded-3xl overflow-hidden"
      >
        <Image source={slide.image} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
      </Pressable>
    );
  }

  const textColor = slide.textColor ?? "#F4F3F0";
  const ctaBg = slide.ctaBg ?? "#0B0B14";
  const ctaTextColor = slide.ctaTextColor ?? "#F4F3F0";
  return (
    <OnDarkBannerContext.Provider value={false}>
      <Pressable onPress={slide.onPress} disabled={!slide.onPress} accessibilityLabel={slide.title} style={{ width, height: CARD_HEIGHT }}>
        <LinearGradient
          colors={slide.bgGradient ?? [slide.bgColor, slide.bgColor]}
          start={{ x: 0, y: 0.2 }}
          end={{ x: 1, y: 0.8 }}
          style={{ width, height: CARD_HEIGHT, borderRadius: compact ? 16 : 20, overflow: "hidden", paddingHorizontal: compact ? 12 : medium ? 18 : 16, paddingTop: compact ? 8 : medium ? 12 : 16, paddingBottom: compact ? 8 : medium ? 22 : 16, justifyContent: compact || medium ? "center" : "space-between" }}
        >
          {/* Diagonal jersey stripes. */}
          {Array.from({ length: 14 }).map((_, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                position: "absolute",
                top: -60,
                left: -40 + i * 30,
                width: 2,
                height: CARD_HEIGHT + 120,
                backgroundColor: "rgba(11,11,20,0.08)",
                transform: [{ rotate: "30deg" }],
              }}
            />
          ))}
          {slide.artIcon ? (
            <View
              pointerEvents="none"
              style={{ position: "absolute", right: compact ? 12 : 16, top: (CARD_HEIGHT - artSize) / 2, transform: [{ rotate: "-8deg" }], shadowColor: "#000", shadowOpacity: 0.28, shadowRadius: 7, shadowOffset: { width: 0, height: 8 } }}
            >
              {slide.artIcon(artSize)}
            </View>
          ) : slide.art ? (
            <Image
              source={slide.art}
              resizeMode="contain"
              style={{ position: "absolute", right: -12, bottom: -22, width: 138, height: 138, transform: [{ rotate: "-12deg" }] }}
            />
          ) : (
            <Ionicons
              name={slide.icon}
              size={110}
              color={textColor}
              style={{ position: "absolute", right: -6, bottom: -18, opacity: 0.18, transform: [{ rotate: "-12deg" }] }}
            />
          )}

          <View>
            <Text
              numberOfLines={compact || medium ? 1 : 2}
              adjustsFontSizeToFit={medium}
              minimumFontScale={0.8}
              style={{
                fontFamily: "BarlowCondensed-ExtraBoldItalic",
                fontSize: compact ? 22 : medium ? 25 : 30,
                lineHeight: compact ? 23 : medium ? 25 : 27,
                textTransform: "uppercase",
                color: textColor,
                maxWidth: "62%",
                paddingTop: 2,
              }}
            >
              {slide.title}
            </Text>
            <Text numberOfLines={compact ? 1 : 2} style={{ fontSize: compact ? 11 : 11.5, lineHeight: 15.5, color: textColor, maxWidth: compact ? "66%" : medium ? "62%" : "56%", marginTop: compact ? 2 : medium ? 4 : 6, opacity: 0.9 }}>
              {slide.subtitle}
            </Text>
          </View>

          {slide.cta && !compact ? (
            <View
              className="flex-row items-center self-start"
              style={{ height: medium ? 26 : 30, marginTop: medium ? 9 : 0, paddingHorizontal: medium ? 10 : 12, borderRadius: medium ? 9 : 10, backgroundColor: ctaBg, gap: 6 }}
            >
              {/* An orange CTA uses the Sunset gradient, like every other orange button. */}
              {ctaBg.toUpperCase() === "#FF5A1F" ? <SunsetBackdrop radius={medium ? 9 : 10} /> : null}
              <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: medium ? 13 : 14, letterSpacing: 0.8, textTransform: "uppercase", color: ctaTextColor }}>
                {slide.cta}
              </Text>
              <Ionicons name="arrow-forward" size={13} color={ctaTextColor} />
            </View>
          ) : null}
        </LinearGradient>
      </Pressable>
    </OnDarkBannerContext.Provider>
  );
}

// dotsOnLight: the carousel sits on the light page background (not inside a
// dark banner), so the inactive dots need a visible neutral color.
export default function PromoCarousel({ slides, height = DEFAULT_CARD_HEIGHT, dotsOnLight = false }: { slides: PromoSlide[]; height?: number; dotsOnLight?: boolean }) {
  const compact = height < COMPACT_BELOW;
  // Medium banner: the dots sit inside the banner too, on a small dark pill
  // so they read on every slide colour.
  const medium = !compact && height < MEDIUM_BELOW;
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<FlatList<PromoSlide>>(null);

  const handleLayout = (e: LayoutChangeEvent) => {
    const measured = e.nativeEvent.layout.width;
    if (measured > 0 && measured !== width) setWidth(measured);
  };

  // Self-scheduling timer: reschedules off the *current* index every time it
  // changes (whether from auto-advance or a manual swipe), so a manual swipe
  // naturally resets the countdown instead of fighting a fixed interval.
  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = setTimeout(() => {
      const next = (activeIndex + 1) % slides.length;
      listRef.current?.scrollToOffset({ offset: next * width, animated: true });
      setActiveIndex(next);
    }, AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [activeIndex, slides.length, width]);

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / width);
    setActiveIndex(Math.max(0, Math.min(index, slides.length - 1)));
  };

  if (slides.length === 0) return null;

  return (
    <View onLayout={handleLayout}>
      <FlatList
        ref={listRef}
        data={slides}
        keyExtractor={(s) => s.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleMomentumEnd}
        renderItem={({ item }) => (
          <View style={{ width }}>
            <PromoCard slide={item} width={width} height={height} />
          </View>
        )}
      />
      {slides.length > 1 && (
        // Compact banner: the dots sit inside the card's bottom edge so they
        // take no extra height.
        <View
          className="flex-row justify-center"
          pointerEvents="none"
          style={
            compact
              ? { gap: 5, position: "absolute", left: 0, right: 0, bottom: 4 }
              : medium
                ? { position: "absolute", left: 0, right: 0, bottom: 8 }
                : { gap: 6, marginTop: 12 }
          }
        >
          <View
            className="flex-row items-center"
            style={medium ? { gap: 5, paddingHorizontal: 7, paddingVertical: 4, borderRadius: 8, backgroundColor: "rgba(11,11,20,0.28)" } : { gap: compact ? 5 : 6 }}
          >
            {slides.map((s, i) =>
              i === activeIndex ? (
                <LinearGradient key={s.key} colors={colors.sunset} locations={colors.sunsetLocations} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: medium ? 16 : 22, height: medium ? 6 : 7, borderRadius: 4 }} />
              ) : (
                <View
                  key={s.key}
                  style={{
                    width: medium ? 6 : 7,
                    height: medium ? 6 : 7,
                    borderRadius: 4,
                    backgroundColor: medium ? "rgba(255,255,255,0.6)" : dotsOnLight && !compact ? colors.border : "rgba(255,255,255,0.25)",
                  }}
                />
              )
            )}
          </View>
        </View>
      )}
    </View>
  );
}
