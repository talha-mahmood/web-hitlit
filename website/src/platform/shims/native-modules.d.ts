// Native-only packages that the app's *original* (overridden on web) files
// import. The website never runs those files — vite.config.ts swaps in
// src/platform/overrides/* — but tsc still follows the app's relative import
// graph into some of them, so they need to type-check.
declare module "@react-native-community/netinfo" {
  type NetInfoState = { isConnected: boolean | null; isInternetReachable: boolean | null };
  const NetInfo: {
    addEventListener(listener: (state: NetInfoState) => void): () => void;
    fetch(): Promise<NetInfoState>;
  };
  export default NetInfo;
}

declare module "expo-apple-authentication" {
  export type AppleAuthenticationCredential = {
    identityToken: string | null;
    fullName: { givenName: string | null; familyName: string | null } | null;
  };
  export const AppleAuthenticationScope: { FULL_NAME: number; EMAIL: number };
  export function signInAsync(options: unknown): Promise<AppleAuthenticationCredential>;
}

declare module "expo-image-picker" {
  export type ImagePickerAsset = {
    uri: string;
    width: number;
    height: number;
    mimeType?: string | null;
    fileName?: string | null;
    fileSize?: number | null;
  };
  export const UIImagePickerPreferredAssetRepresentationMode: { Compatible: string; Current: string; Automatic: string };
  export function requestMediaLibraryPermissionsAsync(): Promise<{ granted: boolean }>;
  export function launchImageLibraryAsync(options: unknown): Promise<{ canceled: boolean; assets: ImagePickerAsset[] }>;
}
declare module "expo-image-manipulator";
declare module "expo-sharing";
declare module "expo-file-system";
declare module "expo-print";
declare module "expo" {
  export function requireOptionalNativeModule<T>(name: string): T | null;
}
declare module "expo-location" {
  export type LocationGeocodedAddress = { name: string | null; district: string | null; city: string | null; region: string | null };
  type Position = { coords: { latitude: number; longitude: number } };
  type Permission = { status: string; canAskAgain: boolean };
  export const Accuracy: { Balanced: number };
  export function requestForegroundPermissionsAsync(): Promise<Permission>;
  export function getForegroundPermissionsAsync(): Promise<Permission>;
  export function getCurrentPositionAsync(options?: unknown): Promise<Position>;
  export function getLastKnownPositionAsync(options?: unknown): Promise<Position | null>;
  export function reverseGeocodeAsync(point: { latitude: number; longitude: number }): Promise<LocationGeocodedAddress[]>;
}
declare module "expo-notifications";
declare module "expo-constants";
declare module "expo-linear-gradient";
declare module "expo-clipboard";
declare module "expo-audio";
declare module "@react-native-google-signin/google-signin";
declare module "react-native-reanimated";
declare module "react-native-url-polyfill/auto";
declare module "nativewind";
declare module "qrcode/lib/core/qrcode" {
  export function create(text: string, opts: { errorCorrectionLevel: "L" | "M" | "Q" | "H" }): { modules: { size: number; data: Uint8Array } };
}
