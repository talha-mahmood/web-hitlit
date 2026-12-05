import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton, BrandNote } from "../../components/BrandForm";
import { BrandPill } from "../../components/HomeWideCards";
import { OnPrimaryContext } from "../../lib/fontPolyfill";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useBookedSlots } from "../../hooks/useBookings";
import { useCourtPriceRules } from "../../hooks/useVenues";
import { getSportIcon } from "../../lib/sportIcons";
import { colors, cardShadow } from "../../constants/theme";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import type { VenuesStackParamList } from "../../navigation/VenuesStackNavigator";
import {
  toLocalDateStr,
  getNext14Days,
  generateFullDaySlots,
  isSlotBooked,
  isSlotPast,
  resolveSlotPrice,
  type Slot,
} from "../../lib/slots";

type SlotPickerRoute = RouteProp<VenuesStackParamList, "SlotPicker">;
type SlotPickerNav = NativeStackNavigationProp<VenuesStackParamList, "SlotPicker">;

export default function SlotPickerScreen() {
  const { params } = useRoute<SlotPickerRoute>();
  const navigation = useNavigation<SlotPickerNav>();
  const insets = useSafeAreaInsets();

  const days = getNext14Days();
  const todayStr = toLocalDateStr(new Date());

  const [selectedDate, setSelectedDate] = useState(days[0]);
  const [selectedSlots, setSelectedSlots] = useState<Slot[]>([]);

  const slots = generateFullDaySlots();
  const { data: bookedSlots = [], isLoading } = useBookedSlots(params.courtId, selectedDate);
  const { data: priceRules = [] } = useCourtPriceRules(params.courtId);

  const slotPrice = (slot: Slot) => resolveSlotPrice(slot, params.pricePerHour, priceRules);
  const allPrices = slots.map(slotPrice);
  const minPrice = allPrices.length ? Math.min(...allPrices) : params.pricePerHour;
  const maxPrice = allPrices.length ? Math.max(...allPrices) : params.pricePerHour;
  // Kept sorted by start time regardless of tap order, so the summary and
  // the checkout screen always list slots chronologically.
  const sortedSelectedSlots = [...selectedSlots].sort((a, b) => a.start.localeCompare(b.start));
  const totalPrice = selectedSlots.reduce((sum, s) => sum + slotPrice(s), 0);

  const toggleSlot = (slot: Slot) => {
    setSelectedSlots((prev) =>
      prev.some((s) => s.start === slot.start)
        ? prev.filter((s) => s.start !== slot.start)
        : [...prev, slot]
    );
  };

  const handleDateChange = (date: string) => {
    setSelectedDate(date);
    setSelectedSlots([]);
  };

  const sportIconInfo = getSportIcon(params.sportName ?? "");

  const goToCheckout = () => {
    if (selectedSlots.length === 0) return;
    navigation.navigate("BookingCheckout", {
      courtId: params.courtId,
      courtName: params.courtName,
      venueName: params.venueName,
      date: selectedDate,
      slots: sortedSelectedSlots.map((s) => ({
        startTime: s.start,
        endTime: s.end,
        price: slotPrice(s),
      })),
      forGameId: params.forGameId,
      sportName: params.sportName,
    });
  };

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Select Slot" subtitle={`${params.venueName} · ${params.courtName}`} />
        </View>
      </BrandHeader>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 40 }}>
        {/* Venue / court card */}
        <View className="flex-row items-center bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, gap: 12 }}>
          <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
            <Ionicons name="location-outline" size={17} color={colors.primaryDark} />
          </View>
          <View className="flex-1">
            <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{params.venueName}</Text>
            <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
              {params.courtName}{params.sportName ? ` · ${params.sportName}` : ""} · {minPrice === maxPrice ? "" : "from "}Rs {minPrice.toLocaleString()}/hr
            </Text>
          </View>
        </View>

        {/* Date tiles */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12, marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}>
          {days.map((day) => {
            const isSelected = day === selectedDate;
            const d = new Date(day + "T12:00:00");
            const dayLabel = d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
            return (
              <OnPrimaryContext.Provider key={day} value={isSelected}>
                <Pressable
                  onPress={() => handleDateChange(day)}
                  className="items-center justify-center"
                  style={{
                    width: 54,
                    height: 66,
                    borderRadius: 14,
                    backgroundColor: isSelected ? colors.primary : colors.surface,
                    borderWidth: isSelected ? 0 : 1,
                    borderColor: colors.border,
                    ...(isSelected ? { shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 9, shadowOffset: { width: 0, height: 6 }, elevation: 5 } : cardShadow),
                  }}
                >
                  {isSelected ? <SunsetBackdrop radius={14} /> : null}
                  <Text className="font-bold" style={{ fontSize: 10, letterSpacing: 0.8, color: isSelected ? colors.onPrimary : day === todayStr ? colors.primaryDark : colors.muted }}>{dayLabel}</Text>
                  <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, marginTop: 1, color: isSelected ? colors.onPrimary : colors.ink }}>{d.getDate()}</Text>
                </Pressable>
              </OnPrimaryContext.Provider>
            );
          })}
        </ScrollView>

        <View className="flex-row items-center" style={{ gap: 7, marginTop: 22, marginBottom: 12 }}>
          <Ionicons name="time-outline" size={17} color={colors.primaryDark} />
          <Text className="text-ink font-black" style={{ fontSize: 18.5 }}>Available time slots</Text>
        </View>

        {isLoading ? (
          <View className="items-center mt-8">
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <View className="flex-row flex-wrap" style={{ gap: 8 }}>
            {slots
              .filter((slot) => !isSlotPast(slot, selectedDate))
              .map((slot) => {
                const booked = isSlotBooked(slot, selectedDate, bookedSlots);
                const isSelected = selectedSlots.some((s) => s.start === slot.start);
                const price = slotPrice(slot);
                const [startLabel] = slot.label.split(" – ");
                const m = /^(\S+)\s*(AM|PM)?$/i.exec(startLabel.trim());
                const timeMain = m ? m[1] : startLabel;
                const ampm = m?.[2] ?? "";
                return (
                  <OnPrimaryContext.Provider key={slot.start} value={isSelected}>
                    <Pressable
                      disabled={booked}
                      onPress={() => toggleSlot(slot)}
                      className="items-center justify-center"
                      style={{
                        width: "31.8%",
                        height: 46,
                        borderRadius: 12,
                        backgroundColor: booked ? colors.surfaceRaised : isSelected ? colors.primary : colors.surface,
                        borderWidth: booked || isSelected ? 0 : 1,
                        borderColor: colors.border,
                      }}
                    >
                      {isSelected && !booked ? <SunsetBackdrop radius={12} /> : null}
                      <Text
                        style={{
                          fontFamily: "BarlowCondensed-ExtraBoldItalic",
                          fontSize: 17,
                          color: booked ? colors.muted : isSelected ? colors.onPrimary : colors.ink,
                          textDecorationLine: booked ? "line-through" : "none",
                        }}
                      >
                        {timeMain}
                      </Text>
                      <Text style={{ fontSize: 9.5, color: booked ? colors.muted : isSelected ? colors.onPrimary : colors.muted }}>
                        {booked ? "Booked" : `${ampm}${ampm ? " · " : ""}Rs ${price.toLocaleString()}`}
                      </Text>
                    </Pressable>
                  </OnPrimaryContext.Provider>
                );
              })}
          </View>
        )}

        {/* Legend */}
        <View className="flex-row items-center" style={{ gap: 14, marginTop: 12 }}>
          {[
            { label: "Available", bg: colors.surface, border: true },
            { label: "Selected", bg: colors.primary },
            { label: "Booked", bg: colors.surfaceRaised },
          ].map((l) => (
            <View key={l.label} className="flex-row items-center" style={{ gap: 6 }}>
              <View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: l.bg, borderWidth: l.border ? 1 : 0, borderColor: colors.border }} />
              <Text className="text-muted" style={{ fontSize: 11.5 }}>{l.label}</Text>
            </View>
          ))}
        </View>

        {selectedSlots.length > 0 && (
          <View className="flex-row items-center bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14, marginTop: 16, gap: 10 }}>
            <View className="flex-1">
              <Text className="text-muted" style={{ fontSize: 11.5 }} numberOfLines={2}>
                {new Date(selectedDate + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })} ·{" "}
                {sortedSelectedSlots.map((sl) => sl.label.split(" – ")[0]).join(", ")}
              </Text>
              <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, marginTop: 2 }}>Rs {totalPrice.toLocaleString()}</Text>
            </View>
            <BrandPill label={`${sortedSelectedSlots.length} slot${sortedSelectedSlots.length !== 1 ? "s" : ""}`} kind="soft" />
          </View>
        )}

        <BrandButton
          label="Continue to Checkout"
          icon="arrow-forward"
          kind={selectedSlots.length > 0 ? "pri" : "mute"}
          disabled={selectedSlots.length === 0}
          onPress={goToCheckout}
          style={{ marginTop: 14 }}
        />
        {selectedSlots.length === 0 && (
          <BrandNote tone="blue" style={{ marginTop: 10 }}>Select a time slot to continue</BrandNote>
        )}
      </ScrollView>
    </View>
  );
}

const primaryShadow = {
  shadowColor: colors.primary,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.25,
  shadowRadius: 8,
  elevation: 3,
} as const;
