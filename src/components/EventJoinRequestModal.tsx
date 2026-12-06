import { useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, KeyboardAvoidingView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { BrandButton, BrandLabel, BrandSheet } from "./BrandForm";
import { SectionLabel } from "./GameFormControls";
import LocationPickerField from "./LocationPickerField";

// Same bottom-sheet chrome as JoinRequestModal (Squads/Games) but without
// the Skill Level step — events don't carry a skill level at all.
export default function EventJoinRequestModal({
  visible,
  onClose,
  onSubmit,
  submitting,
  title = "Request to Join",
  subtitle,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (location: string) => void;
  submitting: boolean;
  title?: string;
  subtitle?: string;
}) {
  const insets = useSafeAreaInsets();
  const [location, setLocation] = useState("");

  // Location is optional — the request goes out as soon as Send Request
  // is tapped.
  const handleSend = () => {
    if (submitting) return;
    onSubmit(location.trim());
  };

  // Brandbook "Request to Join" sheet — same field and submit.
  return (
    <BrandSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={<BrandButton label="Send Request" kind="pri" onPress={handleSend} loading={submitting} />}
    >
      <BrandLabel>Your Location</BrandLabel>
      <LocationPickerField value={location} onChange={setLocation} showPinIcon />
    </BrandSheet>
  );
}
