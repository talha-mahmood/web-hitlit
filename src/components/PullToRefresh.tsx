import { useEffect, useRef, useState } from "react";
import { RefreshControl, type RefreshControlProps } from "react-native";

// RefreshControl that only shows its spinner for a refresh the user actually
// pulled for. Screens pass a query's `isRefetching` as `refreshing`, which is
// also true for every background refetch (returning to a screen, focus,
// realtime invalidation) — with a plain RefreshControl that drew the white
// spinner floating over the first card each time a list was reopened.
//
// After a pull the spinner stays up until the refetch it started has
// finished (refreshing went true and back to false), with a short safety
// timeout in case `refreshing` never flips (e.g. nothing needed refetching).
export default function PullToRefresh({ refreshing, onRefresh, ...rest }: RefreshControlProps) {
  const [pulled, setPulled] = useState(false);
  const sawRefreshing = useRef(false);

  useEffect(() => {
    if (!pulled) return;
    if (refreshing) {
      sawRefreshing.current = true;
    } else if (sawRefreshing.current) {
      setPulled(false);
    }
  }, [refreshing, pulled]);

  useEffect(() => {
    if (!pulled) return;
    const timer = setTimeout(() => setPulled(false), 5000);
    return () => clearTimeout(timer);
  }, [pulled]);

  return (
    <RefreshControl
      {...rest}
      refreshing={pulled}
      onRefresh={() => {
        sawRefreshing.current = false;
        setPulled(true);
        onRefresh?.();
      }}
    />
  );
}
