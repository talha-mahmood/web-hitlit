import "./global.css";
import "./src/lib/alertPolyfill";
import "./src/lib/activityIndicatorPolyfill";
import { BRAND_FONTS } from "./src/lib/fontPolyfill";
import { View } from "react-native";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RootNavigator from "./src/navigation/RootNavigator";
import CustomAlertHost from "./src/components/CustomAlertHost";
import AppUpdatePrompt from "./src/components/AppUpdatePrompt";
import RequestErrorBanner from "./src/components/RequestErrorBanner";
import { classifyRequestError } from "./src/lib/network/requestTimeout";
import { getResolvedTheme, useThemeStore } from "./src/store/themeStore";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // One automatic retry for a dropped connection / server hiccup, as
      // before. A request that already hit the 30 s time limit (or was
      // cancelled) isn't retried automatically — the loading state ends
      // right away and RequestErrorBanner offers Retry instead, so a screen
      // never sits loading for minutes.
      retry: (failureCount, error) => {
        const kind = classifyRequestError(error);
        if (kind === "timeout" || kind === "cancelled") return false;
        return failureCount < 1;
      },
    },
  },
});

export default function App() {
  const [fontsLoaded, fontError] = useFonts(BRAND_FONTS);
  const preference = useThemeStore((s) => s.preference);
  const systemTheme = useThemeStore((s) => s.systemTheme);
  const isLight = getResolvedTheme({ ...useThemeStore.getState(), preference, systemTheme }) === "light";

  // Hold the first render until the brand fonts are ready so text never flashes in
  // the system font first. If loading somehow fails, fall through rather
  // than leave the app on a blank screen (text then uses the system font).
  if (!fontsLoaded && !fontError) {
    return <View style={{ flex: 1, backgroundColor: "#0B0B14" }} />;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <RootNavigator />
          <CustomAlertHost />
          <RequestErrorBanner />
          <AppUpdatePrompt />
          <StatusBar style={isLight ? "dark" : "light"} />
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

