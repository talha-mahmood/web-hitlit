import { View, Text, Pressable, ActivityIndicator, Alert, ScrollView } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton, BrandNote } from "../../components/BrandForm";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useCreateBooking } from "../../hooks/useBookings";
import { useLinkGameBooking } from "../../hooks/useGames";
import { supabase } from "../../lib/supabase";
import { useAuthStore } from "../../store/authStore";
import { getSportIcon } from "../../lib/sportIcons";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import GradientFill from "../../components/GradientFill";
import type { VenuesStackParamList } from "../../navigation/VenuesStackNavigator";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

type CheckoutRoute = RouteProp<VenuesStackParamList, "BookingCheckout">;
type CheckoutNav = NativeStackNavigationProp<VenuesStackParamList, "BookingCheckout">;

function formatDateFull(dateStr: string): string {
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-PK", {
    weekday: "long",
    year: "numeric",
    month: "long",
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

type RowProps = {
  icon: React.ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
  divider?: boolean;
};

function SummaryRow({ icon, label, value, divider = true }: RowProps) {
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

export default function BookingCheckoutScreen() {
  const { params } = useRoute<CheckoutRoute>();
  const navigation = useNavigation<CheckoutNav>();
  const session = useAuthStore((s) => s.session);
  const createBooking = useCreateBooking();
  const linkGameBooking = useLinkGameBooking();
  const insets = useSafeAreaInsets();

  const { courtId, courtName, venueName, date, slots, forGameId } = params;
  const totalAmount = slots.reduce((sum, s) => sum + s.price, 0);
  const sortedSlots = [...slots].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const sportIconInfo = getSportIcon(params.sportName ?? "");

  const handleConfirm = async () => {
    if (!session?.user.id) return;
    try {
      const bookings = await createBooking.mutateAsync({
        courtId,
        userId: session.user.id,
        date,
        slots,
        gameId: forGameId,
      });

      // Launched from a team-based game/tournament's "Book Venue" button —
      // link the booking back to that game and return straight to its
      // details (tournaments go to the Tournament Hub, regular games to
      // GameDetail) instead of the normal standalone confirmation screen.
      if (forGameId) {
        await linkGameBooking.mutateAsync({ gameId: forGameId, bookingId: bookings[0].id });
        const { data: gameRow } = await supabase.from("games").select("game_type").eq("id", forGameId).single();
        const isTournamentGame = gameRow?.game_type === "TOURNAMENT";
        Alert.alert("Venue Booked", `Your venue has been booked for this ${isTournamentGame ? "tournament" : "game"}.`, [
          {
            text: "OK",
            onPress: () =>
              isTournamentGame
                ? navigation.navigate("TournamentMatches", { gameId: forGameId })
                : navigation.navigate("GameDetail", { gameId: forGameId }),
          },
        ]);
        return;
      }

      navigation.replace("BookingConfirmation", {
        bookingIds: bookings.map((b) => b.id),
        venueName,
        courtName,
        date,
        slots: sortedSlots.map((s) => ({ startTime: s.startTime, endTime: s.endTime })),
        totalAmount: bookings.reduce((sum, b) => sum + b.total_amount, 0),
        sportName: params.sportName,
      });
    } catch (err) {
      Alert.alert(
        "Booking Failed",
        getFriendlyErrorMessage(err, "Could not complete your booking. Please try again.")
      );
    }
  };

  const kv = (label: string, value: string, i: number) => (
    <View key={label} className="flex-row items-center justify-between" style={{ paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}>
      <Text className="text-muted font-medium" style={{ fontSize: 12.5 }}>{label}</Text>
      <Text className="text-ink font-bold" style={{ fontSize: 12.5, textAlign: "right", flexShrink: 1, marginLeft: 12 }}>{value}</Text>
    </View>
  );

  // Brandbook "Confirm booking": summary heading + note, key/value card,
  // total card, Pay at Venue option and the Confirm button.
  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Confirm Booking" subtitle="Review your booking details" />
        </View>
      </BrandHeader>

      <ScrollView className="flex-1" contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 40 }}>
        <Text className="text-ink font-black" style={{ fontSize: 18.5, marginBottom: 12 }}>Booking Summary</Text>
        <BrandNote tone="blue">Please review your booking details before confirming</BrandNote>

        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden" }}>
          {kv("Venue", venueName, 0)}
          {kv("Court", courtName, 1)}
          {kv("Date", formatDateFull(date), 2)}
          {sortedSlots.map((sl, i) => kv(i === 0 ? `Time${sortedSlots.length > 1 ? ` (${sortedSlots.length} slots)` : ""}` : " ", `${formatTime(sl.startTime)} – ${formatTime(sl.endTime)} · Rs ${sl.price.toLocaleString()}`, 3 + i))}
        </View>

        <View className="flex-row items-center justify-between bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 14, marginTop: 12 }}>
          <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3 }}>TOTAL AMOUNT</Text>
          <Text className="text-ink" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 28 }}>Rs {totalAmount.toLocaleString()}</Text>
        </View>

        <View className="flex-row items-center bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, marginTop: 12, gap: 12 }}>
          <View className="items-center justify-center" style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: colors.primaryLight }}>
            <Ionicons name="card-outline" size={17} color={colors.primaryDark} />
          </View>
          <View className="flex-1">
            <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>Pay at Venue</Text>
            <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }}>Cash on arrival · Online payment coming soon</Text>
          </View>
          <Ionicons name="checkmark-circle" size={18} color={colors.muted} />
        </View>

        <BrandButton
          label="Confirm Booking"
          icon="checkmark"
          onPress={handleConfirm}
          loading={createBooking.isPending}
          style={{ marginTop: 16 }}
        />
      </ScrollView>
    </View>
  );
}
