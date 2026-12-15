import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDetailHeaderHeight } from "../../lib/detailHeader";
import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
  Linking,
  Alert,
  } from "react-native";
import Image from "../../components/images/OptimizedImage";
import { useRoute, useNavigation, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useVenueDetail } from "../../hooks/useVenueDetail";
import { getAmenityIcon } from "../../lib/amenities";
import { getSportImage } from "../../lib/sportImages";
import { getSportIcon } from "../../lib/sportIcons";
import { getVenuePhoto } from "../../lib/venuePhotos";
import { useMarkGameVenueContacted } from "../../hooks/useGames";
import { colors, cardShadow } from "../../constants/theme";
import type { VenuesStackParamList } from "../../navigation/VenuesStackNavigator";
import { SkeletonDetailHeader } from "../../components/Skeleton";
import { LinearGradient } from "expo-linear-gradient";
import { SunsetBackdrop } from "../../components/GradientFill";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandCourtArt, BrandGameTile } from "../../components/BrandSportVisual";

type VenueDetailParams = { VenueDetail: { venueId: string; forGameId?: string } };
type VenueDetailNav = NativeStackNavigationProp<VenuesStackParamList, "VenueDetail">;

// Local Pakistani mobile numbers are entered as 03XXXXXXXXX in the admin
// panel — wa.me needs the international form instead, without the leading
// 0 and prefixed with the country code.
function toWhatsAppUrl(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const international = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  return `https://wa.me/${international}`;
}

