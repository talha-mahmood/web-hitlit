import type { ReactNode } from "react";
import { View, Text, Pressable } from "react-native";
import type { ImagePickerAsset } from "expo-image-picker";
import { Ionicons } from "@expo/vector-icons";
import Image from "./images/OptimizedImage";
import { colors, cardShadow } from "../constants/theme";
import { BrandLabel } from "./BrandForm";
import { pickImages, uploadImage } from "../lib/upload";

// Optional custom image on a Create form (team/club/camp/game/tournament/
// event) — same card the full Create Game screen already uses. The picked
// file stays local until the entity exists (its storage bucket's RLS checks
// the owner via that row), then `uploadCreatedImage` uploads it. With no
// pick, the entity keeps icon_url = null and the auto-generated visual
// (the `preview` passed here) is what everyone sees. The picked photo is
// the entity's cover (banner on its detail page); its icon stays the
// auto-generated one.
export default function CreateImagePickerCard({
  asset,
  onChange,
  preview,
  title,
  required = false,
}: {
  asset: ImagePickerAsset | null;
  onChange: (asset: ImagePickerAsset | null) => void;
  preview: ReactNode;
  title: string;
  // Team covers are compulsory; everything else stays optional.
  required?: boolean;
}) {
  const pick = async () => {
    const assets = await pickImages();
    if (assets[0]) onChange(assets[0]);
  };

  // Brandbook "Cover image" field: caps label, then a card with the
  // preview tile (picked photo, or the generated visual) wearing a Blaze
  // camera badge, a condensed-caps title and a soft Blaze action pill.
  // Empty = dashed Blaze outline (an invitation); filled = solid border.
  return (
    <View>
      <BrandLabel required={required}>Cover image</BrandLabel>
      <Pressable
        onPress={pick}
        accessibilityRole="button"
        accessibilityLabel={asset ? "Change cover image" : "Upload cover image"}
        className="flex-row items-center bg-surface"
        style={{
          ...cardShadow,
          borderRadius: 18,
          padding: 12,
          gap: 14,
          borderWidth: 1.5,
          borderStyle: asset ? "solid" : "dashed",
          borderColor: asset ? colors.border : colors.primary,
        }}
      >
        <View style={{ width: 64, height: 64 }}>
          <View style={{ width: 64, height: 64, borderRadius: 16, overflow: "hidden" }}>
            {asset ? (
              <Image source={{ uri: asset.uri }} style={{ width: 64, height: 64 }} resizeMode="cover" />
            ) : (
              preview
            )}
          </View>
          <View
            className="items-center justify-center"
            style={{
              position: "absolute",
              right: -6,
              bottom: -6,
              width: 26,
              height: 26,
              borderRadius: 13,
              backgroundColor: colors.primary,
              borderWidth: 2,
              borderColor: colors.surface,
            }}
          >
            <Ionicons name={asset ? "checkmark" : "camera"} size={13} color={colors.onPrimary} />
          </View>
        </View>

        <View className="flex-1" style={{ minWidth: 0 }}>
          <Text
            className="text-ink"
            style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 19, letterSpacing: 0.4, textTransform: "uppercase" }}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={2}>
            {asset
              ? "Shown at the top of the detail page"
              : required
                ? "Required · shown at the top of the detail page"
                : "Optional · shown at the top of the detail page"}
          </Text>
          <View className="flex-row items-center" style={{ gap: 8, marginTop: 8 }}>
            <View
              className="flex-row items-center"
              style={{ height: 28, paddingHorizontal: 10, borderRadius: 10, gap: 5, backgroundColor: colors.primaryLight }}
            >
              <Ionicons name={asset ? "swap-horizontal" : "cloud-upload-outline"} size={13} color={colors.primaryDark} />
              <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13.5, letterSpacing: 0.8, textTransform: "uppercase", color: colors.primaryDark }}>
                {asset ? "Change" : "Upload"}
              </Text>
            </View>
            {asset ? (
              <Pressable
                onPress={() => onChange(null)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Remove image"
                className="flex-row items-center"
                style={{ height: 28, paddingHorizontal: 10, borderRadius: 10, gap: 5, backgroundColor: colors.surfaceOverlay }}
              >
                <Ionicons name="trash-outline" size={13} color={colors.muted} />
                <Text style={{ fontFamily: "BarlowCondensed-ExtraBoldItalic", fontSize: 13.5, letterSpacing: 0.8, textTransform: "uppercase", color: colors.muted }}>
                  Remove
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

// Uploads the picked image into `bucket/<entityId>/…` and returns its URL.
export async function uploadCreatedImage(asset: ImagePickerAsset, bucket: string, entityId: string): Promise<string> {
  const { publicUrl } = await uploadImage(asset, { bucket, pathPrefix: entityId });
  return publicUrl;
}
