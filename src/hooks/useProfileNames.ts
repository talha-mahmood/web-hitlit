import { useQuery } from "@tanstack/react-query";
import { supabase } from "../lib/supabase";

// Display names for a handful of user ids (profiles are publicly readable)
// — used where a picked user may not be in any list already on screen,
// e.g. a match scorer chosen from the whole app rather than the members.
export function useProfileNames(userIds: (string | null | undefined)[]) {
  const ids = Array.from(new Set(userIds.filter((id): id is string => !!id))).sort();
  return useQuery({
    queryKey: ["profileNames", ids],
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, full_name").in("id", ids);
      if (error) throw new Error(error.message);
      return new Map((data ?? []).map((p) => [p.id, p.full_name ?? "Player"]));
    },
  });
}
