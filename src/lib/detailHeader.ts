import { useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// One header size for every details page (venue, game, tournament, team /
// club / training camp, event): the venue listing card's photo height
// (36% of the screen width, see VenuesListScreen) below the status bar.
export const DETAIL_IMAGE_RATIO = 0.36;

export function useDetailHeaderHeight(): number {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return Math.round(width * DETAIL_IMAGE_RATIO) + insets.top;
}
