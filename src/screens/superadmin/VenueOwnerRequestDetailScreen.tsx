import { useEffect, useState } from "react";
import BrandHeader from "../../components/BrandHeader";
import { BrandHeaderPill, BrandIconButton } from "../../components/BrandHeaderParts";
import { View, Text, ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import VenueFormFields, { buildVenuePayload, emptyVenueForm, type VenueFormState } from "../../components/VenueFormFields";
import { SunsetBackdrop } from "../../components/GradientFill";
import { BrandPill } from "../../components/HomeWideCards";
import { colors, cardShadow, primaryButtonShadow } from "../../constants/theme";
import { getFriendlyErrorMessage } from "../../lib/friendlyError";
import {
  approveVenueOwnerRequest,
  fetchVenueOwnerRequest,
  rejectVenueOwnerRequest,
  requestToForm,
  updateVenueOwnerRequest,
} from "../../lib/api/venueOwnerRequests";
import type { SuperAdminStackParamList } from "../../navigation/SuperAdminNavigator";

type Route = RouteProp<SuperAdminStackParamList, "VenueOwnerRequestDetail">;
type Nav = NativeStackNavigationProp<SuperAdminStackParamList, "VenueOwnerRequestDetail">;

// A venue owner's request: everything they submitted, editable by the
// superadmin (Save), then Approve (creates the venue owned by them and gives
// them the venue owner dashboard) or Reject (they can apply again).
export default function VenueOwnerRequestDetailScreen() {
  const { params } = useRoute<Route>();
  const navigation = useNavigation<Nav>();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { data: request, isLoading } = useQuery({
    queryKey: ["venueOwnerRequest", params.requestId],
    queryFn: () => fetchVenueOwnerRequest(params.requestId),
  });
  const [form, setForm] = useState<VenueFormState>(emptyVenueForm);
  const [initialized, setInitialized] = useState(false);
  const [busy, setBusy] = useState<null | "save" | "approve" | "reject">(null);

  useEffect(() => {
    if (request && !initialized) {
      setForm(requestToForm(request));
      setInitialized(true);
    }
  }, [request, initialized]);

  const isPending = request?.status === "pending";

  const refreshLists = () => {
    qc.invalidateQueries({ queryKey: ["venueOwnerRequests"] });
    qc.invalidateQueries({ queryKey: ["venueOwnerRequest", params.requestId] });
    qc.invalidateQueries({ queryKey: ["allVenues"] });
  };

  // Saves any edits first, so Approve always creates the venue from what's on screen.
  const saveEdits = async (): Promise<boolean> => {
    const payload = await buildVenuePayload(form);
    if (!payload) return false;
    await updateVenueOwnerRequest(params.requestId, payload);
    return true;
  };

  const handleSave = async () => {
    setBusy("save");
    try {
      if (await saveEdits()) {
        refreshLists();
        Alert.alert("Saved", "The request's details were updated.");
      }
    } catch (err) {
      Alert.alert("Error", getFriendlyErrorMessage(err, "Could not save the changes."));
    } finally {
      setBusy(null);
    }
  };

  const handleApprove = () => {
    Alert.alert("Approve Request", `Create "${form.name.trim() || "this venue"}" and give its owner the venue owner dashboard?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Approve",
        onPress: async () => {
          setBusy("approve");
          try {
            if (!(await saveEdits())) return;
            await approveVenueOwnerRequest(params.requestId);
            refreshLists();
            Alert.alert("Approved", "The venue was created and its owner now has full access.");
            navigation.goBack();
          } catch (err) {
            Alert.alert("Error", getFriendlyErrorMessage(err, "Could not approve the request."));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  const handleReject = () => {
    Alert.alert("Reject Request", "The applicant will be told their request was rejected, and can apply again.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Reject",
        style: "destructive",
        onPress: async () => {
          setBusy("reject");
          try {
            await rejectVenueOwnerRequest(params.requestId);
            refreshLists();
            navigation.goBack();
          } catch (err) {
            Alert.alert("Error", getFriendlyErrorMessage(err, "Could not reject the request."));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  };

  if (isLoading || (request && !initialized)) {
    return (
      <View className="flex-1 items-center justify-center bg-app">
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView className="flex-1 bg-app" behavior={Platform.OS === "ios" ? "padding" : "height"}>
      <BrandHeader className="flex-row items-center px-4 pb-4" style={{ paddingTop: insets.top + 16 }}>
        <BrandIconButton onPress={() => navigation.goBack()} />
        <Text className="text-ink flex-1 font-black" style={{ fontSize: 23 }} numberOfLines={1}>Venue Request</Text>
        {isPending ? <BrandHeaderPill active label={busy === "save" ? "Saving…" : "Save"} onPress={busy ? undefined : handleSave} /> : null}
      </BrandHeader>

      {!request ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-muted">This request no longer exists.</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 20, paddingBottom: 260 }} keyboardShouldPersistTaps="handled">
          <View className="bg-surface border border-border rounded-2xl flex-row items-center" style={{ padding: 14, gap: 12, marginBottom: 18, ...cardShadow }}>
            <View className="items-center justify-center" style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.primaryLight }}>
              <Ionicons name="person" size={20} color={colors.primaryDark} />
            </View>
            <View className="flex-1" style={{ minWidth: 0 }}>
              <Text className="text-ink font-bold" numberOfLines={1}>{request.profiles?.full_name ?? "Unknown applicant"}</Text>
              <Text className="text-muted text-xs" numberOfLines={1}>{request.profiles?.email ?? ""}</Text>
            </View>
            <BrandPill
              label={request.status === "pending" ? "Pending" : request.status === "approved" ? "Approved" : "Rejected"}
              kind={request.status === "pending" ? "soft" : request.status === "approved" ? "pri" : "mute"}
            />
          </View>

          <View pointerEvents={isPending ? "auto" : "none"} style={{ opacity: isPending ? 1 : 0.75 }}>
            <VenueFormFields value={form} onChange={setForm} showRating={false} showActive={false} />
          </View>

          {isPending ? (
            <View className="flex-row" style={{ gap: 10, marginTop: 20 }}>
              <Pressable
                onPress={busy ? undefined : handleReject}
                accessibilityRole="button"
                className="flex-1 items-center justify-center rounded-xl"
                style={{ height: 50, borderWidth: 1.5, borderColor: colors.danger }}
              >
                {busy === "reject" ? <ActivityIndicator color={colors.danger} /> : <Text className="font-extrabold" style={{ color: colors.danger, fontSize: 15 }}>Reject</Text>}
              </Pressable>
              <Pressable
                onPress={busy ? undefined : handleApprove}
                accessibilityRole="button"
                className="flex-1 items-center justify-center rounded-xl"
                style={{ height: 50, overflow: "hidden", ...primaryButtonShadow }}
              >
                <SunsetBackdrop radius={12} />
                {busy === "approve" ? <ActivityIndicator color={colors.onPrimary} /> : <Text className="font-extrabold" style={{ color: colors.onPrimary, fontSize: 15 }}>Approve</Text>}
              </Pressable>
            </View>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
