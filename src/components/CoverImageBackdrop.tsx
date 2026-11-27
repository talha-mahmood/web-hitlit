import { View } from "react-native";
import Image from "./images/OptimizedImage";
import { IMAGE_SIZES } from "../constants/imageSizes";

// The cover photo uploaded on a Create Team / Club / Training Camp / Game /
// Tournament / Event form, filling the detail page's top banner behind its
// title, chips and tabs. Each banner already lays its own dark gradient on
// top, so text stays readable over any photo.
export default function CoverImageBackdrop({ uri }: { uri: string }) {
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, overflow: "hidden" }}>
      <Image
        source={{ uri }}
        variant={IMAGE_SIZES.game.cover}
        resizeMode="cover"
        style={{ width: "100%", height: "100%" }}
      />
    </View>
  );
}
