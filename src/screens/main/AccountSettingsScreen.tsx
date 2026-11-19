import { useState } from "react";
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
import GradientFill from "../../components/GradientFill";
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
      className={`flex-row items-center px-4 py-3.5 ${isLast ? "" : "border-b border-border"}`}
      style={{ gap: 12 }}
    >
      <View
        className="items-center justify-center rounded-xl"
        style={{ width: 36, height: 36, backgroundColor: iconBg }}
      >
        <Ionicons name={icon} size={18} color={iconFg} />
      </View>
      <View className="flex-1">
        <Text className="text-ink font-semibold text-base" numberOfLines={1}>
          {label}
        </Text>
        {subtitle ? (
          <Text className="text-muted text-xs mt-0.5" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {showChevron && <Ionicons name="chevron-forward" size={18} color={colors.muted} />}
    </Pressable>
  );
}

function SectionCard({
  icon,
  iconBg = colors.primaryLight,
  iconFg = colors.primaryDark,
  title,
  subtitle,
  children,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconFg?: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <View className="bg-surface rounded-2xl p-4 mb-4" style={cardShadow}>
      <View className="flex-row items-start mb-4" style={{ gap: 12 }}>
        <View
          className="items-center justify-center rounded-full"
          style={{ width: 44, height: 44, backgroundColor: iconBg }}
        >
          <Ionicons name={icon} size={20} color={iconFg} />
        </View>
        <View className="flex-1">
          <Text className="text-ink font-bold text-base">{title}</Text>
          <Text className="text-muted text-sm mt-0.5">{subtitle}</Text>
        </View>
      </View>
      {children}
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
      <View
        style={{ paddingTop: insets.top + 10, paddingHorizontal: 16, paddingBottom: 16 }}
      >
        <View className="flex-row items-center" style={{ gap: 12 }}>
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            className="items-center justify-center rounded-full bg-surfaceRaised"
            style={{ width: 42, height: 42 }}
          >
            <Ionicons name="arrow-back" size={21} color={colors.ink} />
          </Pressable>
          <Text className="flex-1 text-ink font-extrabold" style={{ fontSize: 20 }}>
            Profile
          </Text>
          <Pressable
            onPress={async () => {
              await signOutGoogle();
              signOutWithPushCleanup();
            }}
            className="flex-row items-center rounded-full"
            style={{ gap: 6, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: isLightTheme ? "#FFFFFF" : colors.surfaceRaised }}
          >
            <Ionicons name="power" size={18} color={colors.danger} />
            <Text className="text-ink font-extrabold" style={{ fontSize: 15 }}>Logout</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <Text className="font-bold mb-2" style={{ color: colors.muted, fontSize: 12, letterSpacing: 0.8 }}>
          ACCOUNT
        </Text>
        {/* My Bookings is hidden for now — no payment method is integrated
            yet, so there's nothing real to show here. */}
        <View className="bg-surface rounded-2xl border border-border mb-6" style={cardShadow}>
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
          {!nameValid && name.length > 0 && (
            <Text className="text-red-500 text-xs mt-2">Name must be {NAME_REQUIREMENT_HINT}.</Text>
          )}
          <Pressable onPress={handleSaveName} disabled={!nameChanged || !nameValid || savingName}>
            {nameChanged && nameValid ? (
              <GradientFill className="relative rounded-2xl py-3.5 flex-row items-center justify-center mt-3">
                {savingName ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="font-bold text-jazba-white">Save Name</Text>
                )}
              </GradientFill>
            ) : (
              <View className="relative rounded-2xl py-3.5 flex-row items-center justify-center mt-3 bg-gray-200">
                <Text className="font-bold text-muted">Save Name</Text>
              </View>
            )}
          </Pressable>
        </SectionCard>

        <SectionCard icon="shirt-outline" title="Jersey Number" subtitle="Shown on your profile and player card.">
          <FieldInput
            value={jerseyNumber}
            onChangeText={(v) => setJerseyNumber(v.replace(/[^\d]/g, "").slice(0, 3))}
            placeholder="e.g. 11"
            keyboardType="number-pad"
            maxLength={3}
          />
          {!jerseyValid && (
            <Text className="text-red-500 text-xs mt-2">Jersey number must be up to 3 digits.</Text>
          )}
          <Pressable onPress={handleSaveJersey} disabled={!jerseyChanged || !jerseyValid || savingJersey}>
            {jerseyChanged && jerseyValid ? (
              <GradientFill className="relative rounded-2xl py-3.5 flex-row items-center justify-center mt-3">
                {savingJersey ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="font-bold text-jazba-white">Save Jersey Number</Text>
                )}
              </GradientFill>
            ) : (
              <View className="relative rounded-2xl py-3.5 flex-row items-center justify-center mt-3 bg-gray-200">
                <Text className="font-bold text-muted">Save Jersey Number</Text>
              </View>
            )}
          </Pressable>
        </SectionCard>

        <SectionCard
          icon="eye-outline"
          title="Profile Visibility"
          subtitle="Public players can be found and invited to teams/squads. Private players are hidden from Invite Players search."
        >
          <View className="flex-row bg-gray-100 rounded-2xl p-1" style={{ gap: 4 }}>
            {(["public", "private"] as const).map((option) => {
              const selected = visibility === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => handleChangeVisibility(option)}
                  disabled={savingVisibility}
                  className="flex-1"
                >
                  {selected ? (
                    <GradientFill
                      className="flex-row items-center justify-center rounded-xl py-2.5"
                      style={{ gap: 6 }}
                    >
                      {savingVisibility ? (
                        <ActivityIndicator size="small" color="white" />
                      ) : (
                        <>
                          <Ionicons
                            name={option === "public" ? "eye-outline" : "eye-off-outline"}
                            size={15}
                            color="white"
                          />
                          <Text className="text-sm font-bold text-jazba-white">
                            {option === "public" ? "Public" : "Private"}
                          </Text>
                        </>
                      )}
                    </GradientFill>
                  ) : (
                    <View
                      className="flex-row items-center justify-center rounded-xl py-2.5"
                      style={{ gap: 6 }}
                    >
                      <Ionicons
                        name={option === "public" ? "eye-outline" : "eye-off-outline"}
                        size={15}
                        color={colors.muted}
                      />
                      <Text className="text-sm font-bold text-muted">
                        {option === "public" ? "Public" : "Private"}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </SectionCard>

        <SectionCard
          icon="warning-outline"
          iconBg={colors.dangerLight}
          iconFg={colors.danger}
          title="Danger Zone"
          subtitle="Permanently delete your account and everything tied to it. This can't be undone."
        >
          <Pressable
            onPress={() => setDeleteModalOpen(true)}
            className="flex-row items-center justify-center rounded-xl py-3"
            style={{ backgroundColor: colors.dangerLight, borderWidth: 1, borderColor: "#7F2531", gap: 8 }}
          >
            <Ionicons name="trash-outline" size={16} color={colors.danger} />
            <Text className="font-semibold" style={{ color: colors.danger }}>
              Delete Account
            </Text>
          </Pressable>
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
            <Text className="text-ink font-bold text-lg mb-1">Delete Account</Text>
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
