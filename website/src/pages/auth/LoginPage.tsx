import { useEffect, useRef, useState } from "react";
import { GOOGLE_BUTTON_ENABLED, promptGoogleSignIn, renderGoogleButton } from "@/lib/googleIdentity";
import { useNavigate } from "react-router";
import { colors } from "@app/constants/theme";
import { paths } from "@/routes/paths";
import { peekReturnTo } from "@/routes/returnTo";
import { signInWithGoogle } from "@app/lib/googleAuth";
import { signInWithApple } from "@app/lib/appleAuth";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import Spinner from "@/components/ui/Spinner";
import { Ionicon } from "@/components/icons/Icon";
import GoogleIcon from "@/components/GoogleIcon";
import Modal from "@/components/ui/Modal";
import TermsContent from "@/components/onboarding/TermsContent";
import SiteFooter from "@/components/site/SiteFooter";
import ThemeToggle from "@/components/ThemeToggle";
import { getResolvedTheme, useThemeStore } from "@app/store/themeStore";
import { useLoginIntentStore, type LoginIntent } from "@app/store/loginIntentStore";
import BrandMark from "@/components/site/BrandMark";
import { Blaze, Meta, ScreenPhone, StoreButtons } from "@/components/landing/LandingParts";
import screenHome from "@/assets/web/app/screen-home.webp";
import screenVenues from "@/assets/web/app/screen-venues.webp";
import screenScorecard from "@/assets/web/app/screen-scorecard.webp";
import { AppSection, FactsStrip, FaqSection, FeaturesSection, SportMarquee, SportsShowcase, StepsSection } from "@/components/landing/LandingSections";
import { usePageProgress } from "@/components/landing/useScroll";
import cricketArt from "@/assets/web/sport-outdoor-cricket.webp";
import footballArt from "@/assets/web/sport-football.webp";
import padelArt from "@/assets/web/sport-padel.webp";
import tennisArt from "@/assets/web/sport-tennis.webp";

const APPLE_ENABLED = import.meta.env.VITE_ENABLE_APPLE_SIGNIN === "true";

