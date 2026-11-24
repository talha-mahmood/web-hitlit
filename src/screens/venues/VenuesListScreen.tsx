import PullToRefresh from "../../components/PullToRefresh";
import { useCallback, useEffect, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import { BrandCourtArt } from "../../components/BrandSportVisual";
import { View, Text, Pressable, FlatList, ScrollView, ActivityIndicator, BackHandler, useWindowDimensions } from "react-native";
import Image from "../../components/images/OptimizedImage";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useIsFocused, useRoute, useNavigation, RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSports } from "../../hooks/useSports";
import { useVenues } from "../../hooks/useVenues";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm, formatDistanceKm } from "../../lib/distance";
import type { VenueListItem } from "../../lib/api/venues";
import { getSportImage } from "../../lib/sportImages";
import { getVenuePhoto } from "../../lib/venuePhotos";
import Bouncy from "../../components/Bouncy";
import FieldInput from "../../components/FieldInput";
import SelectSportModal from "../../components/SelectSportModal";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectPriceModal, { type PriceRange } from "../../components/SelectPriceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import type { VenuesStackParamList } from "../../navigation/VenuesStackNavigator";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type VenuesListRouteProp = RouteProp<VenuesStackParamList, "VenuesList">;
type VenuesListNavigationProp = NativeStackNavigationProp<VenuesStackParamList, "VenuesList">;

// A venue card for this list: the venue's banner photo across the top (with
// its rating pinned on it, same as the home screen's venue cards), then
// name, location, and the sport chips + View CTA. Separate from the shared
// components/VenueCard.tsx (the home carousel's fixed-width card).
function VenueListCard({
  venue,
  onPress,
  index,
  distanceLabel,
}: {
  venue: VenueListItem;
  onPress: () => void;
  index: number;
  // Set only once the device location is known.
  distanceLabel?: string;
}) {
  const coverImage = [...venue.venue_images].sort((a, b) => a.display_order - b.display_order).at(0)?.image_url;
  const sportNames = Array.from(new Set(venue.court.map((c) => c.sports?.name).filter(Boolean))) as string[];
  // Same fallback order as the home screen's venue cards: an uploaded photo,
  // else the curated photo for this venue, else a photo of its sport.
  const fallbackImage = getVenuePhoto(venue.id) ?? getSportImage(sportNames[0] ?? "");
  const MAX_SPORT_CHIPS = 2;
  // A fixed pixel height made the banner's proportion (relative to the
  // card's own width, which is always the full screen width here) look
  // different from one device to another — wider on a wide phone, skinnier
  // on a narrow one. Scaling it off the actual screen width keeps the same
  // visual proportion everywhere; the text block below it just sizes to
  // its own content instead of needing a matching fixed total.
  const { width: screenWidth } = useWindowDimensions();
  const imageHeight = Math.round(screenWidth * 0.455);
  const prices = venue.court.map((c) => c.price_per_hour).filter((n): n is number => typeof n === "number" && n > 0);
  const minPrice = prices.length ? Math.min(...prices) : null;

  return (
    <Animated.View entering={FadeInDown.duration(400).delay(Math.min(index, 8) * 60)}>
      <Bouncy
        onPress={onPress}
        style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 18 }}
        scaleTo={0.98}
      >
        <View className="border border-border overflow-hidden bg-surface" style={{ borderRadius: 18 }}>
          <View style={{ position: "relative", height: imageHeight }}>
            {coverImage ? (
              <Image source={{ uri: coverImage }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%" }} resizeMode="cover" />
            ) : (
              <BrandCourtArt sport={sportNames[0]} />
            )}
            <View
              className="absolute flex-row items-center"
              style={{ left: 8, top: 8, height: 24, paddingHorizontal: 8, gap: 4, borderRadius: 8, backgroundColor: "rgba(11,11,20,0.72)" }}
            >
              <Ionicons name="star" size={11} color={colors.ember} />
              <Text className="text-jazba-white font-bold" style={{ fontSize: 12 }}>
                {venue.rating > 0 ? venue.rating.toFixed(1) : "New"}
              </Text>
            </View>
            {distanceLabel ? (
              <View
                className="absolute items-center justify-center"
                style={{ right: 8, bottom: 8, height: 24, paddingHorizontal: 8, borderRadius: 8, backgroundColor: colors.blaze }}
              >
                <SunsetBackdrop radius={8} />
                <Text style={{ color: colors.onPrimary, fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 14, letterSpacing: 0.5 }}>{distanceLabel}</Text>
              </View>
            ) : null}
          </View>

          <View style={{ paddingHorizontal: 14, paddingTop: 12, paddingBottom: 12 }}>
            <View className="flex-row items-center" style={{ gap: 8 }}>
              <Text className="text-ink font-bold flex-1" style={{ fontSize: 15 }} numberOfLines={1}>
                {venue.name}
              </Text>
              {minPrice != null ? (
                <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 18 }}>
                  Rs {minPrice.toLocaleString()}
                  <Text className="text-muted" style={{ fontFamily: undefined, fontSize: 10 }}> /hr</Text>
                </Text>
              ) : null}
            </View>

            <View className="flex-row items-center" style={{ gap: 4, marginTop: 3 }}>
              <Ionicons name="location-outline" size={12} color={colors.muted} />
              <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>
                {[venue.address, venue.city].filter(Boolean).join(" · ") || "Location not set"}
              </Text>
            </View>

            {/* Sport chips and the View pill share one row — no empty
                strip above View. */}
            <View className="flex-row items-center" style={{ gap: 6, marginTop: 9 }}>
              <View className="flex-row items-center flex-wrap flex-1" style={{ gap: 6 }}>
              {sportNames.slice(0, MAX_SPORT_CHIPS).map((name) => (
                <View key={name} style={{ backgroundColor: colors.surfaceRaised, paddingHorizontal: 8, height: 22, justifyContent: "center", borderRadius: 6 }}>
                  <Text className="text-ink font-bold" style={{ fontSize: 10.5 }} numberOfLines={1}>{name}</Text>
                </View>
              ))}
              {sportNames.length > MAX_SPORT_CHIPS && (
                <View style={{ backgroundColor: colors.surfaceRaised, paddingHorizontal: 8, height: 22, justifyContent: "center", borderRadius: 6 }}>
                  <Text className="text-ink font-bold" style={{ fontSize: 10.5 }}>+{sportNames.length - MAX_SPORT_CHIPS}</Text>
                </View>
              )}
              </View>
              <View className="flex-row items-center" style={{ height: 30, paddingHorizontal: 11, borderRadius: 10, gap: 5, backgroundColor: colors.primaryLight }}>
                <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 14.5, letterSpacing: 0.8, textTransform: "uppercase", color: colors.primaryDark }}>View</Text>
                <Ionicons name="arrow-forward" size={13} color={colors.primaryDark} />
              </View>
            </View>
          </View>
        </View>
      </Bouncy>
    </Animated.View>
  );
}

