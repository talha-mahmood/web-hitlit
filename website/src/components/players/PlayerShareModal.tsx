import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toPng } from "html-to-image";
import { buildPlayerShareCardData } from "@app/lib/playerShare/playerShareData";
import type { PlayerPublicProfile, PlayerSportBreakdownEntry } from "@app/lib/api/players";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { shareImageWithLink, shareWithLink } from "@app/lib/shareLinks";
import { Alert } from "@/lib/alert";
import { BrandButton, BrandNote } from "../ui/Button";
import Modal from "../ui/Modal";
import Spinner from "../ui/Spinner";
import PlayerShareCard, { CARD_WIDTH } from "./PlayerShareCard";

// Port of the app's PlayerShareModal: previews the player's card, then shares
// it as a picture with the permanent profile link, or just the link.
export default function PlayerShareModal({
  open,
  onClose,
  userId,
  player,
  sportId,
  sportName,
  breakdown,
  isPrivateOwnProfile,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  player: PlayerPublicProfile;
  sportId: string | null;
  sportName: string | null;
  breakdown: PlayerSportBreakdownEntry[] | undefined;
  isPrivateOwnProfile?: boolean;
}) {
  const queryClient = useQueryClient();
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"image" | "link" | null>(null);
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["playerShareCard", userId, sportId ?? null, player.fullName, player.avatar, player.jerseyNumber, player.city],
    queryFn: () => buildPlayerShareCardData({ queryClient, userId, player, sportId, sportName, breakdown }),
    enabled: open,
    staleTime: 60_000,
  });
  const caption = data ? `Check out ${data.name}'s ${data.sportName ? `${data.sportName} ` : ""}player profile on HitLit` : "";

  const run = async (kind: "image" | "link", task: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await task();
    } catch (err) {
      Alert.alert("Couldn't share", getFriendlyErrorMessage(err, "Couldn't share the profile. Please try again."));
    } finally {
      setBusy(null);
    }
  };

  const shareImage = () =>
    run("image", async () => {
      if (!cardRef.current || !data) return;
      const png = await toPng(cardRef.current, { pixelRatio: 3 });
      await shareImageWithLink(png, data.url, caption, `hitlit-${data.userCode}.png`);
    });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Share Profile"
      maxWidth={440}
      footer={
        data ? (
          <div className="flex gap-2.5">
            <BrandButton label="Share Link" kind="out" icon="link" loading={busy === "link"} disabled={!!busy} onClick={() => run("link", () => shareWithLink(data.url, caption))} />
            <BrandButton label="Share Image" icon="share-social" loading={busy === "image"} disabled={!!busy} onClick={shareImage} />
          </div>
        ) : undefined
      }
    >
      {isLoading ? (
        <div className="flex flex-col items-center py-24 text-sm text-muted">
          <Spinner />
          <p className="mt-3">Preparing your card…</p>
        </div>
      ) : error || !data ? (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <p className="text-sm text-ink">{getFriendlyErrorMessage(error, "Couldn't load this player's card.")}</p>
          <BrandButton label="Retry" icon="refresh" small className="!w-auto" onClick={() => refetch()} />
        </div>
      ) : (
        <>
          {isPrivateOwnProfile ? (
            <BrandNote>Your profile is private: people opening the link will only see your player ID. You can change this in Account Settings.</BrandNote>
          ) : null}
          <div className="overflow-x-auto">
            <div className="mx-auto" style={{ width: CARD_WIDTH }}>
              <PlayerShareCard ref={cardRef} data={data} />
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
