import PullToRefresh from "../../components/PullToRefresh";
import { View, Text, FlatList, ScrollView, Pressable, Alert } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandHeaderTitle, BrandIconButton, brandHeaderSearchStyle } from "../../components/BrandHeaderParts";
import { BrandGameTile } from "../../components/BrandSportVisual";
import { BrandPill } from "../../components/HomeWideCards";
import GeneratedEntityVisual from "../../components/GeneratedEntityVisual";
import Animated, { FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useState, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useEvents, useJoinEvent, useLeaveEvent } from "../../hooks/useEvents";
import { isEventLive, hasEventEnded } from "../../lib/api/events";
import { useDeviceLocation } from "../../hooks/useDeviceLocation";
import { distanceKm } from "../../lib/distance";
import FieldInput from "../../components/FieldInput";
import SelectDistanceModal from "../../components/SelectDistanceModal";
import SelectLocationModal from "../../components/SelectLocationModal";
import EventJoinRequestModal from "../../components/EventJoinRequestModal";
import Bouncy from "../../components/Bouncy";
import AvatarStack from "../../components/AvatarStack";
import { colors, cardShadow, primaryButtonShadow, LIST_CARD_MIN_HEIGHT } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import { SkeletonCardRows } from "../../components/Skeleton";
import type { CommunityStackParamList } from "../../navigation/CommunityStackNavigator";
import type { EventListItem } from "../../lib/api/events";
import { useAuthStore } from "../../store/authStore";
import { useProfileStore } from "../../store/profileStore";
import { matchesLocationQuery } from "../../lib/locationFilter";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { useIncrementalList } from "../../hooks/useIncrementalList";
import ListLoadingFooter from "../../components/ListLoadingFooter";

type Nav = NativeStackNavigationProp<CommunityStackParamList, "ExploreEvents">;

