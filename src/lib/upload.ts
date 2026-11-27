import * as ImagePicker from "expo-image-picker";
import { Alert } from "react-native";
import { ImageUploadError, uploadOptimizedImage, validateImageForUpload } from "../services/images/imageUpload";

// Every image picker in the app goes through here: the device's native
// gallery opens with no crop/rotate screen, and each picked image is checked
// (5 MB max, real JPEG/PNG/WebP) before it's handed back. Uploading always
// goes through uploadOptimizedImage (WebP conversion) below.

export async function pickImages(opts: {
  allowsMultipleSelection?: boolean;
} = {}): Promise<ImagePicker.ImagePickerAsset[]> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    Alert.alert("Permission needed", "Allow photo library access to upload images.");
    return [];
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    // No crop/edit screen — the picked image is used as is.
    allowsEditing: false,
    allowsMultipleSelection: opts.allowsMultipleSelection ?? false,
    // iOS: hand back a JPEG instead of HEIC, so iPhone photos pass the
    // JPEG/PNG/WebP check and convert to WebP like everywhere else.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    quality: 1,
  });
  if (result.canceled) return [];

  const accepted: ImagePicker.ImagePickerAsset[] = [];
  const problems: string[] = [];
  for (const asset of result.assets) {
    try {
      await validateImageForUpload({ uri: asset.uri, mimeType: asset.mimeType, fileSize: asset.fileSize });
      accepted.push(asset);
    } catch (err) {
      problems.push(err instanceof ImageUploadError ? err.message : "Could not read this image.");
    }
  }
  if (problems.length > 0) {
    const unique = [...new Set(problems)];
    Alert.alert(
      result.assets.length > 1 ? `${problems.length} image${problems.length === 1 ? "" : "s"} skipped` : "Image not added",
      unique.join("\n"),
    );
  }
  return accepted;
}

export async function uploadImage(
  asset: ImagePicker.ImagePickerAsset,
  opts: { bucket: string; pathPrefix: string }
): Promise<{ publicUrl: string; path: string }> {
  const uploaded = await uploadOptimizedImage({
    uri: asset.uri,
    mimeType: asset.mimeType,
    fileSize: asset.fileSize,
    width: asset.width,
    height: asset.height,
    bucket: opts.bucket,
    folder: opts.pathPrefix,
  });
  return { publicUrl: uploaded.publicUrl, path: uploaded.path };
}