const NAV: { href: string; label: string }[] = [
  { href: "#sports", label: "Sports" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#the-app", label: "The app" },
  { href: "#features", label: "Features" },
  { href: "#faq", label: "FAQ" },
];

const HERO_SPORTS = [cricketArt, footballArt, padelArt, tennisArt];

// The public landing page. The hero carries the app's LoginScreen sign-in
// actions (Google CTA, Apple when enabled, terms line) next to real app
// screenshots, followed by the sports, how it works, the app, features, FAQ and a
// final call to action (sections in components/landing).
export default function LoginPage() {
  const [isSigningIn, setIsSigningIn] = useState<"google" | "apple" | null>(null);
  const [termsOpen, setTermsOpen] = useState(false);
  // "Login as User" (default) / "Login as Venue Owner", remembered across the
  // sign-in round trip; RootGate sends a not-yet-approved owner to the venue
  // request flow.
  const [loginAs, setLoginAs] = useState<LoginIntent>("user");
  const loginAsRef = useRef(loginAs);
  loginAsRef.current = loginAs;
  const setIntent = useLoginIntentStore((s) => s.setIntent);

  const preference = useThemeStore((s) => s.preference);
  const systemTheme = useThemeStore((s) => s.systemTheme);
  const theme = getResolvedTheme({ ...useThemeStore.getState(), preference, systemTheme });
  const pageProgress = usePageProgress();

  // Coming back from a failed/cancelled OAuth attempt: surface the
  // provider's message once, then clean the URL. Any other URL (a deep link
  // the visitor opened) is left as-is so they land on it after signing in.
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const description = params.get("error_description") ?? hash.get("error_description");
    if (window.location.pathname === paths.authCallback || description) {
      navigate(peekReturnTo() ?? paths.home, { replace: true });
    }
    if (description && !/cancel|denied/i.test(description)) {
      Alert.alert("Sign-in failed", description.replace(/\+/g, " "));
    }
  }, [navigate]);

  const handleSignIn = async (provider: "google" | "apple") => {
    setIntent(loginAs);
    setIsSigningIn(provider);
    try {
      await (provider === "google" ? signInWithGoogle() : signInWithApple());
      // The browser is now redirecting to the provider.
    } catch (err) {
      Alert.alert("Sign-in failed", getFriendlyErrorMessage(err, "Something went wrong. Please try again."));
      setIsSigningIn(null);
    }
  };

  // Google's own button (see lib/googleIdentity): Google then names this
  // site, not the Supabase project, on its account chooser. If Google's
  // script can't load or Google won't show the button for this origin, the
  // card falls back to the redirect sign-in button.
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [googleButtonFailed, setGoogleButtonFailed] = useState(false);
  const [googleButtonShown, setGoogleButtonShown] = useState(false);
  const useGoogleButton = GOOGLE_BUTTON_ENABLED && !googleButtonFailed;
  useEffect(() => {
    const el = googleButtonRef.current;
    if (!GOOGLE_BUTTON_ENABLED || !el) return;
    renderGoogleButton(el, {
      theme: theme === "light" ? "light" : "dark",
      width: el.clientWidth,
      onStart: () => {
        setIntent(loginAsRef.current);
        setIsSigningIn("google");
      },
      onError: (err) => {
        Alert.alert("Sign-in failed", getFriendlyErrorMessage(err, "Something went wrong. Please try again."));
        setIsSigningIn(null);
      },
    })
      .then(() => setGoogleButtonShown(true))
      .catch(() => setGoogleButtonFailed(true));
  }, [theme, setIntent]);

  // The hero's sign-in buttons (Google, plus Apple when enabled) and the
  // terms link: the app's LoginScreen actions, without the card around them.
  const signInActions = (
    <div id="sign-in" className="w-full max-w-[360px] scroll-mt-28">
      <div role="tablist" aria-label="Login as" className="mb-3 flex items-center gap-2">
        {(
          [
            { key: "user", label: "Login as User", icon: "person" },
            { key: "owner", label: "Login as Venue Owner", icon: "business" },
          ] as const
        ).map((tab) => {
          const selected = loginAs === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              disabled={!!isSigningIn}
              onClick={() => setLoginAs(tab.key)}
              className={`press flex h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border-[1.5px] px-2 font-sans-only text-[12.5px] transition ${tab.key === "user" ? "flex-1" : "flex-[1.3]"} ${selected ? "border-transparent bg-brand font-bold text-obsidian" : "border-border bg-surface font-semibold text-muted hover:text-ink"}`}
            >
              <Ionicon name={tab.icon} size={15} color={selected ? "#0B0B14" : colors.muted} />
              {tab.label}
            </button>
          );
        })}
      </div>
      {loginAs === "owner" && <p className="mb-3 text-sm text-muted">List your venue on HitLit: sign in, add your venue's details and send it for approval.</p>}

      {/* The green button is always what's seen. Once Google shows its own
          button for this site, that button sits invisibly on top and takes
          the click (so Google names this site); until then, or if Google
          won't, the green button signs in through the Supabase redirect. */}
      <div className="group relative w-full">
        <button
          type="button"
          onClick={() => handleSignIn("google")}
          disabled={!!isSigningIn}
          tabIndex={googleButtonShown ? -1 : undefined}
          aria-hidden={googleButtonShown || undefined}
          className="press flex w-full items-center justify-center gap-3 rounded-xl bg-brand py-3.5 shadow-cta transition hover:brightness-110 group-hover:brightness-110 group-focus-within:ring-2 group-focus-within:ring-primary group-focus-within:ring-offset-2 group-focus-within:ring-offset-surface disabled:opacity-70"
        >
          {isSigningIn === "google" ? (
            <Spinner color="white" />
          ) : (
            <>
              <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full bg-surface">
                <GoogleIcon size={16} />
              </span>
              <span className="text-base font-semibold text-white">Sign In with Google</span>
            </>
          )}
        </button>
        {useGoogleButton && (
          <div
            className={`absolute inset-0 overflow-hidden rounded-xl opacity-[0.01] ${googleButtonShown && !isSigningIn ? "" : "pointer-events-none"}`}
          >
            <div ref={googleButtonRef} id="google-signin-button" className="flex h-full w-full origin-center scale-y-[1.35] items-center justify-center" />
          </div>
        )}
      </div>

      {APPLE_ENABLED && (
        <button
          type="button"
          onClick={() => handleSignIn("apple")}
          disabled={!!isSigningIn}
          className="press mt-3 flex h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-black text-white hover:bg-neutral-900 disabled:opacity-70"
        >
          {isSigningIn === "apple" ? (
            <Spinner color="white" />
          ) : (
            <>
              <Ionicon name="logo-apple" size={20} color="white" />
              <span className="text-base font-semibold">Sign in with Apple</span>
            </>
          )}
        </button>
      )}

      {/* Terms are readable here; acceptance is recorded right after sign-in. */}
      <button type="button" onClick={() => setTermsOpen(true)} className="mt-3 text-left text-xs font-bold text-primary hover:underline">
        View Terms of Service and Privacy Policy
      </button>
    </div>
  );

  // Header "Sign in": with Google as the only provider it signs in straight
  // away (scrolling to buttons that are already on screen looks like nothing
  // happened). With Apple enabled too, it takes you to the hero buttons to
  // choose. With Google's own button, which can only be opened by clicking
  // it, this brings the buttons into view and asks Google for its prompt.
  const headerSignIn = () => {
    if (!APPLE_ENABLED && !googleButtonShown) return handleSignIn("google");
    const card = document.getElementById("sign-in");
    card?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (googleButtonShown) return promptGoogleSignIn();
    card?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  };

  const faq = [
    {
      q: "What is HitLit?",
      a: "HitLit is your city's sports community in one app. Find players and squads, join games and tournaments, discover courts and turfs near you, challenge other teams and keep live scorecards, all from one account.",
    },
    {
      q: "Which sports can I play and score?",
      a: "Cricket, football, padel, tennis, badminton, pickleball and table tennis. Each has its own live scorecard with the real rules of the game.",
    },
    {
      q: "Is HitLit free?",
      a: "Yes. Downloading the app and signing up are free. Venues set their own prices for bookings.",
    },
    {
      q: "How do I sign in?",
      a: APPLE_ENABLED
        ? "Sign in with your Google or Apple account. There is no separate password to remember."
        : "Sign in with your Google account. There is no separate password to remember.",
    },
    {
      q: "Is there a mobile app?",
      a: "Yes. HitLit is on the App Store and Google Play, and the same account works on the website and in the app.",
    },
    {
      q: "How is my data used?",
      a: (
        <>
          Only to run HitLit for you and the people you play with. Read the details in our{" "}
          <a href="/privacy" className="font-semibold text-primary-dark underline-offset-2 hover:underline">
            Privacy Policy
          </a>
          .
        </>
      ),
    },
  ];

  return (
    // Wider content column than the app pages, so big screens have no large
    // side gaps (header, sections and footer all share it).
    <div className="flex min-h-dvh flex-col bg-app lg:[&_.site-container]:max-w-[1600px] lg:[&_.site-container]:px-12">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-surface/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="site-container flex h-16 items-center gap-4 lg:h-[72px]">
          <a href="/" className="flex items-center gap-2.5" aria-label="HitLit home">
            <BrandMark size={36} />
            <span className="text-[26px] font-display font-black leading-none text-ink">
              Hit<span className="text-blaze">Lit</span>
            </span>
          </a>
          <nav aria-label="Main" className="ml-8 hidden items-center gap-1 lg:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="rounded-xl px-3.5 py-2 text-[15px] font-semibold text-ink-secondary transition-colors hover:bg-gray-50 hover:text-ink">
                {n.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <ThemeToggle />
            <button
              type="button"
              onClick={headerSignIn}
              disabled={!!isSigningIn}
              className="press flex min-w-[88px] items-center justify-center rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white shadow-cta transition hover:brightness-110 disabled:opacity-70"
            >
              {isSigningIn ? <Spinner size={18} color="white" /> : "Sign in"}
            </button>
          </div>
        </div>
        {/* Reading progress along the bottom of the header. */}
        <div aria-hidden className="absolute inset-x-0 bottom-[-1px] h-[2px]">
          <div className="h-full origin-left bg-brand" style={{ transform: `scaleX(${pageProgress})` }} />
        </div>
      </header>

      <main className="flex-1">
        {/* ── Hero ── */}
        <section className="relative isolate overflow-hidden">
          <div aria-hidden className="absolute inset-0 -z-10">
            <div className="absolute -right-32 -top-40 h-[620px] w-[620px] rounded-full bg-blaze/20 blur-[140px]" />
            <div className="absolute -bottom-40 -left-40 h-[420px] w-[420px] rounded-full bg-ember/10 blur-[120px]" />
          </div>

          <div className="site-container pb-16 pt-8 sm:pt-10 lg:pb-24">
            <div className="flex items-center justify-between gap-6">
              <Meta>Find · Play · Compete</Meta>
              <Meta className="hidden sm:block">Your city's sports community</Meta>
            </div>

            <div className="mt-8 grid items-center gap-12 lg:mt-10 lg:grid-cols-[1.15fr_1fr]">
              <div className="animate-fadeUp">
                <p className="inline-flex items-center gap-2.5 rounded-full border border-border bg-surface/70 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.2em] text-ink-secondary backdrop-blur">
                  <span className="h-2 w-2 rounded-full bg-blaze" />
                  New · On iOS &amp; Android
                </p>
                <h1 className="mt-6 font-display text-[64px] font-black uppercase italic leading-[0.86] text-ink sm:text-[96px] lg:text-[118px]">
                  Find your game.
                  <br />
                  Play it <Blaze>live.</Blaze>
                </h1>
                <p className="mt-6 max-w-xl text-[17px] leading-relaxed text-ink-secondary sm:text-xl">
                  Find players and squads, join games and tournaments, book courts and turfs near you, and keep live scorecards, all from one account.
                </p>
                <div className="mt-8">{signInActions}</div>
                <StoreButtons className="mt-6" />
                <div className="mt-8 flex items-center gap-4">
                  <div className="flex -space-x-3">
                    {HERO_SPORTS.map((src) => (
                      <span key={src} className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#3A1609] to-[#14141F] p-2 ring-[3px] ring-app">
                        <img src={src} alt="" className="h-full w-full object-contain" />
                      </span>
                    ))}
                  </div>
                  <p className="text-sm text-muted">
                    <span className="font-bold text-ink">7 sports</span> · one account · free to join
                  </p>
                </div>
              </div>

              {/* Real screenshots of the app: home in front, venues and the
                  scorecard fanned out behind it (one phone on small screens). */}
              <div className="relative mx-auto h-[600px] w-full max-w-[560px] sm:h-[640px]">
                <ScreenPhone src={screenVenues} alt="HitLit app: venues" eager className="absolute left-0 top-16 hidden w-[230px] -rotate-[8deg] sm:block" />
                <ScreenPhone src={screenScorecard} alt="HitLit app: scorecard" eager className="absolute right-0 top-16 hidden w-[230px] rotate-[8deg] sm:block" />
                <ScreenPhone src={screenHome} alt="HitLit app: home" eager className="absolute left-1/2 top-0 w-[270px] -translate-x-1/2" />
              </div>
            </div>
          </div>
        </section>

        <FactsStrip />
        <SportMarquee />
        <SportsShowcase />
        <StepsSection />
        <AppSection />
        <FeaturesSection />
        <FaqSection items={faq} />

        {/* ── Final call to action ── */}
        <section className="relative isolate overflow-hidden border-t border-border bg-surface py-20 lg:py-28">
          <div aria-hidden className="absolute left-1/2 top-1/2 -z-10 h-[520px] w-[900px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blaze/15 blur-[140px]" />
          <div className="site-container flex flex-col items-center text-center">
            <BrandMark size={72} />
            <h2 className="mt-6 font-display text-[72px] font-black uppercase italic leading-[0.85] text-ink sm:text-[120px] lg:text-[168px]">
              Game <Blaze>on.</Blaze>
            </h2>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-secondary sm:text-xl">
              Free on iOS, Android and the web. Sign in and find your next game in minutes.
            </p>
            <div className="mt-9 flex flex-col items-center gap-4">
              <button
                type="button"
                onClick={() => (googleButtonShown ? headerSignIn() : handleSignIn("google"))}
                disabled={!!isSigningIn}
                className="press inline-flex h-[58px] items-center gap-3 rounded-full bg-brand px-7 text-base font-bold text-obsidian shadow-cta transition hover:brightness-110 disabled:opacity-70"
              >
                <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full bg-white">
                  <GoogleIcon size={16} />
                </span>
                Get started with Google
              </button>
              <StoreButtons className="justify-center" />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter signedIn={false} />

      <Modal open={termsOpen} onClose={() => setTermsOpen(false)} title="Terms of Service">
        <TermsContent />
        <a href="/privacy" className="mt-5 block text-center text-sm font-semibold text-primary hover:underline">
          Read the full Privacy Policy
        </a>
      </Modal>
    </div>
  );
}
