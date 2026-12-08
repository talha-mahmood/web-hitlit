import { useCallback, useEffect, useMemo, useState } from "react";

// Listing pages show their cards a page at a time: the first `pageSize`
// cards, then `pageSize` more each time the list is scrolled near its end
// (FlatList onEndReached) — instead of putting every card in the list at once.
// The data itself is unchanged; only how much of it is on screen.
export function useIncrementalList<T>(items: readonly T[] | null | undefined, pageSize = 10, resetKey?: unknown) {
  const [count, setCount] = useState(pageSize);
  const total = items?.length ?? 0;

  // A new search / filter starts again from the first page.
  useEffect(() => {
    setCount(pageSize);
  }, [resetKey, pageSize]);

  const visible = useMemo(() => (items ?? []).slice(0, count), [items, count]);
  const hasMore = count < total;
  const loadMore = useCallback(() => {
    setCount((c) => (c < total ? c + pageSize : c));
  }, [total, pageSize]);

  return { visible, hasMore, loadMore };
}