// Venue hours are stored as "HH:MM:SS" (24h) — shown as "6:00 AM".
function formatOpenTime(value: string | null): string {
  if (!value) return "";
  const [hStr, mStr = "00"] = value.split(":");
  const h = parseInt(hStr, 10);
  if (Number.isNaN(h)) return value;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${mStr.padStart(2, "0")} ${suffix}`;
}

export default function VenueDetailScreen() {
  const insets = useSafeAreaInsets();
  const { params } = useRoute<RouteProp<VenueDetailParams, "VenueDetail">>();
  const navigation = useNavigation<VenueDetailNav>();
  const { width, height: screenHeight } = useWindowDimensions();
  // Hero photo: the same height as the venue listing card's photo (below
  // the status bar) — the size every details page header uses.
  // A little taller than the other details pages' header, so the venue's
  // photos have more room.
  const detailHeaderHeight = useDetailHeaderHeight();
  const heroHeight = Math.max(Math.round((detailHeaderHeight - insets.top) * 1.35) + insets.top, insets.top + 150);
  const [activeImage, setActiveImage] = useState(0);

  const { data: venue, isLoading, refetch, isRefetching } = useVenueDetail(params.venueId);
  const markVenueContacted = useMarkGameVenueContacted();

  const handleOpenWhatsApp = async (number: string) => {
    const url = toWhatsAppUrl(number);
    const canOpen = await Linking.canOpenURL(url);
    if (!canOpen) {
      Alert.alert("WhatsApp Not Available", "WhatsApp isn't installed on this device.");
      return;
    }
    Linking.openURL(url);
    // Opened from a game/tournament's "Book Venue" button — no payment
    // integration yet, so actually messaging the venue here is what flips
    // that button to "Venue Booked" once the host is back on that screen.
    if (params.forGameId) {
      markVenueContacted.mutate(params.forGameId);
    }
  };

  const handleCall = (number: string) => {
    Linking.openURL(`tel:${number.replace(/\D/g, "")}`);
  };

  const onScrollImages = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / width);
    setActiveImage(index);
  };

  if (isLoading || !venue) {
    return (
      <View className="flex-1 bg-app px-4 pt-4">
        <SkeletonDetailHeader />
      </View>
    );
  }

  const images = [...venue.venue_images].sort((a, b) => a.display_order - b.display_order);
  // No uploaded photos yet — prefer the curated demo photo for this specific
  // venue, else fall back to a real photo of the venue's own sport (same
  // bundled photos the admin dashboard uses) instead of a flat color block.
  const sportFallbackImage = getVenuePhoto(venue.id) ?? getSportImage(venue.court[0]?.sports?.name ?? "");

  // Amenities are set once for the whole venue (Create/Edit Venue). Older
  // data had them per court — those were copied up to the venue, and are
  // only used as a fallback if the venue has no list of its own.
  const venueAmenities = (venue as { amenities?: string[] | null }).amenities;
  const amenities =
    venueAmenities != null
      ? venueAmenities
      : Array.from(new Set(venue.court.flatMap((c) => c.amenities ?? [])));

  return (
    <View className="flex-1 bg-app">
    <ScrollView
      className="flex-1 bg-app"
      showsVerticalScrollIndicator={false}
      refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
    >
      {/* Brandbook hero: photo (or court illustration), glass back button,
          rating + location chips and the condensed venue name on top. */}
      <View style={{ height: heroHeight, borderBottomLeftRadius: 26, borderBottomRightRadius: 26, overflow: "hidden", backgroundColor: "#0B0B14" }}>
        {images.length > 0 ? (
          <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onScrollImages}>
            {images.map((img) => (
              <Image key={img.id} source={{ uri: img.image_url }} style={{ width, height: heroHeight }} resizeMode="cover" />
            ))}
          </ScrollView>
        ) : (
          <BrandCourtArt sport={venue.court[0]?.sports?.name} />
        )}
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(11,11,20,0.15)", "rgba(11,11,20,0)", "rgba(11,11,20,0.9)"]}
          locations={[0, 0.35, 1]}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View style={{ position: "absolute", top: insets.top + 6, left: 16 }}>
          <BrandIconButton onPress={() => navigation.goBack()} style={{ backgroundColor: "rgba(11,11,20,0.55)" }} />
        </View>
        <View pointerEvents="none" style={{ position: "absolute", left: 16, right: 16, bottom: 12 }}>
          <View className="flex-row items-center" style={{ gap: 6, marginBottom: 4 }}>
            <View className="flex-row items-center" style={{ height: 22, paddingHorizontal: 7, gap: 4, borderRadius: 7, backgroundColor: "rgba(11,11,20,0.72)" }}>
              <Ionicons name="star" size={11} color={colors.ember} />
              <Text style={{ color: "#FFFFFF", fontSize: 12 }} className="font-extrabold">{venue.rating > 0 ? venue.rating.toFixed(1) : "New"}</Text>
            </View>
            {!!venue.city && (
              <View style={{ height: 22, paddingHorizontal: 7, borderRadius: 7, backgroundColor: colors.blaze, justifyContent: "center" }}>
                <SunsetBackdrop radius={7} />
                <Text style={{ color: "#0B0B14", fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13.5, letterSpacing: 0.4 }}>{venue.city}</Text>
              </View>
            )}
          </View>
          <Text numberOfLines={1} style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 26, lineHeight: 27, color: "#FFFFFF", textTransform: "uppercase", paddingTop: 3 }}>
            {venue.name}
          </Text>
        </View>
        {images.length > 1 && (
          <View className="absolute flex-row" style={{ top: insets.top + 22, right: 16, gap: 5 }}>
            {images.map((img, i) => (
              <View key={img.id} style={{ height: 6, width: i === activeImage ? 18 : 6, borderRadius: 3, backgroundColor: i === activeImage ? colors.blaze : "rgba(255,255,255,0.5)" }} />
            ))}
          </View>
        )}
      </View>

      <View style={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 40 }}>
        {/* Address + hours rows */}
        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden" }}>
          <Pressable
            disabled={!venue.maps_link}
            onPress={() => Linking.openURL(venue.maps_link as string)}
            className="flex-row items-center"
            style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}
          >
            <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
              <Ionicons name="location-outline" size={17} color={colors.primaryDark} />
            </View>
            <View className="flex-1">
              <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>
                {venue.address ? `${venue.address}, ${venue.city}` : venue.city}
              </Text>
              {venue.maps_link ? <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>Open in Maps</Text> : null}
            </View>
            {venue.maps_link ? <Ionicons name="open-outline" size={16} color={colors.muted} /> : null}
          </Pressable>
          {(venue.start_time || venue.end_time) && (
            <View className="flex-row items-center" style={{ gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderTopWidth: 1, borderTopColor: colors.border }}>
              <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
                <Ionicons name="time-outline" size={17} color={colors.primaryDark} />
              </View>
              <View className="flex-1">
                <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>Open hours</Text>
                <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>{formatOpenTime(venue.start_time)} – {formatOpenTime(venue.end_time)}</Text>
              </View>
            </View>
          )}
        </View>

        {(venue.whatsapp_number || venue.contact_phone) && (
          <View className="flex-row" style={{ gap: 10, marginTop: 12 }}>
            {venue.whatsapp_number && (
              <Pressable
                onPress={() => handleOpenWhatsApp(venue.whatsapp_number as string)}
                className="flex-1 flex-row items-center justify-center bg-surface border border-border"
                style={{ ...cardShadow, height: 46, borderRadius: 14, gap: 8 }}
              >
                <Ionicons name="logo-whatsapp" size={17} color={colors.primaryDark} />
                <Text className="text-ink font-bold" style={{ fontSize: 13 }}>WhatsApp</Text>
              </Pressable>
            )}
            {venue.contact_phone && (
              <Pressable
                onPress={() => handleCall(venue.contact_phone as string)}
                className="flex-1 flex-row items-center justify-center bg-surface border border-border"
                style={{ ...cardShadow, height: 46, borderRadius: 14, gap: 8 }}
              >
                <Ionicons name="call-outline" size={17} color={colors.primaryDark} />
                <Text className="text-ink font-bold" style={{ fontSize: 13 }}>Call</Text>
              </Pressable>
            )}
          </View>
        )}

        {venue.description && <Text className="text-ink" style={{ fontSize: 13, lineHeight: 19, marginTop: 14 }}>{venue.description}</Text>}

        {venue.venue_facilities.length > 0 && (
          <View style={{ marginTop: 26 }}>
            <Text className="text-ink font-black" style={{ fontSize: 18.5, marginBottom: 12 }}>Facilities</Text>
            <View className="flex-row flex-wrap" style={{ rowGap: 12 }}>
              {venue.venue_facilities.map((facility) => (
                <View key={facility.id} className="items-center" style={{ width: "25%" }}>
                  <View className="items-center justify-center" style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.primaryLight }}>
                    <MaterialCommunityIcons name={getAmenityIcon(facility.name)} size={21} color={colors.primaryDark} />
                  </View>
                  <Text className="text-ink font-semibold text-center mt-1.5" style={{ fontSize: 11 }} numberOfLines={2}>
                    {facility.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {amenities.length > 0 && (
          <View style={{ marginTop: 26 }}>
            <Text className="text-ink font-black" style={{ fontSize: 18.5, marginBottom: 12 }}>Amenities</Text>
            <View className="flex-row flex-wrap" style={{ gap: 8 }}>
              {amenities.map((label) => (
                <View key={label} style={{ height: 32, paddingHorizontal: 12, borderRadius: 10, justifyContent: "center", backgroundColor: colors.surfaceRaised }}>
                  <Text className="text-ink font-semibold" style={{ fontSize: 12.5 }}>{label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={{ marginTop: 26 }}>
          <Text className="text-ink font-black" style={{ fontSize: 18.5, marginBottom: 12 }}>Courts</Text>
          {venue.court.filter((c) => c.isactive).map((court) => {
            const sportName = court.sports?.name ?? "";
            const courtPhoto = [...(court.court_images ?? [])].sort((a, b) => a.display_order - b.display_order)[0]?.image_url;
            return (
              // Not tappable — booking a slot needs a payment method, which
              // isn't integrated yet. Shown as plain info only for now.
              <View
                key={court.id}
                className="flex-row items-center bg-surface border border-border"
                style={{ ...cardShadow, borderRadius: 18, padding: 12, gap: 12, marginBottom: 10 }}
              >
                <BrandGameTile id={court.id} sport={sportName} imageUrl={courtPhoto} size={60} />
                <View className="flex-1">
                  <Text className="text-ink font-black" style={{ fontSize: 16 }} numberOfLines={1}>{court.name}</Text>
                  <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    {sportName}
                    {court.surface_type ? ` · ${court.surface_type}` : ""}
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-muted font-semibold" style={{ fontSize: 10 }}>Estimated price</Text>
                  <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 18 }}>Rs {court.price_per_hour.toLocaleString()}</Text>
                  <Text className="text-muted" style={{ fontSize: 10 }}>per hour</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </ScrollView>
      {/* Solid strip behind the status bar, so the hero photo and its chips
          don't scroll up underneath the clock/battery icons. */}
      <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, backgroundColor: "#0B0B14" }} />
    </View>
  );
}
