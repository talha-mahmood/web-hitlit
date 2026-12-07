import { useState } from "react";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import BrandMark from "../../components/BrandMark";
import { View, Text, Pressable, Alert, Platform, Modal, ScrollView } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import type { Session } from "@supabase/supabase-js";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { pickGoogleAccount, completeGoogleSignIn } from "../../lib/googleAuth";
import { signInWithApple } from "../../lib/appleAuth";
import GoogleIcon from "../../components/GoogleIcon";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import TermsContent from "../../components/TermsContent";
import { colors, heroShadow } from "../../constants/theme";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import SplashScreen from "../SplashScreen";
import LitText from "../../components/LitText";
import { useLoginIntentStore, type LoginIntent } from "../../store/loginIntentStore";

// The terms/EULA are reachable here (for App Store guideline 1.2's "EULA
// available during the registration process") but NOT gated on a checkbox —
// the app has no signed-in identity yet at this point, so it can't tell
// whether the person about to sign in has already accepted before. The
// actual required, recorded acceptance happens immediately after sign-in on
// AcceptTermsScreen, which — unlike here — knows the profile and only shows
// itself to someone who hasn't accepted yet.
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const [isSigningIn, setIsSigningIn] = useState(false);
  // While the native account picker itself is up — just disables the
  // button (same as before), no splash yet since there's nothing loading.
  const [isGooglePickerOpen, setIsGooglePickerOpen] = useState(false);
  // Once an account is actually picked — now the real loading step (token
  // exchange, Supabase session), so this one takes the whole screen over
  // with the app's splash instead of a spinner on the card. Apple's button
  // keeps its existing dim-while-busy treatment, unchanged.
  const [isGoogleSigningIn, setIsGoogleSigningIn] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  // "Login as User" (default) / "Login as Venue Owner" — remembered across
  // the sign-in round-trip; RootNavigator routes a not-yet-approved owner
  // to the venue request flow.
  const [loginAs, setLoginAs] = useState<LoginIntent>("user");
  const setIntent = useLoginIntentStore((s) => s.setIntent);
  const anySigningIn = isSigningIn || isGooglePickerOpen || isGoogleSigningIn;

  const handleSignIn = async (signIn: () => Promise<Session | null>) => {
    setIntent(loginAs);
    setIsSigningIn(true);
    try {
      await signIn();
      // On success, RootNavigator's session listener takes it from here —
      // a brand-new account lands on AcceptTermsScreen then
      // CompleteDetailsScreen (no phone/gender yet), a returning account
      // that already accepted goes straight into the app.
    } catch (err) {
      Alert.alert(
        "Sign-in failed",
        getFriendlyErrorMessage(err, "Something went wrong. Please try again.")
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIntent(loginAs);
    setIsGooglePickerOpen(true);
    try {
      // The native account picker shows itself (and blocks here) regardless
      // of what's rendered underneath — stay on the normal card through
      // this step, same as before. Only once an account is actually picked
      // does the rest (token exchange, Supabase session) take over the
      // screen with the splash.
      const picked = await pickGoogleAccount();
      if (!picked) return; // user dismissed the picker — stay on the card
      setIsGoogleSigningIn(true);
      await completeGoogleSignIn(picked.idToken);
    } catch (err) {
      Alert.alert(
        "Sign-in failed",
        getFriendlyErrorMessage(err, "Something went wrong. Please try again.")
      );
    } finally {
      setIsGooglePickerOpen(false);
      setIsGoogleSigningIn(false);
    }
  };

  if (isGoogleSigningIn) {
    return <SplashScreen />;
  }

  return (
    <View className="flex-1" style={{ backgroundColor: colors.obsidian }}>
      <StatusBar style="light" />
      {/* Brand floodlight: a Blaze glow behind the mark. */}
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(255,90,31,0.45)", "rgba(255,90,31,0.08)", "rgba(255,90,31,0)"]}
        locations={[0, 0.45, 0.8]}
        start={{ x: 0.5, y: 0.1 }}
        end={{ x: 0.5, y: 0.75 }}
        style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <View className="flex-1 items-center justify-center px-6">
        <View className="items-center" style={{ marginBottom: 28 }}>
          <BrandMark size={92} />
          <View style={{ flexDirection: "row", alignItems: "baseline", marginTop: 10 }}>
            <Text style={{ color: colors.chalk, fontSize: 60, fontWeight: "900" }}>Hit</Text>
            <LitText size={60} />
          </View>
          <Text style={{ color: "#A6A6BC", fontSize: 16, fontWeight: "800", marginTop: 2 }}>Play hard. Light it up.</Text>
        </View>
        <View
          className="w-full items-center rounded-3xl px-6 py-8"
          style={{
            backgroundColor: colors.surface,
            // A denser border + a deeper, tighter shadow than the app's usual
            // cardShadow — gives the sign-in card a raised, 3D look against
            // the now-white page instead of just floating on green.
            borderWidth: 1.5,
            borderColor: "rgba(255, 255, 255, 0.10)",
            shadowColor: "#000",
            shadowOffset: { width: 0, height: 14 },
            shadowOpacity: 0.28,
            shadowRadius: 22,
            elevation: 14,
          }}
        >
          {/* Login as User (default, the main path) / Login as Venue Owner. */}
          <View className="w-full flex-row" style={{ gap: 8, marginBottom: 22 }}>
            {([
              { key: "user" as const, label: "Login as User", icon: "person" as const },
              { key: "owner" as const, label: "Login as Venue Owner", icon: "business" as const },
            ]).map((tab) => {
              const selected = loginAs === tab.key;
              const isUser = tab.key === "user";
              return (
                <Pressable
                  key={tab.key}
                  onPress={() => setLoginAs(tab.key)}
                  disabled={anySigningIn}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  className="items-center justify-center flex-row rounded-xl"
                  style={{
                    // The user tab is the main path — wider and bolder.
                    flex: isUser ? 1.15 : 1,
                    minHeight: isUser ? 46 : 42,
                    alignSelf: "center",
                    paddingHorizontal: 8,
                    gap: 5,
                    overflow: "hidden",
                    borderWidth: selected ? 0 : 1.5,
                    borderColor: colors.border,
                  }}
                >
                  {selected ? <SunsetBackdrop radius={12} /> : null}
                  <Ionicons name={tab.icon} size={isUser ? 16 : 14} color={selected ? colors.onPrimary : colors.muted} />
                  <Text
                    numberOfLines={2}
                    className="text-center"
                    style={{ fontSize: isUser ? 13.5 : 12, fontWeight: selected || isUser ? "800" : "600", color: selected ? colors.onPrimary : colors.muted, flexShrink: 1 }}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text className="text-xl font-extrabold text-ink text-center">
            {loginAs === "owner" ? "List your venue on HitLit" : "Welcome to HitLit"}
          </Text>
          <Text className="text-muted text-center mt-1.5 text-sm px-2">
            {loginAs === "owner"
              ? "Sign in, add your venue's details and send it for approval."
              : "Find players, book courts, and get in the game."}
          </Text>

          <Pressable
            onPress={handleGoogleSignIn}
            disabled={anySigningIn}
            className="w-full active:opacity-90"
            style={{ opacity: anySigningIn ? 0.5 : 1 }}
          >
            <GradientFill className="flex-row items-center justify-center gap-3 rounded-2xl py-3.5 mt-8">
              <View className="bg-surface rounded-full items-center justify-center" style={{ width: 26, height: 26 }}>
                <GoogleIcon size={16} />
              </View>
              <Text className="text-jazba-white font-semibold text-base">Continue with Google</Text>
            </GradientFill>
          </Pressable>

          {Platform.OS === "ios" && (
            <View
              pointerEvents={anySigningIn ? "none" : "auto"}
              style={{ width: "100%", opacity: anySigningIn ? 0.5 : 1 }}
            >
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={16}
                style={{ width: "100%", height: 50, marginTop: 12 }}
                onPress={() => handleSignIn(signInWithApple)}
              />
            </View>
          )}

          <Pressable onPress={() => setTermsOpen(true)} hitSlop={8} className="mt-6">
            <Text className="text-xs text-center" style={{ color: colors.primary, fontWeight: "700" }}>
              View Terms of Service and Privacy Policy
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={termsOpen} animationType="slide" transparent onRequestClose={() => setTermsOpen(false)}>
        <View className="flex-1 bg-black/40 justify-end">
          <View
            className="bg-sheet rounded-t-[26px] px-5 pt-5"
            style={{ paddingBottom: 24 + insets.bottom, maxHeight: "80%", ...heroShadow, shadowOffset: { width: 0, height: -6 } }}
          >
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-lg font-bold text-ink">Terms of Service</Text>
              <Pressable onPress={() => setTermsOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.muted} />
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
              <TermsContent />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
