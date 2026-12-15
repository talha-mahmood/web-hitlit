import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { classifyRequestError, TIMEOUT_USER_MESSAGE } from "@app/lib/network/requestTimeout";
import { Ionicon } from "./icons/Icon";

const AUTO_HIDE_MS = 12_000;

// Port of the app's RequestErrorBanner: one banner per burst of timed-out or
// offline requests, with a Retry that refetches only the failed queries.
export default function RequestErrorBanner() {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<"timeout" | "offline" | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "error" || event.query.getObserversCount() === 0) return;
      const errorKind = classifyRequestError(event.query.state.error);
      if (errorKind !== "timeout" && errorKind !== "offline") return;
      setKind((prev) => (prev === "timeout" || errorKind === "timeout" ? "timeout" : "offline"));
      if (hideTimer.current) clearTimeout(hideTimer.current);
      hideTimer.current = setTimeout(() => setKind(null), AUTO_HIDE_MS);
    });
    return () => {
      unsubscribe();
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [queryClient]);

  if (!kind) return null;

  const retry = () => {
    setKind(null);
    void queryClient.refetchQueries({ type: "active", predicate: (q) => q.state.status === "error" });
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+8px)] z-[1000] flex justify-center px-3.5">
      <div role="alert" className="pointer-events-auto flex w-full max-w-[520px] items-center gap-2.5 rounded-2xl border border-white/10 bg-[#0B0B14] py-2 pl-3.5 pr-2 shadow-hero">
        <Ionicon name={kind === "timeout" ? "time-outline" : "cloud-offline-outline"} size={18} color="#FF5A1F" />
        <p className="flex-1 text-[12.5px] leading-[17px] text-[#F4F3F0]">
          {kind === "timeout" ? TIMEOUT_USER_MESSAGE : "You're offline. Please check your internet connection."}
        </p>
        <button type="button" onClick={retry} className="h-8 rounded-[10px] bg-[#FF5A1F] px-3 text-[12.5px] font-extrabold text-[#0B0B14]">
          Retry
        </button>
        <button type="button" onClick={() => setKind(null)} aria-label="Dismiss" className="p-1">
          <Ionicon name="close" size={16} color="rgba(255,255,255,0.6)" />
        </button>
      </div>
    </div>
  );
}
