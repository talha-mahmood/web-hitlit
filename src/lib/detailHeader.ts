import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// One header size for every details page (venue, game, tournament, team /
// club / training camp, event): the venue listing card's photo height
// (36% of the screen width, see VenuesListScreen) below the status bar.
export const DETAIL_IMAGE_RATIO = 0.36;

// Tournament details use a taller header so the uploaded banner image
// shows properly.
export const TOURNAMENT_DETAIL_IMAGE_RATIO = 0.5;

export function useDetailHeaderHeight(ratio: number = DETAIL_IMAGE_RATIO): number {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return Math.round(width * ratio) + insets.top;
}
