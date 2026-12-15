import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";

// Display names for a handful of user ids — e.g. a match scorer picked from
// outside the game/tournament (via Select Scorer's search), who isn't in
// the members list the card already has names for.
export function useProfileNames(ids: (string | null | undefined)[]) {
  const unique = [...new Set(ids.filter((id): id is string => !!id))].sort();
  return useQuery({
    queryKey: ["profileNames", unique],
    enabled: unique.length > 0,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name").in("id", unique);
      if (error) throw new Error(error.message);
      return new Map(((data ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name ?? "Player"]));
    },
  });
}
