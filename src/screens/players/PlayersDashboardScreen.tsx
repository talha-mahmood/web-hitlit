import { View, Text } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandIconButton } from "../../components/BrandHeaderParts";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../constants/theme";
import Bouncy from "../../components/Bouncy";
import type { HomeStackParamList } from "../../navigation/HomeStackNavigator";
import PlayersDashboardContent from "./PlayersDashboardContent";

type Nav = NativeStackNavigationProp<HomeStackParamList, "PlayersDashboard">;

export default function PlayersDashboardScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-app">
      <BrandHeader
        className="flex-row items-center px-4 pb-4"
        style={{ paddingTop: insets.top + 16 }}
      >
        <BrandIconButton onPress={() => navigation.goBack()} />
        <Text className="text-ink flex-1 font-black" style={{ fontSize: 23 }}>Players Dashboard</Text>
      </BrandHeader>

      <PlayersDashboardContent
        onPressPlayer={(userId) => navigation.navigate("PlayerProfile", { userId })}
      />
    </View>
  );
}
