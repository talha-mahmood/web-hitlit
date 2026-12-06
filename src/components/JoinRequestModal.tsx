import { BrandButton, BrandSheet } from "./BrandForm";
import type { Database } from "../types/database.types";

type SkillLevel = Database["public"]["Enums"]["skill_level_type"];

// Brandbook "Request to Join" sheet — title, subtitle (entry fee / approval
// note) and Send Request. No skill level or location is asked for any more;
// every request is sent without them (both columns are optional).
export default function JoinRequestModal({
  visible,
  onClose,
  onSubmit,
  submitting,
  title = "Request to Join",
  subtitle,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (skillLevel: SkillLevel | null, location: string) => void;
  // Kept so existing callers compile; there are no fields left to require.
  requireFields?: boolean;
  submitting: boolean;
  title?: string;
  subtitle?: string;
}) {
  const handleSend = () => {
    if (submitting) return;
    onSubmit(null, "");
  };

  return (
    <BrandSheet
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={<BrandButton label="Send Request" kind="pri" onPress={handleSend} loading={submitting} />}
    >
      {null}
    </BrandSheet>
  );
}
