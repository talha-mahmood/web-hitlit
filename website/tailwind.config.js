/** @type {import('tailwindcss').Config} */
// Same tokens as the mobile app's tailwind.config.js / src/constants/theme.ts.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Theme tokens are CSS variables (src/theme.css) that switch with the
      // light/dark theme, like the app's NativeWind vars. `white` stays a
      // literal white; card backgrounds use `surface`. HitLit 2.0 brand:
      // Obsidian base, Blaze (sunset gradient) action colour, Obsidian text
      // on Blaze fills (the brand never puts white on Blaze).
      colors: {
        primary: { DEFAULT: "rgb(var(--jz-primary) / <alpha-value>)", dark: "rgb(var(--jz-primary-dark) / <alpha-value>)", deep: "rgb(var(--jz-primary-deep) / <alpha-value>)", light: "rgb(var(--jz-primary-light) / <alpha-value>)" },
        // Header/hero banners: Obsidian (raised slate in dark mode), like the app's colors.header.
        banner: "rgb(var(--jz-header) / <alpha-value>)",
        sheet: "rgb(var(--jz-sheet) / <alpha-value>)",
        obsidian: "#0B0B14",
        blaze: { DEFAULT: "#FF5A1F", hot: "#FF7A45", deep: "#C2370A" },
        ember: "#FFC21A",
        court: "#2F5BFF",
        chalk: "#F4F3F0",
        "on-primary": "#0B0B14",
        ink: { DEFAULT: "rgb(var(--jz-ink) / <alpha-value>)", secondary: "rgb(var(--jz-ink-secondary) / <alpha-value>)" },
        muted: "rgb(var(--jz-muted) / <alpha-value>)",
        border: "rgb(var(--jz-border) / <alpha-value>)",
        app: "rgb(var(--jz-app) / <alpha-value>)",
        surface: { DEFAULT: "rgb(var(--jz-surface) / <alpha-value>)", raised: "rgb(var(--jz-surface-raised) / <alpha-value>)", overlay: "rgb(var(--jz-surface-overlay) / <alpha-value>)", selection: "rgb(var(--jz-surface-selection) / <alpha-value>)" },
        "image-canvas": "rgb(var(--jz-image-canvas) / <alpha-value>)",
        "jazba-white": "#F4F3F0",
        danger: { DEFAULT: "#EF4444", light: "rgb(var(--jz-danger-light) / <alpha-value>)" },
        warning: { DEFAULT: "#F59E0B", light: "rgb(var(--jz-warning-light) / <alpha-value>)" },
        "info-light": "rgb(var(--jz-info-light) / <alpha-value>)",
        "purple-light": "rgb(var(--jz-purple-light) / <alpha-value>)",
        gray: { 50: "rgb(var(--jz-gray-50) / <alpha-value>)", 100: "rgb(var(--jz-gray-100) / <alpha-value>)", 200: "rgb(var(--jz-gray-200) / <alpha-value>)", 300: "rgb(var(--jz-gray-300) / <alpha-value>)", 400: "rgb(var(--jz-gray-400) / <alpha-value>)", 500: "rgb(var(--jz-gray-500) / <alpha-value>)", 600: "rgb(var(--jz-gray-600) / <alpha-value>)", 700: "rgb(var(--jz-gray-700) / <alpha-value>)", 800: "rgb(var(--jz-gray-800) / <alpha-value>)", 900: "rgb(var(--jz-gray-900) / <alpha-value>)" },
        green: { 50: "rgb(var(--jz-green-50) / <alpha-value>)", 100: "rgb(var(--jz-green-100) / <alpha-value>)", 200: "rgb(var(--jz-green-200) / <alpha-value>)", 300: "rgb(var(--jz-green-300) / <alpha-value>)", 400: "rgb(var(--jz-green-400) / <alpha-value>)", 500: "rgb(var(--jz-green-500) / <alpha-value>)", 600: "rgb(var(--jz-green-600) / <alpha-value>)", 700: "rgb(var(--jz-green-700) / <alpha-value>)", 800: "rgb(var(--jz-green-800) / <alpha-value>)", 900: "rgb(var(--jz-green-900) / <alpha-value>)" },
        red: { 50: "rgb(var(--jz-red-50) / <alpha-value>)", 100: "rgb(var(--jz-red-100) / <alpha-value>)", 200: "rgb(var(--jz-red-200) / <alpha-value>)", 300: "rgb(var(--jz-red-300) / <alpha-value>)", 400: "rgb(var(--jz-red-400) / <alpha-value>)", 500: "rgb(var(--jz-red-500) / <alpha-value>)", 600: "rgb(var(--jz-red-600) / <alpha-value>)", 700: "rgb(var(--jz-red-700) / <alpha-value>)", 800: "rgb(var(--jz-red-800) / <alpha-value>)", 900: "rgb(var(--jz-red-900) / <alpha-value>)" },
        blue: { 50: "rgb(var(--jz-blue-50) / <alpha-value>)", 100: "rgb(var(--jz-blue-100) / <alpha-value>)", 200: "rgb(var(--jz-blue-200) / <alpha-value>)", 300: "rgb(var(--jz-blue-300) / <alpha-value>)", 400: "rgb(var(--jz-blue-400) / <alpha-value>)", 500: "rgb(var(--jz-blue-500) / <alpha-value>)", 600: "rgb(var(--jz-blue-600) / <alpha-value>)", 700: "rgb(var(--jz-blue-700) / <alpha-value>)", 800: "rgb(var(--jz-blue-800) / <alpha-value>)", 900: "rgb(var(--jz-blue-900) / <alpha-value>)" },
        orange: { 50: "rgb(var(--jz-orange-50) / <alpha-value>)", 100: "rgb(var(--jz-orange-100) / <alpha-value>)", 200: "rgb(var(--jz-orange-200) / <alpha-value>)", 300: "rgb(var(--jz-orange-300) / <alpha-value>)", 400: "rgb(var(--jz-orange-400) / <alpha-value>)", 500: "rgb(var(--jz-orange-500) / <alpha-value>)", 600: "rgb(var(--jz-orange-600) / <alpha-value>)", 700: "rgb(var(--jz-orange-700) / <alpha-value>)", 800: "rgb(var(--jz-orange-800) / <alpha-value>)", 900: "rgb(var(--jz-orange-900) / <alpha-value>)" },
        amber: { 50: "rgb(var(--jz-amber-50) / <alpha-value>)", 100: "rgb(var(--jz-amber-100) / <alpha-value>)", 200: "rgb(var(--jz-amber-200) / <alpha-value>)", 300: "rgb(var(--jz-amber-300) / <alpha-value>)", 400: "rgb(var(--jz-amber-400) / <alpha-value>)", 500: "rgb(var(--jz-amber-500) / <alpha-value>)", 600: "rgb(var(--jz-amber-600) / <alpha-value>)", 700: "rgb(var(--jz-amber-700) / <alpha-value>)", 800: "rgb(var(--jz-amber-800) / <alpha-value>)", 900: "rgb(var(--jz-amber-900) / <alpha-value>)" },
        purple: { 50: "rgb(var(--jz-purple-50) / <alpha-value>)", 100: "rgb(var(--jz-purple-100) / <alpha-value>)", 200: "rgb(var(--jz-purple-200) / <alpha-value>)", 300: "rgb(var(--jz-purple-300) / <alpha-value>)", 400: "rgb(var(--jz-purple-400) / <alpha-value>)", 500: "rgb(var(--jz-purple-500) / <alpha-value>)", 600: "rgb(var(--jz-purple-600) / <alpha-value>)", 700: "rgb(var(--jz-purple-700) / <alpha-value>)", 800: "rgb(var(--jz-purple-800) / <alpha-value>)", 900: "rgb(var(--jz-purple-900) / <alpha-value>)" },
      },
      // Inter for reading text; Barlow Condensed (italic, upper-case) for
      // headlines, scores and button labels — the app's fontPolyfill rules.
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ['"Barlow Condensed"', '"Arial Narrow"', "ui-sans-serif", "sans-serif"],
      },
      // Brandbook shape scale: tag 6, button 14, card 18, hero 28.
      borderRadius: { tag: "6px", btn: "14px", card: "18px", hero: "28px" },
      boxShadow: {
        // Light mode: one soft shadow (y6 · blur16 · 5%). In dark mode depth
        // comes from lighter surfaces, so the shadow is barely there.
        card: "0 6px 16px rgba(11, 11, 20, 0.05)",
        hero: "0 14px 34px rgba(11, 11, 20, 0.22)",
        cta: "0 8px 20px rgba(255, 90, 31, 0.32)",
        login: "0 18px 40px rgba(0, 0, 0, 0.30)",
        glow: "0 0 0 1px rgba(255, 90, 31, 0.35), 0 12px 32px rgba(255, 90, 31, 0.25)",
      },
      backgroundImage: {
        // Brandbook "Blaze Sunset": golden amber → warm orange → deep red-orange, 135°.
        brand: "linear-gradient(135deg, #FFC049 0%, #FF8A2A 42%, #F2541D 78%, #D93A16 100%)",
        // Detail-screen hero banners: Obsidian with a Blaze floodlight in the far corner (colors.heroGradient).
        hero: "radial-gradient(70% 90% at 100% 100%, rgba(255, 90, 31, 0.45), transparent 60%), linear-gradient(135deg, rgb(var(--jz-header)) 0%, #1A1A28 60%, #7A2A0E 140%)",
        // Diagonal "speed trails" texture used on banners.
        speed: "repeating-linear-gradient(-18deg, transparent 0 46px, rgba(255,255,255,0.035) 46px 48px)",
      },
      keyframes: {
        pulseSoft: { "0%,100%": { opacity: "0.45" }, "50%": { opacity: "0.9" } },
        dot: { "0%,100%": { opacity: "0.3", transform: "scale(1)" }, "50%": { opacity: "1", transform: "scale(1.35)" } },
        fadeUp: { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "none" } },
        fadeIn: { from: { opacity: "0" }, to: { opacity: "1" } },
        pop: { "0%": { transform: "scale(.94)", opacity: "0" }, "100%": { transform: "scale(1)", opacity: "1" } },
        // BlinkingEyeIcon: close-open, close-open, rest.
        blink: {
          "0%,4.3%,8.6%,100%": { transform: "scaleY(1)" },
          "2.1%,6.4%": { transform: "scaleY(0.1)" },
        },
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        // WavingHandIcon: four quick swings (~720ms), then a ~2.8s rest.
        wave: {
          "0%": { transform: "rotate(0)" },
          "5%": { transform: "rotate(20deg)" },
          "10%": { transform: "rotate(-14deg)" },
          "15%": { transform: "rotate(18deg)" },
          "20%,100%": { transform: "rotate(0)" },
        },
      },
      animation: {
        skeleton: "pulseSoft 1.4s ease-in-out infinite",
        dot: "dot 1.1s ease-in-out infinite",
        fadeUp: "fadeUp .25s ease-out both",
        // Loading indicators that only appear if loading takes a moment.
        fadeInLate: "fadeIn .2s ease-out .25s both",
        pop: "pop .18s ease-out both",
        wave: "wave 3.5s ease-in-out infinite",
        // Landing page sport marquee: two copies of the row slide by one width.
        marquee: "marquee 45s linear infinite",
        blink: "blink 4.2s linear infinite",
      },
    },
  },
  plugins: [],
};
