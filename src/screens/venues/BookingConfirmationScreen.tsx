import { useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import { getSportIcon } from "../../lib/sportIcons";
import { BrandButton } from "../../components/BrandForm";
import { colors, cardShadow, heroShadow, primaryButtonShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import type { VenuesStackParamList } from "../../navigation/VenuesStackNavigator";
import { navigateIntoTab } from "../../navigation/RootNavigator";

type ConfirmRoute = RouteProp<VenuesStackParamList, "BookingConfirmation">;
type ConfirmNav = NativeStackNavigationProp<VenuesStackParamList, "BookingConfirmation">;

function formatDateFull(dateStr: string): string {
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-PK", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatTime(timeStr: string): string {
  const h = parseInt(timeStr.split(":")[0], 10);
  if (h === 0) return "12:00 AM";
  if (h < 12) return `${h}:00 AM`;
  if (h === 12) return "12:00 PM";
  return `${h - 12}:00 PM`;
}

function DetailRow({
  icon,
  label,
  value,
  divider = true,
}: {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  divider?: boolean;
}) {
  return (
    <View
      className="flex-row items-center py-3"
      style={{ gap: 12, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.border }}
    >
      <View
        className="items-center justify-center"
        style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}
      >
        <Ionicons name={icon} size={17} color={colors.primaryDark} />
      </View>
      <View className="flex-1">
        <Text className="text-muted text-xs">{label}</Text>
        <Text className="text-ink text-base font-bold mt-0.5">{value}</Text>
      </View>
    </View>
  );
}

export default function BookingConfirmationScreen() {
  const { params } = useRoute<ConfirmRoute>();
  const navigation = useNavigation<ConfirmNav>();
  const [copied, setCopied] = useState(false);

  const { bookingIds, venueName, courtName, date, slots, totalAmount } = params;
  const referenceCode = bookingIds[0]?.slice(0, 8).toUpperCase() ?? "";
  const sportIconInfo = getSportIcon(params.sportName ?? "");

  const goToMyBookings = () => {
    // Profile tab's own MyBookings screen — seeded so there's always a
    // root beneath it if this is the first time Profile is opened this
    // session (otherwise its back button has nothing to pop to).
    navigateIntoTab("Profile", "MyBookings");
  };

  const handleCopyReference = async () => {
    await Clipboard.setStringAsync(referenceCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const kv = (label: string, value: string, i: number) => (
    <View key={`${label}-${i}`} className="flex-row items-center justify-between" style={{ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
      <Text className="text-muted font-medium" style={{ fontSize: 12.5 }}>{label}</Text>
      <Text className="text-ink font-bold" style={{ fontSize: 12.5, textAlign: "right", flexShrink: 1, marginLeft: 12 }}>{value}</Text>
    </View>
  );

  // Brandbook "Booking confirmed": green check medallion, condensed title,
  // reference card, key/value details and the two buttons.
  return (
    <View className="flex-1 bg-app">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 60, paddingBottom: 40 }}>
        <View className="items-center">
          <View className="items-center justify-center" style={{ width: 104, height: 104, borderRadius: 52, backgroundColor: "rgba(21,128,61,0.2)" }}>
            <View className="items-center justify-center" style={{ width: 82, height: 82, borderRadius: 41, backgroundColor: "#15803D" }}>
              <Ionicons name="checkmark" size={42} color="#FFFFFF" />
            </View>
          </View>
          <Text className="text-ink text-center" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 36, lineHeight: 34, textTransform: "uppercase", marginTop: 16, paddingTop: 4 }}>
            Booking{"\n"}Confirmed!
          </Text>
        </View>

        <Pressable onPress={handleCopyReference} className="items-center bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, paddingVertical: 16, marginTop: 20 }}>
          <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3 }}>BOOKING REFERENCE</Text>
          <View className="flex-row items-center" style={{ gap: 8, marginTop: 6 }}>
            <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 30, letterSpacing: 1 }}>
              {referenceCode}
              {bookingIds.length > 1 ? ` +${bookingIds.length - 1}` : ""}
            </Text>
            <Ionicons name={copied ? "checkmark" : "copy-outline"} size={16} color={colors.muted} />
          </View>
        </Pressable>

        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden", marginTop: 12 }}>
          {kv("Venue", venueName, 0)}
          {kv("Court", courtName, 1)}
          {kv("Date", formatDateFull(date), 2)}
          {slots.map((sl, i) => kv(i === 0 ? "Time" : " ", `${formatTime(sl.startTime)} – ${formatTime(sl.endTime)}`, 3 + i))}
          {kv("Total", `Rs ${totalAmount.toLocaleString()}`, 3 + slots.length)}
          {kv("Payment", "Pay at venue", 4 + slots.length)}
        </View>

        <BrandButton label="View My Bookings" icon="document-text-outline" onPress={goToMyBookings} style={{ marginTop: 16 }} />
        <BrandButton label="Back to Venues" kind="out" onPress={() => navigation.popToTop()} style={{ marginTop: 10 }} />
      </ScrollView>
    </View>
  );
}
