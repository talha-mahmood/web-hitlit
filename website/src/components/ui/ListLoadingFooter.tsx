import { useEffect, useRef } from "react";
import Spinner from "./Spinner";

// Web port of the app's ListLoadingFooter + FlatList onEndReached: sits at
// the bottom of a listing page and, once it scrolls into view, asks for the
// next page of cards (see useIncrementalList). Shows a small spinner while
// more cards are on their way; renders nothing when the list is complete.
// `count`: how many cards are showing — a new observer after each page, so
// a footer that's still in view asks again.
export default function ListLoadingFooter({ hasMore, onLoadMore, count }: { hasMore: boolean; onLoadMore: () => void; count: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const loadRef = useRef(onLoadMore);
  loadRef.current = onLoadMore;
  useEffect(() => {
    const el = ref.current;
    if (!hasMore || !el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadRef.current(), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, count]);
  if (!hasMore) return null;
  return (
    <div ref={ref} className="flex justify-center py-4">
      <Spinner />
    </div>
  );
}
