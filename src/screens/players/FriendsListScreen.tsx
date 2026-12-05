import { View, Text, Pressable, FlatList } from "react-native";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandAvatar, brandGroupedRow } from "../../components/BrandForm";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "../../store/authStore";
import { useFriendsList } from "../../hooks/useFriends";
import { colors } from "../../constants/theme";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import { SkeletonCardRows } from "../../components/Skeleton";
import type { Friend } from "../../lib/api/friends";

type Nav = NativeStackNavigationProp<ProfileStackParamList, "FriendsList">;

function FriendRow({ friend, onPress, onChat, rowStyle }: { friend: Friend; onPress: () => void; onChat: () => void; rowStyle: object }) {
  return (
    <Pressable onPress={onPress} style={rowStyle}>
      <BrandAvatar name={friend.fullName} uri={friend.avatar} />
      <View className="flex-1">
        <Text className="text-ink font-bold" style={{ fontSize: 13.5 }} numberOfLines={1}>
          {friend.fullName ?? "Player"}
        </Text>
        <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
          {friend.userCode ? `Friend · ID ${friend.userCode}` : "Friend"}
        </Text>
      </View>
      <Pressable
        onPress={onChat}
        hitSlop={8}
        accessibilityLabel="Message"
        className="items-center justify-center"
        style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primaryLight }}
      >
        <Ionicons name="chatbox-outline" size={16} color={colors.primaryDark} />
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
    <View className="flex-1 bg-app">
      <BrandHeader style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 18, marginBottom: 20 }}>
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Friends" subtitle={`${friends?.length ?? 0} friend${(friends?.length ?? 0) === 1 ? "" : "s"}`} />
        </View>
      </BrandHeader>

      {isLoading ? (
        <View className="px-5">
          <SkeletonCardRows />
        </View>
      ) : (
        <FlatList
          data={friends ?? []}
          keyExtractor={(item) => item.friendshipId}
          contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}
          renderItem={({ item, index }) => (
            <FriendRow
              friend={item}
              rowStyle={brandGroupedRow(index, friends?.length ?? 0)}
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
              <Text className="text-ink font-black" style={{ fontSize: 19 }}>No friends yet</Text>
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