export default function VenuesListScreen() {
  const route = useRoute<VenuesListRouteProp>();
  const navigation = useNavigation<VenuesListNavigationProp>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  // Venues is a bottom-tab root — the phone's hardware/gesture back button
  // should take the user to the Home tab instead of exiting the app.
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (navigation.canGoBack()) return false;
        navigation.getParent()?.navigate("Home");
        return true;
      };
      const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress);
      return () => subscription.remove();
    }, [navigation])
  );

  const [search, setSearch] = useState("");
  const [selectedSportId, setSelectedSportId] = useState<string | undefined>(
    route.params?.sportId
  );
  const [sportSheetOpen, setSportSheetOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationTags, setLocationTags] = useState<string[]>([]);
  // Distance dropdown — same row as the Games list, minus its Date pill
  // (venues aren't scheduled) and minus a Favorites pill.
  const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [distanceOpen, setDistanceOpen] = useState(false);
  // Price dropdown — same row as Distance, filtering on each venue's
  // cheapest court (its "starting from" price).
  const PRICE_RANGES: readonly PriceRange[] = [
    { label: "Rs 1,000 - 2,000/hr", min: 1000, max: 2000 },
    { label: "Rs 2,000 - 3,000/hr", min: 2000, max: 3000 },
    { label: "Rs 3,000 - 4,000/hr", min: 3000, max: 4000 },
    { label: "Rs 4,000 - 5,000/hr", min: 4000, max: 5000 },
    { label: "Rs 5,000 - 6,000/hr", min: 5000, max: 6000 },
    { label: "Above Rs 6,000/hr", min: 6000, max: null },
  ];
  const [priceRangeFilter, setPriceRangeFilter] = useState<PriceRange | null>(null);
  const [priceOpen, setPriceOpen] = useState(false);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();

  // navigation.navigate() re-focuses this screen (already mounted in the
  // stack) instead of remounting it, so a new sportId param wouldn't
  // otherwise reach the useState initializer above — sync it explicitly.
  useEffect(() => {
    setSelectedSportId(route.params?.sportId);
  }, [route.params?.sportId]);

  const { data: sports } = useSports();
  const {
    data: venuesData,
    isLoading,
    isRefetching,
    refetch,
  } = useVenues({
    search: search || undefined,
    sportId: selectedSportId,
    locations: locationTags.length > 0 ? locationTags : undefined,
  });
  const byDistance =
    distanceKmFilter != null && myCoords
      ? (venuesData ?? []).filter((v) => {
          const lat = v.latitude;
          const lng = v.longitude;
          if (lat == null || lng == null) return false;
          return distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
        })
      : venuesData;
  const filteredVenues =
    priceRangeFilter != null
      ? (byDistance ?? []).filter((v) => {
          const prices = v.court.map((c) => c.price_per_hour).filter((p): p is number => p != null);
          if (prices.length === 0) return false;
          // A venue qualifies if its cheapest court ("starting from" price)
          // falls in the selected bracket.
          const startingPrice = Math.min(...prices);
          return startingPrice >= priceRangeFilter.min && (priceRangeFilter.max == null || startingPrice < priceRangeFilter.max);
        })
      : byDistance;
  // With no filter/search applied, list venues nearest → farthest from the
  // user (once their location is known); venues without coordinates go
  // last. Any active filter keeps the list in its normal order.
  const noFilterApplied =
    !search.trim() && !selectedSportId && locationTags.length === 0 && distanceKmFilter == null && priceRangeFilter == null;
  const venues =
    noFilterApplied && myCoords && filteredVenues
      ? [...filteredVenues]
          .map((v) => ({
            v,
            d: v.latitude != null && v.longitude != null ? distanceKm(myCoords.latitude, myCoords.longitude, v.latitude, v.longitude) : Infinity,
          }))
          .sort((a, b) => a.d - b.d)
          .map(({ v }) => v)
      : filteredVenues;

  const listPage = useIncrementalList(venues ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, search and filter pills inside the dark
          banner. Filters are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingBottom: 14, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => {
              // Venues is a bottom-tab root, so there's usually nothing to pop
              // to — fall back to the Home tab in that case.
              if (navigation.canGoBack()) navigation.goBack();
              else navigation.getParent()?.navigate("Home");
            }} />
          <BrandHeaderTitle title="Venues" subtitle="Find and book venues nearby" />
        </View>
        <View style={{ marginTop: 14 }}>
          <FieldInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search venues..."
            placeholderTextColor="rgba(255,255,255,0.6)"
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={brandHeaderSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.6)" style={{ marginRight: 10 }} />}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <BrandHeaderPill
            icon="location-outline"
            active={locationTags.length > 0}
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            onPress={() => setLocationOpen(true)}
          />
          <BrandHeaderPill
            label="Sports"
            trailingIcon="chevron-down"
            active={!!selectedSportId}
            onPress={() => {
              setDistanceOpen(false);
              setSportSheetOpen(true);
            }}
          />
          <BrandHeaderPill
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setDistanceOpen(true);
            }}
          />
          <BrandHeaderPill label="Price" trailingIcon="chevron-down" active={priceRangeFilter != null} onPress={() => setPriceOpen(true)} />
        </ScrollView>
      </BrandHeader>
      <View style={{ height: 16 }} />

      <SelectDistanceModal
        visible={distanceOpen}
        onClose={() => setDistanceOpen(false)}
        options={DISTANCE_OPTIONS_KM}
        selectedKm={distanceKmFilter}
        locationDenied={locationStatus === "denied"}
        onApply={(km) => {
          setDistanceKmFilter(km);
          setDistanceOpen(false);
        }}
      />

      <SelectLocationModal
        visible={locationOpen}
        onClose={() => setLocationOpen(false)}
        value={locationTags}
        onApply={(locs) => {
          setLocationTags(locs);
          setLocationOpen(false);
        }}
      />

      <SelectSportModal
        visible={sportSheetOpen}
        onClose={() => setSportSheetOpen(false)}
        sports={sports ?? []}
        selectedSportId={selectedSportId}
        onApply={(id) => {
          setSelectedSportId(id);
          setSportSheetOpen(false);
        }}
      />

      <SelectPriceModal
        visible={priceOpen}
        onClose={() => setPriceOpen(false)}
        options={PRICE_RANGES}
        selected={priceRangeFilter}
        onApply={(range) => {
          setPriceRangeFilter(range);
          setPriceOpen(false);
        }}
      />

      {isLoading ? (
        <View className="px-3.5 pt-1">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={listPage.visible}
          // Cards appear 10 at a time as the list is scrolled.
          onEndReached={listPage.loadMore}
          onEndReachedThreshold={0.6}
          ListFooterComponent={<ListLoadingFooter visible={listPage.hasMore} />}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 20, paddingTop: 4, gap: 8 }}
          refreshControl={
            <PullToRefresh refreshing={isRefetching} onRefresh={refetch} />
          }
          ListEmptyComponent={
            <Text className="text-muted text-center mt-10">
              {distanceKmFilter != null
                ? `No venues found within ${distanceKmFilter} km.`
                : priceRangeFilter != null
                  ? `No venues found in ${priceRangeFilter.label.toLowerCase()}.`
                  : "No venues found. Try a different search, location, or sport."}
            </Text>
          }
          renderItem={({ item, index }) => (
            <VenueListCard
              venue={item}
              index={index}
              distanceLabel={
                myCoords && item.latitude != null && item.longitude != null
                  ? formatDistanceKm(distanceKm(myCoords.latitude, myCoords.longitude, item.latitude, item.longitude))
                  : undefined
              }
              onPress={() => navigation.navigate("VenueDetail", { venueId: item.id })}
            />
          )}
        />
      )}
    </View>
  );
}
