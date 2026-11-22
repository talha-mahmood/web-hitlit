// Google Play flags features Android *implies* from other manifest entries
// as hard requirements, which hides the app from devices without them:
//   - android.hardware.screen.portrait  ← implied by orientation: "portrait"
//   - android.hardware.wifi             ← implied by ACCESS_WIFI_STATE
// The app works without either (it stays portrait-locked where supported,
// and runs fine on mobile data), so declare them explicitly as optional.
const { withAndroidManifest } = require("expo/config-plugins");

const OPTIONAL_FEATURES = ["android.hardware.screen.portrait", "android.hardware.wifi"];

module.exports = function withOptionalHardwareFeatures(config) {
  return withAndroidManifest(config, (cfg) => {
    const manifest = cfg.modResults.manifest;
    const features = (manifest["uses-feature"] = manifest["uses-feature"] ?? []);
    for (const name of OPTIONAL_FEATURES) {
      const existing = features.find((f) => f.$?.["android:name"] === name);
      if (existing) existing.$["android:required"] = "false";
      else features.push({ $: { "android:name": name, "android:required": "false" } });
    }
    return cfg;
  });
};
