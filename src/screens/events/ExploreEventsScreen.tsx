import PullToRefresh from "../../components/PullToRefresh";
import { EventListingCard, useEventCardActions } from "../../components/ListingCards";
import { useEntryFees } from "../../hooks/useEntryFees";
import { View, Text, FlatList, ScrollView, Pressable } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, listSearchStyle } from "../../components/BrandHeaderParts";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState, useEffect, useMemo } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useEvents } from "../../hooks/useEvents";
import { isEventLive, hasEventEnded } from "../../lib/api/events";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm, sortNearestFirst } from "../../lib/distance";
import FieldInput from "../../components/FieldInput";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import Bouncy from "../../components/Bouncy";
import AvatarStack from "../../components/AvatarStack";
import { colors } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";
import type { CommunityStackParamList } from "../../navigation/CommunityStackNavigator";
import type { EventListItem } from "../../lib/api/events";
import { useAuthStore } from "../../store/authStore";
import { useProfileStore } from "../../store/profileStore";
import { matchesLocationQuery } from "../../lib/locationFilter";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<CommunityStackParamList, "ExploreEvents">;

export default function ExploreEventsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const userId = useAuthStore((s) => s.session?.user.id);
  const myGender = useProfileStore((s) => s.profile?.gender);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationTags, setLocationTags] = useState<string[]>([]);
  // "All" / "Upcoming" / "Live" / "Completed" / "My Events" pills, and the
  // Distance dropdown beside it — same row (and same mutually-exclusive
  // single-select pattern) as the Explore Tournaments list.
  const [listFilter, setListFilter] = useState<"all" | "upcoming" | "live" | "completed" | "mine">("all");
  const myOnly = listFilter === "mine";
  const upcomingOnlyFilter = listFilter === "upcoming";
  const liveOnlyFilter = listFilter === "live";
  const completedOnlyFilter = listFilter === "completed";
  const DISTANCE_OPTIONS_KM = [5, 10, 20, 30] as const;
  const [distanceKmFilter, setDistanceKmFilter] = useState<number | null>(null);
  const [distanceOpen, setDistanceOpen] = useState(false);
  const { coords: myCoords, status: locationStatus, requestLocation } = useDeviceLocation();

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const { data: eventsData, isLoading, isRefetching, refetch } = useEvents({ search: debouncedSearch || undefined });
  const locationFiltered = locationTags.length > 0
    ? (eventsData ?? []).filter((e) => matchesLocationQuery([e.location], locationTags))
    : eventsData;
  const myScoped = myOnly
    ? (locationFiltered ?? []).filter(
        (e) => e.event_owner_id === userId || e.event_members.some((m) => m.user_id === userId && m.status === "ACTIVE")
      )
    : upcomingOnlyFilter
      ? (locationFiltered ?? []).filter(
          (e) =>
            !hasEventEnded(e.event_date, e.end_date, e.end_time) &&
            !isEventLive(e.event_date, e.start_time, e.end_date, e.end_time)
        )
      : liveOnlyFilter
        ? (locationFiltered ?? []).filter((e) => isEventLive(e.event_date, e.start_time, e.end_date, e.end_time))
        : completedOnlyFilter
          ? (locationFiltered ?? []).filter((e) => hasEventEnded(e.event_date, e.end_date, e.end_time))
          : locationFiltered;
  // Events don't carry their own coordinates (just a typed-in location
  // label), so "near me" is measured from the event owner's own registered
  // location instead — the closest real coordinates available today.
  const events =
    distanceKmFilter != null && myCoords
      ? (myScoped ?? []).filter((e) => {
          const lat = e.profiles?.latitude;
          const lng = e.profiles?.longitude;
          if (lat == null || lng == null) return false;
          return distanceKm(myCoords.latitude, myCoords.longitude, lat, lng) <= distanceKmFilter;
        })
      : myScoped;

  // Join-request modal is a single shared instance (not one per card) —
  // this tracks which event (if any) it's currently open for.
  // Join / withdraw-request actions behind each card's buttons (shared with
  // Home's near-you rows — ListingCards.tsx).
  const eventActions = useEventCardActions();

  // Nearest first (same rule as Home's near-you rows — see sortNearestFirst).
  const nearestEvents = useMemo(
    () => sortNearestFirst(events ?? [], myCoords, (e) => ({ lat: e.profiles?.latitude, lng: e.profiles?.longitude })),
    [events, myCoords]
  );
  const listPage = useIncrementalList(nearestEvents);
  const { data: entryFees } = useEntryFees((events ?? []).map((e) => e.id));

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, Host, search and filter pills inside the
          dark banner. Search, hosting and filtering are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 8, paddingBottom: 11, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          {navigation.canGoBack() && <BrandIconButton onPress={() => navigation.goBack()} />}
          <BrandHeaderTitle title="Events" subtitle="Find and join events nearby" />
          <BrandHeaderPill active icon="add" label="Host" onPress={() => navigation.navigate("HostEvent")} />
        </View>
      </BrandHeader>
      {/* Search and filters sit on the page, right under the header. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 2 }}>
        <View style={{ marginTop: 10 }}>
          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search events..."
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={listSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color={colors.muted} style={{ marginRight: 10 }} />}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          {(
            [
              { key: "all", label: "All" },
              { key: "upcoming", label: "Upcoming" },
              { key: "live", label: "Live" },
              { key: "completed", label: "Completed" },
              { key: "mine", label: "My Events" },
            ] as const
          ).map((p) => {
            const active = listFilter === p.key;
            return (
              <BrandHeaderPill tone="light"
                key={p.key}
                label={p.label}
                active={active}
                onPress={() => {
                  setDistanceOpen(false);
                  setListFilter(active && p.key !== "all" ? "all" : p.key);
                }}
              />
            );
          })}
        </ScrollView>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
          <BrandHeaderPill tone="light"
            icon="location-outline"
            active={locationTags.length > 0}
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            onPress={() => setLocationOpen(true)}
          />
          <BrandHeaderPill tone="light"
            label={distanceKmFilter != null ? `${distanceKmFilter} km` : "Distance"}
            trailingIcon="chevron-down"
            active={distanceKmFilter != null}
            onPress={() => {
              if (locationStatus !== "granted") requestLocation();
              setDistanceOpen(true);
            }}
          />
        </ScrollView>
      </View>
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
          refreshControl={<PullToRefresh refreshing={isRefetching} onRefresh={refetch} />}
          ListEmptyComponent={
            debouncedSearch || locationTags.length > 0 || listFilter !== "all" || distanceKmFilter != null ? (
              <View className="items-center mt-16" style={{ gap: 12 }}>
                <Ionicons name="search-outline" size={48} color={colors.border} />
                <Text className="text-ink font-black" style={{ fontSize: 19 }}>No events found</Text>
                <Text className="text-muted text-sm text-center px-8">
                  {debouncedSearch && locationTags.length > 0
                    ? `No events match "${debouncedSearch}" near "${locationTags.join(", ")}".`
                    : locationTags.length > 0
                      ? `No events found near "${locationTags.join(", ")}".`
                      : debouncedSearch
                        ? `No events match "${debouncedSearch}". Try a different name or event type.`
                        : myOnly
                          ? "You haven't hosted any events yet."
                          : upcomingOnlyFilter
                            ? "No upcoming events right now."
                            : liveOnlyFilter
                              ? "No events are live right now."
                              : completedOnlyFilter
                                ? "No completed events yet."
                                : `No events found within ${distanceKmFilter} km.`}
                </Text>
              </View>
            ) : (
              <View className="items-center mt-16" style={{ gap: 12 }}>
                <Ionicons name="calendar-outline" size={48} color={colors.border} />
                <Text className="text-ink font-black" style={{ fontSize: 19 }}>No events yet</Text>
                <Text className="text-muted text-sm text-center px-8">
                  Host an event to bring players together near you!
                </Text>
                <Pressable onPress={() => navigation.navigate("HostEvent")}>
                  <GradientFill className="rounded-xl px-6 py-3 mt-2">
                    <Text className="text-jazba-white font-semibold">Host an Event</Text>
                  </GradientFill>
                </Pressable>
              </View>
            )
          }
          renderItem={({ item, index }) => (
            <EventListingCard
              event={item}
              currentUserId={userId}
              myGender={myGender}
              individualFee={entryFees?.get(item.id)}
              index={index}
              onPress={() => navigation.navigate("EventDetail", { eventId: item.id })}
              onJoinPress={() => eventActions.join(item)}
              onCancelRequestPress={() => eventActions.cancelRequest(item)}
            />
          )}
        />
      )}

    </View>
  );
}
