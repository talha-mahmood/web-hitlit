import { useEffect, useRef, useState } from "react";
import { Modal, View, Text, Pressable, ScrollView, ActivityIndicator, Share, Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import * as Clipboard from "expo-clipboard";
import { colors } from "../../constants/theme";
import { BrandButton } from "../BrandForm";
import PlayerShareCard, { CARD_WIDTH } from "./PlayerShareCard";
import { buildPlayerShareCardData } from "../../lib/playerShare/playerShareData";
import type { PlayerPublicProfile, PlayerSportBreakdownEntry } from "../../lib/api/players";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";

// "Share Profile": previews the player's card, then shares it as a high-
// resolution image together with the permanent profile link and a short
// caption (or just the link). The card data is cached per player + sport,
// so re-opening is instant and repeat taps never stack duplicate shares.
const EXPORT_WIDTH = 1080;
// Never wait forever for a slow profile photo before allowing a share.
const PHOTO_WAIT_MS = 6000;

export default function PlayerShareModal({
  visible,
  onClose,
  userId,
  player,
  sportId,
  sportName,
  breakdown,
  isPrivateOwnProfile,
}: {
  visible: boolean;
  onClose: () => void;
  userId: string;
  player: PlayerPublicProfile;
  sportId: string | null;
  sportName: string | null;
  breakdown: PlayerSportBreakdownEntry[] | undefined;
  isPrivateOwnProfile?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const queryClient = useQueryClient();
  const cardRef = useRef<View>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<"image" | "link" | null>(null);
  const [photoReady, setPhotoReady] = useState(false);
  const [cardHeight, setCardHeight] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["playerShareCard", userId, sportId ?? null, player.fullName, player.avatar, player.jerseyNumber, player.city],
    queryFn: () => buildPlayerShareCardData({ queryClient, userId, player, sportId, sportName, breakdown }),
    enabled: visible,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!visible) {
      setNotice(null);
      return;
    }
    setPhotoReady(!data?.avatar);
    if (!data?.avatar) return;
    const t = setTimeout(() => setPhotoReady(true), PHOTO_WAIT_MS);
    return () => clearTimeout(t);
  }, [visible, data?.avatar]);

  const caption = data
    ? `Check out ${data.name}'s ${data.sportName ? `${data.sportName} ` : ""}player profile on HitLit`
    : "";

  const run = async (kind: "image" | "link", task: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(kind);
    setNotice(null);
    try {
      await task();
    } catch (err) {
      setNotice(getFriendlyErrorMessage(err, "Couldn't share the profile. Please try again."));
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  };

  const shareLink = () =>
    run("link", async () => {
      if (!data) return;
      await Share.share(Platform.OS === "ios" ? { message: caption, url: data.url } : { message: `${caption}\n${data.url}` });
    });

  const shareImage = () =>
    run("image", async () => {
      if (!data || !cardRef.current) return;
      const height = cardHeight > 0 ? Math.round((cardHeight * EXPORT_WIDTH) / CARD_WIDTH) : undefined;
      const uri = await captureRef(cardRef, {
        format: "png",
        quality: 1,
        result: "tmpfile",
        ...(height ? { width: EXPORT_WIDTH, height } : {}),
      });
      if (Platform.OS === "ios") {
        // iOS shares the image, link and caption together.
        await Share.share({ url: uri, message: `${caption}\n${data.url}` });
        return;
      }
      if (await Sharing.isAvailableAsync()) {
        // Android's image share can't carry text alongside the file, so the
        // caption + link go to the clipboard to paste with the image.
        await Clipboard.setStringAsync(`${caption}\n${data.url}`);
        setNotice("Profile link copied — paste it with the image.");
        await Sharing.shareAsync(uri, { mimeType: "image/png", dialogTitle: "Share Profile", UTI: "public.png" });
      } else {
        await Share.share({ message: `${caption}\n${data.url}` });
      }
    });

  const copyLink = async () => {
    if (!data) return;
    await Clipboard.setStringAsync(data.url);
    setNotice("Profile link copied.");
  };

  const scale = Math.min(1, (screenWidth - 32) / CARD_WIDTH);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View className="flex-1" style={{ backgroundColor: "rgba(0,0,0,0.82)", paddingTop: insets.top + 8 }}>
        <View className="flex-row items-center px-4" style={{ minHeight: 44 }}>
          <Text className="flex-1" style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 24, color: "#F4F3F0", textTransform: "uppercase" }}>
            Share Profile
          </Text>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: "rgba(255,255,255,0.12)", alignItems: "center", justifyContent: "center" }}
          >
            <Ionicons name="close" size={18} color="#F4F3F0" />
          </Pressable>
        </View>

        <ScrollView className="flex-1" contentContainerStyle={{ alignItems: "center", paddingVertical: 14 }} showsVerticalScrollIndicator={false}>
          {isLoading ? (
            <View style={{ paddingTop: 120, alignItems: "center" }}>
              <ActivityIndicator color={colors.blaze} size="large" />
              <Text style={{ color: "rgba(244,243,240,0.7)", marginTop: 12, fontSize: 13 }}>Preparing your card…</Text>
            </View>
          ) : error || !data ? (
            <View style={{ paddingTop: 100, alignItems: "center", paddingHorizontal: 32 }}>
              <Ionicons name="alert-circle-outline" size={34} color={colors.blaze} />
              <Text style={{ color: "#F4F3F0", marginTop: 10, fontSize: 14, textAlign: "center" }}>
                {getFriendlyErrorMessage(error, "Couldn't load this player's card.")}
              </Text>
              <BrandButton label="Retry" icon="refresh" small onPress={() => refetch()} style={{ marginTop: 14 }} />
            </View>
          ) : (
            <View style={{ width: CARD_WIDTH * scale, height: cardHeight ? cardHeight * scale : undefined }}>
              <View
                style={{ width: CARD_WIDTH, transform: [{ scale }], transformOrigin: "top left" }}
                onLayout={(e) => setCardHeight(e.nativeEvent.layout.height)}
              >
                <PlayerShareCard ref={cardRef} data={data} onReady={() => setPhotoReady(true)} />
              </View>
            </View>
          )}
        </ScrollView>

        {data ? (
          <View className="px-4" style={{ paddingBottom: insets.bottom + 14, paddingTop: 6, gap: 10 }}>
            {isPrivateOwnProfile ? (
              <Text style={{ color: colors.ember, fontSize: 12, textAlign: "center" }}>
                Your profile is private — people opening the link will only see your player ID. You can change this in Account Settings.
              </Text>
            ) : null}
            {notice ? (
              <Text style={{ color: "rgba(244,243,240,0.85)", fontSize: 12.5, textAlign: "center" }}>{notice}</Text>
            ) : null}
            <BrandButton
              label={photoReady ? "Share Image" : "Loading photo…"}
              icon="share-social"
              onPress={shareImage}
              loading={busy === "image"}
              disabled={!photoReady || busy !== null}
            />
            <View className="flex-row" style={{ gap: 10 }}>
              <Pressable
                onPress={shareLink}
                disabled={busy !== null}
                className="flex-1 flex-row items-center justify-center rounded-2xl"
                style={{ height: 46, gap: 6, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.22)", opacity: busy !== null ? 0.6 : 1 }}
              >
                {busy === "link" ? <ActivityIndicator color="#F4F3F0" size="small" /> : <Ionicons name="link" size={16} color="#F4F3F0" />}
                <Text className="font-bold" style={{ color: "#F4F3F0", fontSize: 14 }}>Share Link</Text>
              </Pressable>
              <Pressable
                onPress={copyLink}
                className="flex-1 flex-row items-center justify-center rounded-2xl"
                style={{ height: 46, gap: 6, borderWidth: 1.5, borderColor: "rgba(255,255,255,0.22)" }}
              >
                <Ionicons name="copy-outline" size={16} color="#F4F3F0" />
                <Text className="font-bold" style={{ color: "#F4F3F0", fontSize: 14 }}>Copy Link</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
