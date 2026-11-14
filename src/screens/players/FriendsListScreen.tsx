import { View, Text, Pressable, FlatList } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import OptimizedAvatar from "../../components/images/OptimizedAvatar";
import { useAuthStore } from "../../store/authStore";
import { useFriendsList } from "../../hooks/useFriends";
import { colors, cardShadow } from "../../constants/theme";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import { SkeletonCardRows } from "../../components/Skeleton";
import type { Friend } from "../../lib/api/friends";

type Nav = NativeStackNavigationProp<ProfileStackParamList, "FriendsList">;

function FriendRow({ friend, onPress, onChat }: { friend: Friend; onPress: () => void; onChat: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center bg-surface rounded-2xl px-4 py-3 mb-3"
      style={{ gap: 12, ...cardShadow }}
    >
      <OptimizedAvatar uri={friend.avatar} size={48} />
      <View className="flex-1">
        <Text className="text-ink font-bold text-base" numberOfLines={1}>
          {friend.fullName ?? "Player"}
        </Text>
        {friend.userCode ? (
          <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
            ID: {friend.userCode}
          </Text>
        ) : null}
      </View>
      <Pressable
        onPress={onChat}
        hitSlop={8}
        className="items-center justify-center rounded-full bg-primary-light"
        style={{ width: 38, height: 38 }}
      >
        <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.primaryDark} />
      </Pressable>
    </Pressable>
  );
}

export default function FriendsListScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.session?.user.id);
  const { data: friends, isLoading } = useFriendsList(userId);

  return (
    <View className="flex-1 bg-app" style={{ paddingTop: insets.top + 12 }}>
      <View className="flex-row items-center px-6 mb-6" style={{ minHeight: 44 }}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} className="mr-3">
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <Text className="text-2xl font-bold text-ink">Friends</Text>
      </View>

      {isLoading ? (
        <View className="px-5">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={friends ?? []}
          keyExtractor={(item) => item.friendshipId}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}
          renderItem={({ item }) => (
            <FriendRow
              friend={item}
              onPress={() => navigation.navigate("PlayerProfile", { userId: item.userId })}
              onChat={() =>
                navigation.navigate("DirectChat", {
                  friendshipId: item.friendshipId,
                  otherUserId: item.userId,
                  otherUserName: item.fullName ?? undefined,
                })
              }
            />
          )}
          ListEmptyComponent={
            <View className="items-center mt-16" style={{ gap: 12 }}>
              <Ionicons name="people-outline" size={48} color={colors.border} />
              <Text className="text-ink font-semibold text-base">No friends yet</Text>
              <Text className="text-muted text-sm text-center px-8">
                Send a friend request from a player's profile to get started.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
