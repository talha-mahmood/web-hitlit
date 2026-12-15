// Central design tokens for the app. Keep colors/spacing here so screens stay consistent.
// NativeWind variables let the shared utility classes respond to a runtime
// theme change without creating parallel screen implementations.
export const themePalettes = {
  // HitLit 2.0 brand — Obsidian base, Blaze orange action colour.
  dark: {
    app: "#0B0B14", surface: "#14141F", surfaceRaised: "#1E1E2C", border: "#2A2A3B",
    ink: "#F4F3F0", muted: "#9A9AB2", primary: "#FF5A1F", primaryDark: "#FF7A45", primaryDeep: "#C2370A", primaryLight: "#3A1609",
    surfaceOverlay: "#232333", surfaceSelection: "#1A1A27", inkSecondary: "#D4D4E0", dangerLight: "#3A1219", warningLight: "#3A2E0B",
    infoLight: "#131C42", purpleLight: "#261C3B", imageCanvas: "#F4F3F0",
  },
  light: {
    app: "#F4F3F0", surface: "#FFFFFF", surfaceRaised: "#ECEAE4", border: "#E4E2DC",
    ink: "#0B0B14", muted: "#5E5E73", primary: "#FF5A1F", primaryDark: "#C2370A", primaryDeep: "#9E2C07", primaryLight: "#FFE8DE",
    surfaceOverlay: "#ECEAE4", surfaceSelection: "#F0EEE9", inkSecondary: "#34344A", dangerLight: "#FDECEF", warningLight: "#FFF4D1",
    infoLight: "#E5EBFF", purpleLight: "#F3EEFF", imageCanvas: "#FFFFFF",
  },
} as const;

type Palette = { [K in keyof (typeof themePalettes)["dark"]]: string };
let activePalette: Palette = themePalettes.light;

export function setActiveThemePalette(theme: keyof typeof themePalettes) {
  activePalette = themePalettes[theme];
}

const isLightTheme = () => activePalette === themePalettes.light;

export const colors = {
  get primary() { return activePalette.primary; },
  get primaryDark() { return activePalette.primaryDark; },
  get primaryDeep() { return activePalette.primaryDeep; },
  get primaryLight() { return activePalette.primaryLight; },
  get ink() { return activePalette.ink; },
  get muted() { return activePalette.muted; },
  get border() { return activePalette.border; },
  get background() { return activePalette.app; },
  get surface() { return activePalette.surface; },
  get surfaceRaised() { return activePalette.surfaceRaised; },
  get surfaceOverlay() { return activePalette.surfaceOverlay; },
  get surfaceSelection() { return activePalette.surfaceSelection; },
  get inkSecondary() { return activePalette.inkSecondary; },
  get dangerLight() { return activePalette.dangerLight; },
  get warningLight() { return activePalette.warningLight; },
  get infoLight() { return activePalette.infoLight; },
  get purpleLight() { return activePalette.purpleLight; },
  get imageCanvas() { return activePalette.imageCanvas; },
  danger: "#EF4444",
  warning: "#F59E0B",
  // Fixed brand colours (same in both themes).
  obsidian: "#0B0B14",
  blaze: "#FF5A1F",
  ember: "#FFC21A",
  court: "#2F5BFF",
  chalk: "#F4F3F0",
  // Text/icon colour on a Blaze fill — the brand never puts white on Blaze.
  onPrimary: "#0B0B14",
  // Header banners: Obsidian in light mode; a lighter raised slate in dark
  // mode so the banner never blends into the near-black page.
  get header() { return isLightTheme() ? "#0B0B14" : "#232338"; },
  // Hero banners on detail screens: Obsidian (slate in dark mode) with a
  // Blaze "floodlight" glow in the far corner. White text sits on it.
  // Brandbook "Blaze Sunset": the sun at sunset — golden amber through warm
  // orange to deep red-orange, 135° (top-left → bottom-right).
  sunset: ["#FFC049", "#FF8A2A", "#F2541D", "#D93A16"] as const,
  sunsetLocations: [0, 0.42, 0.78, 1] as const,
  get heroGradient(): [string, string, string] { return isLightTheme() ? ["#0B0B14", "#1A1A28", "#7A2A0E"] : ["#2C2C44", "#1E1E30", "#7A2A0E"]; },
  // Pop-ups and bottom sheets: white in light mode; a raised slate in dark
  // mode so they lift off the page.
  get dialog() { return isLightTheme() ? "#FFFFFF" : "#1E1E30"; },
  get dialogBorder() { return isLightTheme() ? "transparent" : "rgba(255,255,255,0.10)"; },
  get headerEdge() { return isLightTheme() ? "transparent" : "rgba(255,90,31,0.55)"; },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

// Soft "lifted" shadow for list/detail cards — background stays white, this
// just gives flat bordered boxes some depth. Spread into a card's style prop
// alongside its existing className.
export const cardShadow = {
  shadowColor: "#000000",
  get shadowOffset() { return { width: 0, height: isLightTheme() ? 2 : 4 }; },
  get shadowOpacity() { return isLightTheme() ? 0.08 : 0.22; },
  get shadowRadius() { return isLightTheme() ? 6 : 10; },
  get elevation() { return isLightTheme() ? 2 : 4; },
};

// The Squads and Games/Tournaments list cards share this one minimum height
// (each is laid out as the same five rows: name, location, a people/rating
// line, a badge line, and a skill/price line) so the two lists read as the
// same size of card. (Venues' own list card scales its photo banner with
// screen width instead of using this — see VenuesListScreen.)
export const LIST_CARD_MIN_HEIGHT = 146;

// Heavier variant for large, singular, centered hero cards (auth screens,
// modals) — same recipe as the login screen's card.
export const heroShadow = {
  shadowColor: "#000000",
  get shadowOffset() { return { width: 0, height: isLightTheme() ? 6 : 10 }; },
  get shadowOpacity() { return isLightTheme() ? 0.10 : 0.18; },
  get shadowRadius() { return isLightTheme() ? 14 : 20; },
  get elevation() { return isLightTheme() ? 4 : 8; },
};

// Tinted shadow for primary (green) CTA buttons — gives them a bit of lift
// instead of sitting flush with the page.
export const primaryButtonShadow = {
  get shadowColor() { return colors.primary; },
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.25,
  shadowRadius: 8,
  elevation: 3,
};
