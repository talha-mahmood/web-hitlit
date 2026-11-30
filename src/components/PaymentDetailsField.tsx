import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import FieldInput from "./FieldInput";
import { colors, cardShadow } from "../constants/theme";
import { hasPaymentDetails, type PaymentDetailsInput } from "../lib/api/paymentReceipts";

// Optional "Add Payment Details" dropdown on the create pages (game,
// tournament, event, team, club, training camp) — and the host's edit sheet
// on a details page. Collapsed by default; tapping it reveals the bank
// account and digital wallet fields. Every field is optional.

function SubLabel({ title, icon }: { title: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <View className="flex-row items-center" style={{ gap: 6, marginBottom: 7 }}>
      <Ionicons name={icon} size={14} color={colors.primaryDark} />
      <Text className="text-muted font-bold" style={{ fontSize: 10.5, letterSpacing: 1.3, textTransform: "uppercase" }}>
        {title}
      </Text>
    </View>
  );
}

export function PaymentDetailsInputs({
  value,
  onChange,
  compact,
}: {
  value: PaymentDetailsInput;
  onChange: (next: PaymentDetailsInput) => void;
  compact?: boolean;
}) {
  const set = (key: keyof PaymentDetailsInput) => (text: string) => onChange({ ...value, [key]: text });
  return (
    <View>
      <SubLabel title="Bank Account" icon="business-outline" />
      <View style={{ gap: 8 }}>
        <FieldInput compact={compact} value={value.bankName} onChangeText={set("bankName")} placeholder="Bank name (e.g. Meezan Bank)" maxLength={60} />
        <FieldInput compact={compact} value={value.accountTitle} onChangeText={set("accountTitle")} placeholder="Account title" maxLength={60} />
        <FieldInput
          compact={compact}
          value={value.accountNumber}
          onChangeText={set("accountNumber")}
          placeholder="Account number / IBAN"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={40}
        />
      </View>

      <View style={{ height: 14 }} />
      <SubLabel title="Digital Wallet" icon="phone-portrait-outline" />
      <View style={{ gap: 8 }}>
        <FieldInput compact={compact} value={value.walletName} onChangeText={set("walletName")} placeholder="Wallet (e.g. JazzCash, Easypaisa)" maxLength={40} />
        <FieldInput compact={compact} value={value.walletAccountTitle} onChangeText={set("walletAccountTitle")} placeholder="Account title" maxLength={60} />
        <FieldInput
          compact={compact}
          value={value.walletNumber}
          onChangeText={set("walletNumber")}
          placeholder="Wallet number"
          keyboardType="phone-pad"
          maxLength={30}
        />
      </View>
    </View>
  );
}

export default function PaymentDetailsField({
  value,
  onChange,
  compact,
}: {
  value: PaymentDetailsInput;
  onChange: (next: PaymentDetailsInput) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(() => hasPaymentDetails(value));
  const filled = hasPaymentDetails(value);

  return (
    <View className="mt-3.5">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        className="bg-surface flex-row items-center"
        style={{
          minHeight: 54,
          borderRadius: 13,
          borderWidth: 1,
          borderColor: open ? colors.primary : colors.border,
          paddingHorizontal: 12,
          gap: 10,
        }}
      >
        <View className="items-center justify-center" style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: colors.primaryLight }}>
          <Ionicons name="card-outline" size={17} color={colors.primaryDark} />
        </View>
        <View className="flex-1">
          <Text className="text-ink font-bold" style={{ fontSize: 13.5 }}>
            Add Payment Details
          </Text>
          <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 1 }} numberOfLines={1}>
            {filled ? "Added · bank account / digital wallet" : "Optional · bank account or digital wallet"}
          </Text>
        </View>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
      </Pressable>

      {open && (
        <View className="bg-surface border border-border" style={{ borderRadius: 18, padding: 14, marginTop: 8, ...cardShadow }}>
          <PaymentDetailsInputs value={value} onChange={onChange} compact={compact} />
          <Text className="text-muted" style={{ fontSize: 11.5, marginTop: 10, lineHeight: 16 }}>
            Players will see these details on the details page and can upload a payment receipt for you to approve.
          </Text>
        </View>
      )}
    </View>
  );
}
