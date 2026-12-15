import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchSports, type Sport } from "../lib/api/sports";

// The sports list is saved on the device after every fetch, so anything that
// shows sport cards (Home's sport tiles, the Create popups' sport picker…)
// can draw them from the saved copy straight away — then the fresh list
// from Supabase replaces it as soon as it arrives.
const STORAGE_KEY = "hitlit.sports.v1";
let savedSports: Sport[] | null = null;
let savedLoaded = false;
const waiting = new Set<() => void>();

function loadSavedSports() {
  if (savedLoaded) return;
  savedLoaded = true;
  AsyncStorage.getItem(STORAGE_KEY)
    .then((raw) => {
      if (raw) savedSports = JSON.parse(raw) as Sport[];
    })
    .catch(() => {})
    .finally(() => {
      waiting.forEach((fn) => fn());
      waiting.clear();
    });
}
loadSavedSports();

async function fetchAndSaveSports(): Promise<Sport[]> {
  const sports = await fetchSports();
  savedSports = sports;
  void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sports)).catch(() => {});
  return sports;
}

export function useSports() {
  // Re-render once the saved copy has been read (first launch of the JS only).
  const [, setTick] = useState(0);
  useEffect(() => {
    if (savedSports) return;
    const fn = () => setTick((t) => t + 1);
    waiting.add(fn);
    return () => {
      waiting.delete(fn);
    };
  }, []);
  return useQuery({
    queryKey: ["sports"],
    queryFn: fetchAndSaveSports,
    staleTime: 60 * 60 * 1000, // sports list rarely changes
    placeholderData: savedSports ?? undefined,
  });
}
