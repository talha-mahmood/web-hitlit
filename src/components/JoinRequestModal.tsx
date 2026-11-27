import { useState } from "react";
import { Modal, View, Text, Pressable, ActivityIndicator, KeyboardAvoidingView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { colors, heroShadow, primaryButtonShadow } from "../constants/theme";
import GradientFill from "./GradientFill";
import { BrandButton, BrandLabel, BrandSeg, BrandSegRow, BrandSheet } from "./BrandForm";
import type { Database } from "../types/database.types";
import { SectionLabel } from "./GameFormControls";
import LocationPickerField from "./LocationPickerField";

type SkillLevel = Database["public"]["Enums"]["skill_level_type"];

const SKILL_LEVELS: { label: string; value: SkillLevel }[] = [
  { label: "Beginner", value: "beginner" },
  { label: "Intermediate", value: "intermediate" },
  { label: "Expert", value: "expert" },
];

function SkillPill({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const content = (
    <>
      <Ionicons name="bar-chart" size={15} color={selected ? "white" : colors.muted} />
      <Text style={{ color: selected ? "white" : colors.ink, fontWeight: "700", fontSize: 13 }}>{label}</Text>
    </>
  );

  if (selected) {
    return (
      <Pressable onPress={onPress} style={{ flex: 1, ...primaryButtonShadow }}>
        <GradientFill
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            paddingVertical: 14,
            borderRadius: 26,
          }}
        >
          {content}
        </GradientFill>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        paddingVertical: 14,
        borderRadius: 26,
        backgroundColor: colors.surface,
        borderWidth: 1.5,
        borderColor: colors.border,
      }}
    >
      {content}
    </Pressable>
  );
}

export default function JoinRequestModal({
  visible,
  onClose,
  onSubmit,
  submitting,
  title = "Request to Join",
  subtitle,
  requireFields = false,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (skillLevel: SkillLevel | null, location: string) => void;
  // Games & tournaments: skill level and location are required before the
  // request can be sent (their original behaviour). Teams/clubs leave them
  // optional.
  requireFields?: boolean;
  submitting: boolean;
  title?: string;
  subtitle?: string;
}) {
  const insets = useSafeAreaInsets();
  const [skillLevel, setSkillLevel] = useState<SkillLevel | null>(null);
  const [location, setLocation] = useState("");

  // Teams/clubs: both fields optional — the request goes out as soon as
  // Send Request is tapped. Games/tournaments (requireFields): both must be
  // filled in first, exactly as in the store release.
  const canSend = !requireFields || (!!skillLevel && !!location.trim());
  const handleSend = () => {
    if (submitting || !canSend) return;
    onSubmit(skillLevel, location.trim());
  };

  // Brandbook "Request to Join" sheet — same fields and submit.
  return (
    <BrandSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={<BrandButton label="Send Request" kind={canSend ? "pri" : "mute"} onPress={handleSend} disabled={!canSend} loading={submitting} />}
    >
      <BrandLabel required={requireFields}>Your Skill Level</BrandLabel>
      <BrandSegRow>
        {SKILL_LEVELS.map((sk) => (
          <BrandSeg key={sk.value} label={sk.label} selected={skillLevel === sk.value} onPress={() => setSkillLevel(sk.value)} style={{ flex: 1 }} />
        ))}
      </BrandSegRow>

      <BrandLabel required={requireFields} style={{ marginTop: 14 }}>Your Location</BrandLabel>
      <LocationPickerField value={location} onChange={setLocation} showPinIcon />
    </BrandSheet>
  );
}
