import { useState } from "react";
import { Modal, View, Text, Pressable, ScrollView, Alert } from "react-native";
import SheetKeyboardAvoidingView from "./SheetKeyboardAvoidingView";
import { SunsetBackdrop } from "./GradientFill";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow } from "../constants/theme";
import { useVenues } from "../hooks/useVenues";
import { getFriendlyErrorMessage } from "../lib/friendlyError";
import { reverseGeocodeViaNominatim } from "../lib/locationPicker";
import VenueSearchField from "./VenueSearchField";
import LocationMapPicker from "./LocationMapPicker";

export type LocationChoiceResult =
  | { kind: "venue"; venueId: string; label: string }
  | { kind: "manual"; name: string; lat: number | null; lng: number | null };

// Entry popup for the "Location" field — lets the host pick either one of
// the app's own venues, or drop a manual map pin. Reused both from the
// Create Tournament form and later from a "Set Location" edit entry point.
export default function LocationChoiceModal({
  visible,
  onClose,
  sportId,
  onConfirm,
}: {
  visible: boolean;
  onClose: () => void;
  sportId: string | null;
  onConfirm: (result: LocationChoiceResult) => void;
}) {
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<"choose" | "venue" | "manual">("choose");
  const { data: venues, isLoading: venuesLoading } = useVenues({ sportId: sportId ?? undefined });
  const [venueId, setVenueId] = useState<string | null>(null);
  const [confirmingLocation, setConfirmingLocation] = useState(false);
  const [manualName, setManualName] = useState<string | null>(null);
  const [manualLat, setManualLat] = useState<number | null>(null);
  const [manualLng, setManualLng] = useState<number | null>(null);

  const reset = () => {
    setMode("choose");
    setVenueId(null);
    setManualName(null);
    setManualLat(null);
    setManualLng(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleConfirmMapLocation = async (lat: number, lng: number) => {
    setConfirmingLocation(true);
    try {
      const label = await reverseGeocodeViaNominatim(lat, lng);
      setManualName(label);
      setManualLat(lat);
      setManualLng(lng);
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not look up an address for this location."));
    } finally {
      setConfirmingLocation(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={handleClose}>
      {/* "padding" on both platforms: the wrapper keeps its full-screen
          frame and only pads its bottom, so its keyboard math is stable.
          Android's "height" mode resized the wrapper itself, which changed
          the very frame it measures against — when the sheet's content
          height changed (collapsing the map on "Use This Location") it kept
          re-measuring and the sheet jumped up and down continuously. */}
      <SheetKeyboardAvoidingView style={{ flex: 1 }}>
      <View className="flex-1 bg-black/40 justify-end">
        <View
          className="rounded-t-3xl"
          style={{
            backgroundColor: colors.surface,
            paddingBottom: 20 + insets.bottom,
            maxHeight: "85%",
            ...heroShadow,
            shadowOffset: { width: 0, height: -6 },
          }}
        >
          <View className="items-center pt-2.5 pb-1">
            <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
          </View>

          <View className="flex-row items-center justify-between px-5 pt-3 pb-4">
            <Text className="font-extrabold" style={{ color: colors.ink, fontSize: 20 }}>
              {mode === "choose" ? "Location" : mode === "venue" ? "App's Venue" : "Manual Location"}
            </Text>
            <Pressable
              onPress={mode === "choose" ? handleClose : () => setMode("choose")}
              className="items-center justify-center rounded-full"
              style={{ width: 34, height: 34, backgroundColor: colors.surfaceOverlay }}
              hitSlop={6}
            >
              <Ionicons name={mode === "choose" ? "close" : "chevron-back"} size={18} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}
            bounces={false}
            keyboardShouldPersistTaps="handled"
          >
            {mode === "choose" && (
              <View style={{ gap: 12 }}>
                <Pressable
                  onPress={() => setMode("manual")}
                  className="flex-row items-center rounded-2xl px-4 py-4"
                  style={{ gap: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  <View
                    className="items-center justify-center rounded-full"
                    style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
                  >
                    <Ionicons name="map-outline" size={19} color={colors.primaryDark} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-bold text-sm" style={{ color: colors.ink }}>
                      Manual Location
                    </Text>
                    <Text className="text-xs mt-0.5" style={{ color: colors.muted }}>
                      Drop a pin or search any place
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>

                <Pressable
                  onPress={() => setMode("venue")}
                  className="flex-row items-center rounded-2xl px-4 py-4"
                  style={{ gap: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface }}
                >
                  <View
                    className="items-center justify-center rounded-full"
                    style={{ width: 40, height: 40, backgroundColor: colors.primaryLight }}
                  >
                    <Ionicons name="list-outline" size={19} color={colors.primaryDark} />
                  </View>
                  <View className="flex-1">
                    <Text className="font-bold text-sm" style={{ color: colors.ink }}>
                      App's Venue
                    </Text>
                    <Text className="text-xs mt-0.5" style={{ color: colors.muted }}>
                      Choose from venues already in the app
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                </Pressable>
              </View>
            )}

            {mode === "venue" && (
              <View style={{ gap: 12 }}>
                <VenueSearchField
                  venues={venues}
                  loading={venuesLoading}
                  selectedVenueId={venueId}
                  onSelect={(id) => setVenueId(id || null)}
                />
                <Pressable
                  disabled={!venueId}
                  onPress={() => {
                    if (!venueId) return;
                    const venue = venues?.find((v) => v.id === venueId);
                    onConfirm({ kind: "venue", venueId, label: venue ? `${venue.name}${venue.city ? `, ${venue.city}` : ""}` : "Venue selected" });
                    handleClose();
                  }}
                  className="items-center justify-center rounded-2xl py-3.5"
                  style={{ backgroundColor: venueId ? colors.primary : colors.border }}
                >
                  {venueId ? <SunsetBackdrop radius={16} /> : null}
                  <Text className="font-bold text-sm text-jazba-white">Confirm Venue</Text>
                </Pressable>
              </View>
            )}

            {mode === "manual" && (
              <View style={{ gap: 12 }}>
                <LocationMapPicker
                  onConfirm={handleConfirmMapLocation}
                  confirming={confirmingLocation}
                  selectedLabel={manualName}
                />
                <Pressable
                  disabled={!manualName}
                  onPress={() => {
                    if (!manualName) return;
                    onConfirm({ kind: "manual", name: manualName, lat: manualLat, lng: manualLng });
                    handleClose();
                  }}
                  className="items-center justify-center rounded-2xl py-3.5"
                  style={{ backgroundColor: manualName ? colors.primary : colors.border }}
                >
                  {manualName ? <SunsetBackdrop radius={16} /> : null}
                  <Text className="font-bold text-sm text-jazba-white">Confirm Location</Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
      </SheetKeyboardAvoidingView>
    </Modal>
  );
}