function EventCard({
  event,
  onPress,
  onJoinPress,
  onCancelRequestPress,
  currentUserId,
  myGender,
  index,
}: {
  event: EventListItem;
  onPress: () => void;
  onJoinPress: () => void;
  // Withdraws the user's own pending join request.
  onCancelRequestPress: () => void;
  currentUserId?: string;
  myGender?: string | null;
  index: number;
}) {
  const active = event.event_members.filter((m) => m.status === "ACTIVE");
  // Owner-closed via "Block New Join Requests" on the event's own page.
  const isClosedToJoins = event.join_requests_blocked;
  const isMyEvent = event.event_owner_id === currentUserId;
  // An event owner auto-joins their own event as captain, so hasJoined
  // already covers them too — no separate "My Event" badge needed.
  const hasJoined = event.event_members.some((m) => m.user_id === currentUserId && m.status === "ACTIVE");
  const hasRequested = event.event_members.some((m) => m.user_id === currentUserId && m.status === "PENDING");
  // A Male Only/Female Only event can't be joined by someone who doesn't
  // match — enforced server-side too (event_members RLS), this just keeps
  // the CTA from offering something that would be rejected.
  const isGenderRestricted =
    event.gender !== "mixed" && (!myGender || myGender !== event.gender) && !hasJoined && !hasRequested;
  // The name/location/members rows keep clear of the icon disc on the right.
  const rightGutter = { paddingRight: 92 };

  return (
    <Animated.View entering={FadeInDown.duration(400).delay(Math.min(index, 8) * 60)}>
      <Bouncy
        onPress={onPress}
        style={{ ...cardShadow, backgroundColor: colors.surface, borderRadius: 18 }}
        scaleTo={0.98}
      >
        {/* Brandbook list card: tile · condensed name · type/place line ·
            status pill. */}
        <View className="border border-border bg-surface flex-row" style={{ borderRadius: 18, padding: 12, gap: 12, alignItems: "center" }}>
          <BrandGameTile id={event.id} sport={event.event_type} imageUrl={event.icon_url} size={60} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text className="text-ink font-black" style={{ fontSize: 17 }} numberOfLines={1}>
              {event.name}
            </Text>
            <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
              {event.event_type}{event.location ? ` · ${event.location}` : ""} · {active.length} member{active.length !== 1 ? "s" : ""}
            </Text>
            <View className="flex-row" style={{ marginTop: 8 }}>
              {hasEventEnded(event.event_date, event.end_date, event.end_time) ? (
                <BrandPill label="Ended" kind="mute" />
              ) : isClosedToJoins && !hasJoined ? (
                <BrandPill label="Closed" kind="mute" />
              ) : !isMyEvent && isGenderRestricted ? (
                <BrandPill label={event.gender === "male" ? "Male Only" : "Female Only"} kind="mute" />
              ) : (
                hasRequested && !hasJoined && !isMyEvent ? (
                  <View className="flex-row" style={{ gap: 6 }}>
                    <BrandPill label="Requested" kind="mute" />
                    <Bouncy onPress={onCancelRequestPress} scaleTo={0.94}>
                      <BrandPill label="Cancel" kind="line" />
                    </Bouncy>
                  </View>
                ) : (
                  <Bouncy onPress={hasJoined || isMyEvent ? undefined : onJoinPress} scaleTo={0.94}>
                    {hasJoined || isMyEvent ? (
                      <BrandPill label="Joined" kind="soft" />
                    ) : (
                      <BrandPill label="Join" kind="pri" />
                    )}
                  </Bouncy>
                )
              )}
            </View>
          </View>
        </View>
      </Bouncy>
    </Animated.View>
  );
}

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
  const [joinTargetEvent, setJoinTargetEvent] = useState<EventListItem | null>(null);
  const joinEvent = useJoinEvent();
  const leaveEvent = useLeaveEvent();
  const handleCancelRequest = (event: EventListItem) => {
    if (!userId) return;
    Alert.alert("Cancel Request", `Withdraw your request to join "${event.name}"?`, [
      { text: "Keep Request", style: "cancel" },
      {
        text: "Withdraw",
        style: "destructive",
        onPress: () =>
          leaveEvent.mutate(
            { eventId: event.id, userId },
            { onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not withdraw. Try again.")) }
          ),
      },
    ]);
  };
  const handleSubmitJoinRequest = (location: string) => {
    if (!userId || !joinTargetEvent) return;
    joinEvent.mutate(
      { eventId: joinTargetEvent.id, userId, location },
      {
        onSuccess: () => setJoinTargetEvent(null),
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not send request.")),
      }
    );
  };

  const listPage = useIncrementalList(events ?? []);

  return (
    <View className="flex-1 bg-app">
      {/* Brandbook header: title, Host, search and filter pills inside the
          dark banner. Search, hosting and filtering are unchanged. */}
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingBottom: 14, paddingHorizontal: 16 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          {navigation.canGoBack() && <BrandIconButton onPress={() => navigation.goBack()} />}
          <BrandHeaderTitle title="Events" subtitle="Find and join events nearby" />
          <BrandHeaderPill active icon="add" label="Host" onPress={() => navigation.navigate("HostEvent")} />
        </View>
        <View style={{ marginTop: 14 }}>
          <FieldInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search events..."
            placeholderTextColor="rgba(255,255,255,0.6)"
            autoCapitalize="none"
            autoCorrect={false}
            containerStyle={brandHeaderSearchStyle}
            style={{ fontSize: 14 }}
            left={<Ionicons name="search-outline" size={18} color="rgba(255,255,255,0.6)" style={{ marginRight: 10 }} />}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 14, marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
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
              <BrandHeaderPill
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
          <BrandHeaderPill
            icon="location-outline"
            active={locationTags.length > 0}
            label={locationTags.length === 0 ? "Location" : locationTags.length === 1 ? locationTags[0] : `${locationTags.length} locations`}
            onPress={() => setLocationOpen(true)}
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
            <EventCard
              event={item}
              currentUserId={userId}
              myGender={myGender}
              index={index}
              onPress={() => navigation.navigate("EventDetail", { eventId: item.id })}
              onJoinPress={() => setJoinTargetEvent(item)}
              onCancelRequestPress={() => handleCancelRequest(item)}
            />
          )}
        />
      )}

      <EventJoinRequestModal
        visible={!!joinTargetEvent}
        onClose={() => setJoinTargetEvent(null)}
        onSubmit={handleSubmitJoinRequest}
        submitting={joinEvent.isPending}
        title="Request to Join"
        subtitle="The event host will see this and can approve or reject your request."
      />
    </View>
  );
}
