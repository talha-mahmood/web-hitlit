import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";

// Individual entry fees (Payment details → "Individual Entry Fee") for a
// batch of games / tournaments / groups / events, in one query — used by the
// listing cards' "Rs. X /player" footer. Entities without a fee are absent.
export function useEntryFees(ids: string[]) {
  const sorted = [...new Set(ids)].sort();
  return useQuery({
    queryKey: ["entryFees", sorted],
    enabled: sorted.length > 0,
    staleTime: 60_000,
    // A filter change asks for a new set of ids — keep showing the fees
    // already known (usually a superset) instead of blanking them meanwhile.
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const map = new Map<string, number>();
      // Chunked to keep the request URL short.
      for (let i = 0; i < sorted.length; i += 150) {
        const { data, error } = await supabase
          .from("entity_payment_details")
          .select("entity_id, individual_entry_fee")
          .in("entity_id", sorted.slice(i, i + 150))
          .gt("individual_entry_fee", 0);
        if (error) throw new Error(error.message);
        for (const row of data ?? []) {
          if (row.individual_entry_fee != null) map.set(row.entity_id, Number(row.individual_entry_fee));
        }
      }
      return map;
    },
  });
}
