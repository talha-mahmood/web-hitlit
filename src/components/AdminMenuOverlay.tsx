import { Modal, View, Text, Pressable, ScrollView, Alert, Linking } from "react-native";
import BrandMark from "./BrandMark";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../constants/theme";
import LitText from "./LitText";

type MenuItem = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress?: () => void;
};

// Mirrors the venue-owner web dashboard's left sidebar, but as a full-screen
// mobile overlay (there's no room for a persistent sidebar on a phone) —
// opened via the hamburger icon in the dashboard header, closed via the same
// icon (now an X) or by tapping a nav item that navigates away.
export default function AdminMenuOverlay({
  visible,
  onClose,
  activeKey,
  items,
}: {
  visible: boolean;
  onClose: () => void;
  activeKey: string;
  items: MenuItem[];
}) {
  const insets = useSafeAreaInsets();

  const comingSoon = (label: string) => {
    onClose();
    Alert.alert(label, "This section is coming in a future update.");
  };

  // Brandbook side menu: white drawer over a dimmed screen — logo, menu
  // rows with soft Blaze icon squares (Sign Out in red), help link.
  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, flexDirection: "row" }}>
        <View className="bg-sheet" style={{ width: "80%", maxWidth: 340, paddingTop: insets.top + 14, paddingBottom: insets.bottom + 20 }}>
          <View className="flex-row items-center justify-between" style={{ paddingHorizontal: 18, marginBottom: 14 }}>
            <View className="flex-row items-center" style={{ gap: 7 }}>
              <BrandMark size={24} />
              <View className="flex-row" style={{ alignItems: "baseline" }}>
                <Text className="text-ink font-black" style={{ fontSize: 21 }}>Hit</Text>
                <LitText size={21} />
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close menu" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.surfaceRaised, alignItems: "center", justifyContent: "center" }}>
              <Ionicons name="close" size={16} color={colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={{ paddingHorizontal: 14 }}>
            {items.map((item, i) => {
              const active = item.key === activeKey;
              const danger = /sign ?out|log ?out/i.test(item.label);
              return (
                <Pressable
                  key={item.key}
                  onPress={() => (item.onPress ? item.onPress() : comingSoon(item.label))}
                  className="flex-row items-center"
                  style={{ gap: 12, paddingVertical: 12, paddingHorizontal: 2, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.border }}
                >
                  <View className="items-center justify-center" style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: danger ? "rgba(225,29,72,0.14)" : colors.primaryLight }}>
                    <Ionicons name={item.icon} size={17} color={danger ? "#F43F5E" : colors.primaryDark} />
                  </View>
                  <Text className="font-semibold" style={{ fontSize: 13.5, color: danger ? "#F43F5E" : active ? colors.primaryDark : colors.ink }}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => Linking.openURL("mailto:mahmoodhamza1261@gmail.com?subject=HitLit%20Support")}
              style={{ marginTop: 14, paddingHorizontal: 2 }}
            >
              <Text className="font-bold" style={{ fontSize: 12.5, color: colors.primaryDark }}>Need Help? Visit Help Center</Text>
            </Pressable>
          </ScrollView>
        </View>
        <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(5,5,10,0.62)" }} accessibilityLabel="Close menu" />
      </View>
    </Modal>
  );
}
