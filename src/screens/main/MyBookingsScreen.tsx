import PullToRefresh from "../../components/PullToRefresh";
import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import {
  View,
  Text,
  FlatList,
  Pressable,
  } from "react-native";
import { SunsetBackdrop } from "../../components/GradientFill";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useMyBookings } from "../../hooks/useBookings";
import { getSportImage } from "../../lib/sportImages";
import { getSportIcon } from "../../lib/sportIcons";
import { colors, cardShadow } from "../../constants/theme";
import type { BookingWithCourt } from "../../lib/api/bookings";
import { SkeletonCardRows } from "../../components/Skeleton";

function formatBookingDate(isoStr: string): string {
  return new Date(isoStr).toLocaleDateString("en-PK", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatBookingTime(startIso: string, endIso: string): string {
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", hour12: true };
  const start = new Date(startIso).toLocaleTimeString("en-PK", opts);
  const end = new Date(endIso).toLocaleTimeString("en-PK", opts);
  return `${start} – ${end}`;
}

function StatusBadge({ status }: { status: BookingWithCourt["status"] }) {
  const bg =
    status === "CONFIRMED" ? "rgba(21,128,61,0.15)" :
    status === "PENDING"   ? "#FEF9C3" :
    status === "CANCELLED" ? colors.dangerLight :
    status === "COMPLETED" ? "#E5EBFF" : colors.surfaceOverlay;
  const fg =
    status === "CONFIRMED" ? "#15803D" :
    status === "PENDING"   ? "#A16207" :
    status === "CANCELLED" ? colors.danger :
    status === "COMPLETED" ? "#2448D6" : colors.muted;
  const icon =
    status === "CONFIRMED" ? "checkmark-circle" :
    status === "PENDING"   ? "hourglass" :
    status === "CANCELLED" ? "close-circle" :
    status === "COMPLETED" ? "checkmark-done-circle" : "time-outline";
  const label =
    status === "CONFIRMED" ? "Confirmed" :
    status === "PENDING"   ? "Pending" :
    status === "CANCELLED" ? "Cancelled" :
    status === "COMPLETED" ? "Completed" : "Expired";

  return (
    <View className="flex-row items-center" style={{ backgroundColor: bg, gap: 4, height: 22, paddingHorizontal: 8, borderRadius: 7 }}>
      <Text className="" style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", color: fg }}>{label}</Text>
    </View>
  );
}

function BookingCard({ booking }: { booking: BookingWithCourt }) {
  // Brandbook booking card: venue + status, court / date-time rows, then
  // payment note and the condensed amount.
  return (
    <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14, marginBottom: 10 }}>
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <Text className="text-ink font-bold flex-1" style={{ fontSize: 14 }} numberOfLines={1}>
          {booking.court?.venues?.name ?? "—"}
        </Text>
        <StatusBadge status={booking.status} />
      </View>
      <View className="flex-row items-center" style={{ gap: 5, marginTop: 6 }}>
        <Ionicons name="location-outline" size={12} color={colors.muted} />
        <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>
          {booking.court?.name}
          {booking.court?.sports?.name ? ` · ${booking.court.sports.name}` : ""}
          {booking.court?.venues?.city ? ` · ${booking.court.venues.city}` : ""}
        </Text>
      </View>
      <View className="flex-row items-center" style={{ gap: 5, marginTop: 3 }}>
        <Ionicons name="calendar-outline" size={12} color={colors.muted} />
        <Text className="text-muted" style={{ fontSize: 11.5 }}>{formatBookingDate(booking.start_time)} ·</Text>
        <Ionicons name="time-outline" size={12} color={colors.muted} />
        <Text className="text-muted flex-1" style={{ fontSize: 11.5 }} numberOfLines={1}>{formatBookingTime(booking.start_time, booking.end_time)}</Text>
      </View>
      <View className="flex-row items-center" style={{ marginTop: 10, gap: 5 }}>
        <Ionicons name="card-outline" size={12} color={colors.muted} />
        <Text className="text-muted flex-1" style={{ fontSize: 11.5 }}>
          {booking.payment_status === "unpaid" && (booking.status === "CONFIRMED" || booking.status === "PENDING") ? "Pay at venue" : booking.payment_status === "unpaid" ? "Unpaid" : "Paid"}
        </Text>
        <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 19 }}>Rs {booking.total_amount.toLocaleString()}</Text>
      </View>
    </View>
  );
}

export default function MyBookingsScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");

  const { data: bookings = [], isLoading, refetch, isRefetching } = useMyBookings();

  const now = new Date();
  const upcoming = bookings.filter(
    (b) => new Date(b.start_time) > now && b.status !== "CANCELLED" && b.status !== "EXPIRED"
  );
  const past = bookings.filter(
    (b) => new Date(b.start_time) <= now || b.status === "CANCELLED" || b.status === "EXPIRED"
  );
  const list = tab === "upcoming" ? upcoming : past;

  return (
    <View className="flex-1 bg-app">
      {/* Hero header */}
      <BrandHeader
        style={{ backgroundColor: colors.primaryLight, paddingTop: insets.top + 16, paddingBottom: 20, overflow: "hidden", position: "relative" }}
      >
        <MaterialCommunityIcons
          name="stadium-variant"
          size={150}
          color={colors.primaryDark}
          style={{ position: "absolute", right: -20, top: -10, opacity: 0.16 }}
        />
        <View className="px-4 flex-row items-center">
          <BrandIconButton onPress={() => navigation.goBack()} />
          <View className="flex-1">
            <Text className="text-ink font-black" style={{ fontSize: 23 }} numberOfLines={1}>
              My Bookings
            </Text>
            <Text className="text-muted text-sm mt-0.5">View and manage bookings</Text>
          </View>
        </View>
      </BrandHeader>

      {/* Tabs */}
      <View className="mx-4 mt-4 mb-3 flex-row" style={{ gap: 10 }}>
        {(["upcoming", "past"] as const).map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              className="flex-1 flex-row items-center justify-center rounded-full py-3"
              style={{
                gap: 6,
                backgroundColor: active ? colors.primary : colors.surface,
                borderWidth: active ? 0 : 1,
                borderColor: colors.border,
                ...(active ? cardShadow : null),
              }}
            >
              {active ? <SunsetBackdrop radius={999} /> : null}
              <Ionicons
                name={t === "upcoming" ? "calendar-outline" : "time-outline"}
                size={16}
                color={active ? "white" : colors.muted}
              />
              <Text className={`font-bold text-sm ${active ? "text-jazba-white" : "text-muted"}`}>
                {t === "upcoming" ? `Upcoming (${upcoming.length})` : `Past (${past.length})`}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <View className="px-4 pt-3">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={list}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, flexGrow: 1 }}
          refreshControl={
            <PullToRefresh
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center pt-16">
              <Ionicons name="calendar-outline" size={52} color={colors.border} />
              <Text className="text-ink font-semibold text-base mt-4">
                No {tab} bookings
              </Text>
              <Text className="text-muted text-sm text-center mt-1 px-8">
                {tab === "upcoming"
                  ? "Book a court from the Venues tab."
                  : "Your completed and cancelled bookings will appear here."}
              </Text>
            </View>
          }
          renderItem={({ item }) => <BookingCard booking={item} />}
        />
      )}
    </View>
  );
}
