import { useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderTitle, BrandIconButton } from "../../components/BrandHeaderParts";
import { BrandButton } from "../../components/BrandForm";
import {
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Modal,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "../../lib/supabase";
import { signOutGoogle } from "../../lib/googleAuth";
import { useProfileStore } from "../../store/profileStore";
import { useAuthStore } from "../../store/authStore";
import { colors, cardShadow } from "../../constants/theme";
import GradientFill, { SunsetBackdrop } from "../../components/GradientFill";
import { isValidName, NAME_REQUIREMENT_HINT, capitalizeFirstLetter } from "../../lib/nameValidation";
import FieldInput from "../../components/FieldInput";
import type { ProfileStackParamList } from "../../navigation/ProfileStackNavigator";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import { signOutWithPushCleanup } from "../../lib/pushNotifications";
import { useThemeStore, getResolvedTheme } from "../../store/themeStore";

type Nav = NativeStackNavigationProp<ProfileStackParamList, "AccountSettings">;

function SettingsRow({
  icon,
  iconBg,
  iconFg,
  label,
  subtitle,
  onPress,
  showChevron = true,
  isLast = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg: string;
  iconFg: string;
  label: string;
  subtitle?: string;
  onPress?: () => void;
  showChevron?: boolean;
  isLast?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      className={`flex-row items-center ${isLast ? "" : "border-b border-border"}`}
      style={{ gap: 12, paddingHorizontal: 14, paddingVertical: subtitle && !showChevron ? 11 : 12 }}
    >
      {subtitle && !showChevron ? (
        // Key / value row (e.g. Email).
        <>
          <Text className="text-muted font-medium flex-1" style={{ fontSize: 12.5 }}>{label}</Text>
          <Text className="text-ink font-bold" style={{ fontSize: 12.5 }} numberOfLines={1}>{subtitle}</Text>
        </>
      ) : (
        <>
          <View className="items-center justify-center" style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: iconBg }}>
            <Ionicons name={icon} size={17} color={iconFg} />
          </View>
          <View className="flex-1">
            <Text className="text-ink font-semibold" style={{ fontSize: 13.5 }} numberOfLines={1}>
              {label}
            </Text>
            {subtitle ? (
              <Text className="text-muted" style={{ fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {showChevron && <Ionicons name="chevron-forward" size={15} color={colors.muted} />}
        </>
      )}
    </Pressable>
  );
}

function SectionCard({
  title,
  subtitle,
  children,
  danger,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconFg?: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  danger?: boolean;
}) {
  // Brandbook settings card: small caps label (or a red condensed title for
  // the danger zone), the control, and the helper line.
  return (
    <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, padding: 14, marginBottom: 12 }}>
      {danger ? (
        <>
          <Text style={{ fontFamily: "BarlowCondensed-BlackItalic", fontSize: 19, color: "#F43F5E", textTransform: "uppercase" }}>{title}</Text>
          <Text className="text-muted" style={{ fontSize: 12, lineHeight: 17, marginTop: 4, marginBottom: 12 }}>{subtitle}</Text>
          {children}
        </>
      ) : (
        <>
          {title ? <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase", marginBottom: 8 }}>{title}</Text> : null}
          {children}
        </>
      )}
    </View>
  );
}

export default function AccountSettingsScreen() {
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const profile = useProfileStore((s) => s.profile);
  const updateProfile = useProfileStore((s) => s.updateProfile);
  const userId = useAuthStore((s) => s.session?.user.id);
  const isLightTheme = useThemeStore((s) => getResolvedTheme(s) === "light");

  const [name, setName] = useState(profile?.full_name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [jerseyNumber, setJerseyNumber] = useState(
    profile?.jersey_number != null ? String(profile.jersey_number) : ""
  );
  const [savingJersey, setSavingJersey] = useState(false);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const visibility = profile?.visibility ?? "public";

  const nameChanged = name.trim() !== (profile?.full_name ?? "").trim();
  const nameValid = isValidName(name);

  const jerseyChanged = jerseyNumber !== (profile?.jersey_number != null ? String(profile.jersey_number) : "");
  const jerseyValid = jerseyNumber === "" || /^\d{1,3}$/.test(jerseyNumber);

  const handleSaveName = async () => {
    if (!userId || !nameValid) return;
    setSavingName(true);
    try {
      await updateProfile(userId, { full_name: capitalizeFirstLetter(name) });
      Alert.alert("Saved", "Your display name has been updated.");
    } catch (err) {
      Alert.alert("Could not save", getFriendlyErrorMessage(err, "Something went wrong."));
    } finally {
      setSavingName(false);
    }
  };

  const handleSaveJersey = async () => {
    if (!userId || !jerseyValid) return;
    setSavingJersey(true);
    try {
      await updateProfile(userId, { jersey_number: jerseyNumber === "" ? null : Number(jerseyNumber) });
      Alert.alert("Saved", "Your jersey number has been updated.");
    } catch (err) {
      Alert.alert("Could not save", getFriendlyErrorMessage(err, "Something went wrong."));
    } finally {
      setSavingJersey(false);
    }
  };

  const handleChangeVisibility = async (next: "public" | "private") => {
    if (!userId || next === visibility) return;
    setSavingVisibility(true);
    try {
      await updateProfile(userId, { visibility: next });
    } catch (err) {
      Alert.alert("Could not save", getFriendlyErrorMessage(err, "Something went wrong."));
    } finally {
      setSavingVisibility(false);
    }
  };

  // Permanently deletes the account and everything tied to it (games hosted,
  // squads created, bookings, messages, etc. all cascade in the database) —
  // required by App Store guideline 5.1.1(v) for any app that offers account
  // creation. RootNavigator's onAuthStateChange listener takes over once the
  // session is invalidated by the deleted auth.users row.
  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const { error } = await supabase.rpc("delete_own_account");
      if (error) throw error;
      await signOutGoogle();
      await signOutWithPushCleanup();
    } catch (err) {
      Alert.alert(
        "Couldn't delete account",
        getFriendlyErrorMessage(err, "Something went wrong. Please try again.")
      );
    } finally {
      setIsDeleting(false);
      setDeleteModalOpen(false);
      setDeleteConfirmText("");
    }
  };

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <BrandHeader
        style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16 }}
      >
        <View className="flex-row items-center" style={{ gap: 10, minHeight: 40 }}>
          <BrandIconButton onPress={() => navigation.goBack()} />
          <BrandHeaderTitle title="Profile" subtitle="Account settings" />
          <Pressable
            onPress={() =>
              Alert.alert("Log Out", "Are you sure you want to log out?", [
                { text: "Cancel", style: "cancel" },
                {
                  text: "Log Out",
                  style: "destructive",
                  onPress: async () => {
                    await signOutGoogle();
                    signOutWithPushCleanup();
                  },
                },
              ])
            }
            className="flex-row items-center"
            style={{ gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)" }}
          >
            <Ionicons name="power" size={15} color="#FF7A45" />
            <Text style={{ fontSize: 12.5, color: "#FFFFFF" }} className="font-bold">Logout</Text>
          </Pressable>
        </View>
      </BrandHeader>

      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, marginBottom: 7 }}>
          ACCOUNT
        </Text>
        {/* My Bookings is hidden for now — no payment method is integrated
            yet, so there's nothing real to show here. */}
        <View className="bg-surface border border-border" style={{ ...cardShadow, borderRadius: 18, overflow: "hidden", marginBottom: 12 }}>
          <SettingsRow
            icon="mail-outline"
            iconBg={colors.primaryLight}
            iconFg={colors.primaryDark}
            label="Email"
            subtitle={profile?.email ?? "—"}
            showChevron={false}
          />
          <SettingsRow
            icon="book-outline"
            iconBg={colors.primaryLight}
            iconFg={colors.primaryDark}
            label="Help & User Guide"
            onPress={() => navigation.navigate("HelpGuide")}
          />
          <SettingsRow
            icon="hand-left-outline"
            iconBg={colors.primaryLight}
            iconFg={colors.primaryDark}
            label="Blocked Users"
            onPress={() => navigation.navigate("BlockedUsers")}
            isLast
          />
        </View>

        <SectionCard icon="person-outline" title="Display Name" subtitle="This name will be visible to other players.">
          <FieldInput value={name} onChangeText={setName} placeholder="Your name" maxLength={60} />
          <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 8 }}>This name will be visible to other players.</Text>
          {!nameValid && name.length > 0 && (
            <Text className="text-red-500 text-xs mt-2">Name must be {NAME_REQUIREMENT_HINT}.</Text>
          )}
          <BrandButton
            label="Save Name"
            kind={nameChanged && nameValid ? "pri" : "mute"}
            small
            onPress={handleSaveName}
            disabled={!(nameChanged && nameValid) || savingName}
            loading={savingName}
            style={{ marginTop: 12 }}
          />
        </SectionCard>

        <SectionCard icon="shirt-outline" title="Jersey Number" subtitle="Shown on your profile and player card.">
          <FieldInput
            value={jerseyNumber}
            onChangeText={(v) => setJerseyNumber(v.replace(/[^\d]/g, "").slice(0, 3))}
            placeholder="e.g. 11"
            keyboardType="number-pad"
            maxLength={3}
          />
          <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 8 }}>Shown on your profile and player card.</Text>
          {!jerseyValid && (
            <Text className="text-red-500 text-xs mt-2">Jersey number must be up to 3 digits.</Text>
          )}
          <BrandButton
            label="Save Jersey Number"
            kind={jerseyChanged && jerseyValid ? "pri" : "mute"}
            small
            onPress={handleSaveJersey}
            disabled={!(jerseyChanged && jerseyValid) || savingJersey}
            loading={savingJersey}
            style={{ marginTop: 12 }}
          />
        </SectionCard>

        <SectionCard
          icon="eye-outline"
          title=""
          subtitle="Public players can be found and invited to teams/clubs. Private players are hidden from Invite Players search."
        >
          <Pressable
            onPress={() => handleChangeVisibility(visibility === "public" ? "private" : "public")}
            disabled={savingVisibility}
            accessibilityRole="switch"
            accessibilityState={{ checked: visibility === "public" }}
            className="flex-row items-center"
            style={{ gap: 12 }}
          >
            <View className="flex-1">
              <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>
                Profile Visibility: {visibility === "public" ? "Public" : "Private"}
              </Text>
              <Text className="text-muted" style={{ fontSize: 11.5, lineHeight: 15, marginTop: 2 }}>
                Public players can be found and invited to teams/clubs. Private players are hidden from Invite Players search.
              </Text>
            </View>
            {savingVisibility ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <View style={{ width: 44, height: 26, borderRadius: 13, backgroundColor: visibility === "public" ? colors.primary : colors.surfaceRaised, borderWidth: visibility === "public" ? 0 : 1, borderColor: colors.border, justifyContent: "center", paddingHorizontal: 3, alignItems: visibility === "public" ? "flex-end" : "flex-start" }}>
                {visibility === "public" ? <SunsetBackdrop radius={13} /> : null}
                <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFFFFF", shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 }} />
              </View>
            )}
          </Pressable>
        </SectionCard>

        <SectionCard
          icon="warning-outline"
          iconBg={colors.dangerLight}
          iconFg={colors.danger}
          danger
          title="Danger Zone"
          subtitle="Permanently delete your account and everything tied to it. This can't be undone."
        >
          <BrandButton label="Delete Account" kind="dan" icon="trash-outline" onPress={() => setDeleteModalOpen(true)} />
        </SectionCard>
      </ScrollView>

      <Modal
        visible={deleteModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setDeleteModalOpen(false);
          setDeleteConfirmText("");
        }}
      >
        <Pressable
          className="flex-1 items-center justify-center px-8"
          style={{ backgroundColor: "rgba(0,0,0,0.4)" }}
          onPress={() => {
            setDeleteModalOpen(false);
            setDeleteConfirmText("");
          }}
        >
          <Pressable className="bg-surface rounded-2xl p-5 w-full items-center" onPress={(e) => e.stopPropagation()}>
            <View
              className="items-center justify-center rounded-full mb-3"
              style={{ width: 52, height: 52, backgroundColor: colors.dangerLight }}
            >
              <Ionicons name="warning-outline" size={26} color={colors.danger} />
            </View>
            <Text className="text-ink font-black mb-1" style={{ fontSize: 21 }}>Delete Account</Text>
            <Text className="text-muted text-sm mb-4 text-center">
              This permanently deletes your account and everything tied to it — games you've hosted, squads you've
              created, bookings, and messages. This can't be undone.
            </Text>
            <Text className="text-muted text-sm mb-2 self-start">Type DELETE to confirm.</Text>
            <TextInput
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="DELETE"
              placeholderTextColor={colors.muted}
              className="border border-border rounded-xl px-4 py-3 mb-4 text-ink w-full"
            />
            <Pressable
              disabled={deleteConfirmText !== "DELETE" || isDeleting}
              onPress={handleDeleteAccount}
              className="rounded-xl py-3 items-center w-full"
              style={{ backgroundColor: colors.danger, opacity: deleteConfirmText === "DELETE" && !isDeleting ? 1 : 0.4 }}
            >
              {isDeleting ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-jazba-white font-semibold">Delete My Account</Text>
              )}
            </Pressable>
            <Pressable
              disabled={isDeleting}
              onPress={() => {
                setDeleteModalOpen(false);
                setDeleteConfirmText("");
              }}
              className="items-center py-3 mt-1 w-full"
            >
              <Text className="text-muted font-medium">Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}
