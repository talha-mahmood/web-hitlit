import { View, Text, FlatList, Pressable, Alert } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandAvatar, brandGroupedRow } from "../../components/BrandForm";
import { BrandPill } from "../../components/HomeWideCards";
import Image from "../../components/images/OptimizedImage";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useBlockedUsers, useUnblockUser } from "../../hooks/useModeration";
import { useAuthStore } from "../../store/authStore";
import { colors } from "../../constants/theme";
import type { BlockedUser } from "../../lib/api/moderation";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { SkeletonCardRows } from "../../components/Skeleton";

type Nav = NativeStackNavigationProp<ProfileStackParamList, "BlockedUsers">;

export default function BlockedUsersScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: blocked, isLoading } = useBlockedUsers(userId);
  const unblockUser = useUnblockUser(userId);

  const handleUnblock = (user: BlockedUser) => {
    Alert.alert(`Unblock ${user.profiles?.full_name ?? "this user"}?`, "You'll see their messages again in chat.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Unblock",
        onPress: () =>
          unblockUser.mutate(user.blocked_id, {
            onError: (err) =>
              Alert.alert("Error", getFriendlyErrorMessage(err, "Could not unblock user.")),
          }),
      },
    ]);
  };

  return (
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Blocked Users" />
        </View>
      </BrandHeader>

      {isLoading ? (
        <View className="p-4">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={blocked ?? []}
          keyExtractor={(u) => u.blocked_id}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 16, flexGrow: 1 }}
          renderItem={({ item, index }) => {
            const name = item.profiles?.full_name ?? "Player";
            return (
              <View style={brandGroupedRow(index, blocked?.length ?? 0)}>
                <Pressable onPress={() => navigation.navigate("PlayerProfile", { userId: item.blocked_id })}>
                  <BrandAvatar name={name} uri={item.profiles?.avatar} />
                </Pressable>
                <Text className="flex-1 text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>{name}</Text>
                <Pressable onPress={() => handleUnblock(item)}>
                  <BrandPill label="Unblock" kind="soft" />
                </Pressable>
              </View>
            );
          }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center px-6">
              <Text className="text-muted text-sm text-center">You haven't blocked anyone.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}
