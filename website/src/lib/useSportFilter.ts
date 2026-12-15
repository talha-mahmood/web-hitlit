import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { useGlobalSportFilter } from "@app/store/sportFilterStore";

// The site-wide, saved sport filter for a browse page: picking a sport on
// any page applies it on all of them. A link with ?sport=<id> selects that
// sport; changing the filter afterwards drops the parameter.
export function useSportFilter(): [string | undefined, (id: string | undefined) => void] {
  const [sportId, setSportId] = useGlobalSportFilter();
  const [params, setParams] = useSearchParams();
  const linked = params.get("sport");
  useEffect(() => {
    if (linked) setSportId(linked);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linked]);
  const change = (id: string | undefined) => {
    setSportId(id);
    if (!linked) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("sport");
        return next;
      },
      { replace: true, preventScrollReset: true, state: window.history.state?.usr }
    );
  };
  return [sportId, change];
}
