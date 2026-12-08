import type { ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { pickImages, uploadImage } from "@app/lib/upload";
import { Ionicon } from "@/components/icons/Icon";
import { FieldLabel } from "@/components/forms/UnderlineForm";

export type CreateImageAsset = { uri: string; mimeType?: string; fileName?: string; file?: File };

// Port of the app's CreateImagePickerCard — the brandbook "Cover image"
// field on every Create form (team/club/camp/game/tournament/event). The
// picked file stays local until the entity exists (its storage bucket's RLS
// checks the owner via that row), then `uploadCreatedImage` uploads it and
// the URL is saved as the entity's cover_url. With no pick the generated
// visual (`preview`) is what everyone sees.
export default function CreateImagePickerCard({
  asset,
  onChange,
  preview,
  title,
  required = false,
}: {
  asset: CreateImageAsset | null;
  onChange: (asset: CreateImageAsset | null) => void;
  preview: ReactNode;
  title: string;
  // Team covers are compulsory; everything else stays optional.
  required?: boolean;
}) {
  const pick = async () => {
    const assets = await pickImages({});
    if (assets[0]) onChange(assets[0]);
  };

  return (
    <div>
      <FieldLabel label="Cover image" required={required} />
      <div
        role="button"
        tabIndex={0}
        onClick={pick}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), void pick())}
        aria-label={asset ? "Change cover image" : "Upload cover image"}
        className={`press flex cursor-pointer items-center gap-3.5 rounded-[18px] border-[1.5px] bg-surface p-3 shadow-card transition hover:brightness-[0.99] ${
          asset ? "border-solid border-border" : "border-dashed border-primary"
        }`}
      >
        <div className="relative h-16 w-16 shrink-0">
          <div className="h-16 w-16 overflow-hidden rounded-2xl">
            {asset ? <img src={asset.uri} alt="" className="h-16 w-16 object-cover" /> : preview}
          </div>
          <span className="absolute -bottom-1.5 -right-1.5 flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-surface bg-primary">
            <Ionicon name={asset ? "checkmark" : "camera"} size={13} color={colors.onPrimary} />
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-[19px] font-extrabold uppercase leading-tight tracking-[0.02em] text-ink">{title}</p>
          <p className="mt-px line-clamp-2 text-[11.5px] text-muted">
            {asset
              ? "Shown at the top of the detail page"
              : required
                ? "Required · shown at the top of the detail page"
                : "Optional · shown at the top of the detail page"}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="flex h-7 items-center gap-[5px] rounded-[10px] bg-primary-light px-2.5 font-display text-[13.5px] font-extrabold uppercase tracking-[0.06em] text-primary-dark">
              <Ionicon name={asset ? "swap-horizontal" : "cloud-upload-outline"} size={13} color={colors.primaryDark} />
              {asset ? "Change" : "Upload"}
            </span>
            {asset ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(null);
                }}
                aria-label="Remove image"
                className="flex h-7 items-center gap-[5px] rounded-[10px] bg-surface-overlay px-2.5 font-display text-[13.5px] font-extrabold uppercase tracking-[0.06em] text-muted hover:brightness-95"
              >
                <Ionicon name="trash-outline" size={13} color={colors.muted} />
                Remove
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

// Uploads the picked image into `bucket/<entityId>/…` and returns its URL.
export async function uploadCreatedImage(asset: CreateImageAsset, bucket: string, entityId: string): Promise<string> {
  const { publicUrl } = await uploadImage(asset, { bucket, pathPrefix: entityId });
  return publicUrl;
}

// The uploaded cover filling a detail page's top banner, behind its title,
// chips and tabs (each banner lays its own dark gradient on top).
export function CoverImageBackdrop({ uri }: { uri: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <img src={uri} alt="" className="h-full w-full object-cover" />
    </div>
  );
}
