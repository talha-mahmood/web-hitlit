import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, Appearance, Platform, View } from "react-native";
import { vars } from "nativewind";
import * as SystemUI from "expo-system-ui";
import * as NavigationBar from "expo-navigation-bar";
import { NavigationContainer, DefaultTheme, createNavigationContainerRef, type ParamListBase, type NavigationAction } from "@react-navigation/native";
import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import * as Linking from "expo-linking";
import { registerForPushNotifications } from "../lib/pushNotifications";
import { useAuthStore } from "../store/authStore";
import { useProfileStore, isProfileComplete, termsAccepted } from "../store/profileStore";
import { initNetworkListener, useNetworkStore } from "../store/networkStore";
import { flushTournamentSyncQueue } from "../hooks/useTournamentMatches";
import SplashScreen from "../screens/SplashScreen";
import AuthNavigator from "./AuthNavigator";
import MainTabNavigator from "./MainTabNavigator";
import AdminNavigator from "./AdminNavigator";
import SuperAdminNavigator from "./SuperAdminNavigator";
import { claimManualPlayerIdentities } from "../lib/api/manualPlayers";
import CompleteDetailsScreen from "../screens/onboarding/CompleteDetailsScreen";
import AcceptTermsScreen from "../screens/onboarding/AcceptTermsScreen";
import AccountSuspendedScreen from "../screens/onboarding/AccountSuspendedScreen";
import { setActiveThemePalette, themePalettes } from "../constants/theme";
import { getResolvedTheme, hydrateThemePreference, useThemeStore } from "../store/themeStore";
import { hydrateSportFilter } from "../store/sportFilterStore";
import AppUpdateGate from "../components/AppUpdateGate";
import { hydrateLoginIntent, useLoginIntentStore } from "../store/loginIntentStore";
import VenueOwnerGateScreen from "../screens/auth/VenueOwnerGateScreen";
import InAppNotificationBanner from "../components/InAppNotificationBanner";
import { fetchNotificationById } from "../lib/api/notifications";
import { fetchGameDetail } from "../lib/api/games";
import { playerCodeFromSlug, resolvePlayerIdByCode } from "../lib/playerShare/playerLinks";
import { resolveNotificationRecordId, resolveNotificationTarget } from "../lib/notificationTarget";
import { fetchShortTeamInviteGameId } from "../lib/api/squadTeamFill";

const navigationRef = createNavigationContainerRef<ParamListBase>();

// A notification can be the very first thing that ever navigates into a
// given bottom tab (cold start, or the tab simply hasn't been opened yet
// this session) — in that case the tab's own nested stack has no state at
// all, and asking for a specific nested screen in the same `navigate` call
// creates that stack containing *only* the requested screen, with nothing
// beneath it. The back button (or Android's hardware back) then has
// nothing left to pop, and React Navigation throws "The action 'GO_BACK'
// was not handled by any navigator". Seeding the tab with its own default
// screen first (a no-op if it already has state) guarantees there's
// always a root underneath whatever the notification opens.
// Exported so any screen that navigates straight into another bottom tab's
// nested screen (e.g. NotificationsScreen jumping into Community >
// SquadDetail) can reuse the same seeding guard — the same "GO_BACK not
// handled" failure happens from in-app navigation, not just OS push taps,
// whenever the target tab hasn't been visited yet this session.
export function navigateIntoTab(tab: string, screen: string, params?: unknown) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const navigate: (name: string, params?: unknown) => void = (navigationRef as any).navigate;
  if (navigationRef.isReady()) {
    const tabRoute = navigationRef.getRootState()?.routes.find((r) => r.name === tab);
    if (tabRoute && !tabRoute.state) {
      navigate(tab, undefined);
    }
  }
  // initial:false makes the tab's own root screen sit beneath the opened
  // screen when this is the first navigation into that tab — both seeding
  // calls run before the nested stack ever renders, so without it the stack
  // holds only the target screen and Android back closes the app.
  navigate(tab, { screen, params, initial: false });
}

// Final safety net, independent of every individual navigate call site
// above: whatever screen the user is on, a GO_BACK (or hardware-back POP)
// that no navigator could handle means that screen's tab stack has no
// history beneath it — the tab navigator's own `backBehavior="none"`
// (MainTabNavigator.tsx) deliberately never falls back to a previous tab
// either, so without this the action is simply dropped (dev builds surface
// that as the "GO_BACK was not handled by any navigator" warning; a
// release build fails just as silently, the button just does nothing).
// Landing on the Home tab's own feed is always a safe, known-good place.
function handleUnhandledAction(action: NavigationAction) {
  if (action.type !== "GO_BACK" && action.type !== "POP") return;
  if (!navigationRef.isReady()) return;
  // The root content tree switches entirely (regular user vs admin vs
  // superadmin) rather than nesting those alongside each other, so "Home"
  // only exists for a regular signed-in user — never attempt it from the
  // admin/superadmin trees, which have their own separate screens.
  const hasHomeTab = navigationRef.getRootState()?.routeNames.includes("Home");
  if (!hasHomeTab) return;
  navigateIntoTab("Home", "HomeFeed");
}

async function openNotificationDestination(payload: unknown, isAdminSide: boolean): Promise<boolean> {
  let target = resolveNotificationTarget(payload, { isAdmin: isAdminSide });
  if (!target) {
    const notificationId = resolveNotificationRecordId(payload);
    if (notificationId) {
      try {
        const row = await fetchNotificationById(notificationId);
        // row.data never carries its own "type" (separate DB column) —
        // merge it in, same as NotificationsScreen's in-app tap handler.
        target = row ? resolveNotificationTarget({ ...(row.data as object ?? {}), type: row.type }, { isAdmin: isAdminSide }) : undefined;
      } catch {
        // If the record cannot be fetched, the existing inbox fallback below
        // still gives the user access to their notification.
      }
    }
  }
  if (!target || !navigationRef.isReady()) return false;

  switch (target.screen) {
    case "CommentThread":
      navigateIntoTab("Community", "CommentThread", target.params);
      return true;
    case "GameChat":
      navigateIntoTab("Home", "GameChat", target.params);
      return true;
    case "TeamChat":
      navigateIntoTab("Home", "TeamChat", target.params);
      return true;
    case "SquadChat":
      navigateIntoTab("Home", "SquadChat", target.params);
      return true;
    case "EventChat":
      navigateIntoTab("Home", "EventChat", target.params);
      return true;
    case "DirectChat":
      navigateIntoTab("Home", "DirectChat", target.params);
      return true;
    case "PlayerProfile":
      navigateIntoTab("Home", "PlayerProfile", target.params);
      return true;
    case "VenueBookings":
      navigationRef.navigate("VenueBookings", target.params);
      return true;
    case "VenueDetail":
      navigateIntoTab("Home", "VenueDetail", target.params);
      return true;
    case "GameDetail":
      navigateIntoTab("Home", "GameDetail", target.params);
      return true;
    case "TournamentMatches":
      navigateIntoTab("Home", "TournamentMatches", target.params);
      return true;
    case "SquadDetail":
      navigateIntoTab("Home", "SquadDetail", target.params);
      return true;
    case "SquadTeamInvite": {
      const { squadId, inviteId } = target.params;
      const userId = useAuthStore.getState().session?.user.id;
      const shortGameId = inviteId && userId ? await fetchShortTeamInviteGameId(inviteId, userId) : null;
      if (shortGameId) navigateIntoTab("Home", "TournamentMatches", { gameId: shortGameId, teamInviteId: inviteId });
      else navigateIntoTab("Home", "SquadDetail", { squadId, initialTab: "manage" });
      return true;
    }
    case "EventDetail":
      navigateIntoTab("Home", "EventDetail", target.params);
      return true;
    case "TeamChallengeDetails":
      navigateIntoTab("Home", "TeamChallengeDetails", target.params);
      return true;
    case "TeamFixtureDetails":
      navigateIntoTab("Home", "TeamFixtureDetails", target.params);
      return true;
  }
}

const utilityColorPalettes = {
  // HitLit 2.0: green = win/success, blue = Court, amber = Ember, orange = Blaze.
  dark: {
    green: ["#0F2A1B", "#123521", "#174A2C", "#1C6B3B", "#22A355", "#22A355", "#22A355", "#22A355", "#15803D", "#0F5C2C"],
    red: ["#3A1219", "#4B1D25", "#7F2531", "#B23B47", "#F43F5E", "#EF4444", "#F43F5E", "#E11D48", "#BE123C", "#881337"],
    blue: ["#131C42", "#182452", "#20316E", "#2A43A0", "#6F8CFF", "#4F72FF", "#6F8CFF", "#4F72FF", "#2F5BFF", "#1A35A8"],
    orange: ["#3A1609", "#4A1D0C", "#702A10", "#A63A14", "#FF7A45", "#FF5A1F", "#FF7A45", "#FF5A1F", "#C2370A", "#7A2206"],
    amber: ["#3A2E0B", "#4A3A0E", "#6C5512", "#A88214", "#FFD24D", "#FFC21A", "#FFD24D", "#FFC21A", "#C99600", "#7A5A00"],
    purple: ["#261C3B", "#35264E", "#4F3675", "#7450A8", "#C084FC", "#A855F7", "#C084FC", "#A855F7", "#7E22CE", "#581C87"],
  },
  light: {
    green: ["#E8F6EC", "#D2EEDA", "#A8DDB8", "#6FC48A", "#2FA65A", "#15803D", "#15803D", "#116B33", "#0E5A2B", "#0A4320"],
    red: ["#FDECEF", "#FCE0E5", "#FBC5CF", "#F7A0B0", "#F43F5E", "#E11D48", "#E11D48", "#BE123C", "#9F1239", "#881337"],
    blue: ["#EEF2FF", "#E5EBFF", "#C7D3FF", "#9EB2FF", "#6F8CFF", "#2F5BFF", "#2448D6", "#1D3AB0", "#1A35A8", "#142A80"],
    orange: ["#FFF3EC", "#FFE8DE", "#FFCDB6", "#FFA780", "#FF7A45", "#FF5A1F", "#E8481A", "#C2370A", "#9E2C07", "#7A2206"],
    amber: ["#FFF9E6", "#FFF4D1", "#FFE7A3", "#FFD866", "#FFC21A", "#F2A900", "#C98A00", "#A06C00", "#7A5200", "#5C3D00"],
    purple: ["#FAF5FF", "#F3E8FF", "#E9D5FF", "#D8B4FE", "#C084FC", "#A855F7", "#9333EA", "#7E22CE", "#6B21A8", "#581C87"],
  },
} as const;

function getUtilityColorVariables(theme: "light" | "dark") {
  return Object.fromEntries(
    (Object.entries(utilityColorPalettes[theme]) as [string, readonly string[]][]).flatMap(([family, shades]) =>
      shades.map((color, index) => [`--jazba-${family}-${index === 0 ? 50 : index * 100}`, color])
    )
  );
}

// Behind every screen (visible during transitions and at the edges): the same
// page colour the Home screen uses.
export default function RootNavigator() {
  const preference = useThemeStore((s) => s.preference);
  const systemTheme = useThemeStore((s) => s.systemTheme);
  const setSystemTheme = useThemeStore((s) => s.setSystemTheme);
  const resolvedTheme = getResolvedTheme({ ...useThemeStore.getState(), preference, systemTheme });
  const palette = themePalettes[resolvedTheme];

  setActiveThemePalette(resolvedTheme);

  useEffect(() => {
    void hydrateThemePreference();
    void hydrateSportFilter();
    void hydrateLoginIntent();
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemTheme(colorScheme === "light" ? "light" : "dark");
    });
    return () => subscription.remove();
  }, [setSystemTheme]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.app);
    if (Platform.OS === "android") {
      void NavigationBar.setStyle(resolvedTheme === "light" ? "dark" : "light");
    }
  }, [palette.app, resolvedTheme]);
  const session = useAuthStore((s) => s.session);
  const isInitializing = useAuthStore((s) => s.isInitializing);
  const loginIntent = useLoginIntentStore((s) => s.intent);
  const loginIntentHydrated = useLoginIntentStore((s) => s.hydrated);
  const init = useAuthStore((s) => s.init);

  const profile = useProfileStore((s) => s.profile);
  const isProfileLoading = useProfileStore((s) => s.isLoading);
  // Set while appleAuth.ts is saving the one-time name Apple just handed
  // over on a fresh sign-in — see profileStore.ts for why this exists.
  const pendingNameCapture = useProfileStore((s) => s.pendingNameCapture);
  const fetchProfile = useProfileStore((s) => s.fetchProfile);
  const subscribeToProfile = useProfileStore((s) => s.subscribeToProfile);
  const clearProfile = useProfileStore((s) => s.clear);

  useEffect(() => {
    const unsubscribe = init();
    return unsubscribe;
  }, [init]);

  // Starts listening for connectivity changes app-wide, regardless of
  // which screen is open — live scoring's offline queues (useCricket.ts
  // and friends) flush as soon as this flips back to online.
  useEffect(() => {
    initNetworkListener();
  }, []);

  // Tournament-result sync (did Team A or Team B win) is the one offline
  // queue that can't rely on its own match's screen still being open to
  // flush it — a user who scores offline then backs out to the match list
  // before reconnecting leaves nothing with that matchId mounted. This
  // mirrors every other sport's own "flush whenever isOnline is true" effect
  // (see useCricketMatch in useCricket.ts) but at the app root, so it covers
  // both reconnecting from any screen and relaunching the app already online
  // with leftovers queued from a previous offline session.
  const qc = useQueryClient();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const [foregroundNotifications, setForegroundNotifications] = useState<Notifications.Notification[]>([]);
  const seenForegroundNotificationIds = useRef(new Set<string>());
  const handleForegroundNotificationDismiss = useCallback((identifier: string) => {
    setForegroundNotifications((current) => current.filter((item) => item.request.identifier !== identifier));
  }, []);
  const handleForegroundNotificationPress = useCallback(async (notification: Notifications.Notification) => {
    if (!navigationRef.isReady()) return;
    const isAdminSide = profile?.type === "owner" || profile?.type === "superadmin";
    const data = notification.request.content.data;
    if (await openNotificationDestination(data, isAdminSide)) return;
    if (isAdminSide) navigationRef.navigate("AdminNotifications");
    else navigateIntoTab("Home", "Notifications");
  }, [profile?.type]);
  useEffect(() => {
    if (!isOnline) return;
    flushTournamentSyncQueue(qc);
  }, [isOnline, qc]);

  useEffect(() => {
    if (!session?.user.id) {
      clearProfile();
      return;
    }
    fetchProfile(session.user.id);
    const unsubscribe = subscribeToProfile(session.user.id);
    // If a host added this person manually with their Gmail, link those
    // rows to this account now (team memberships + stats, and the host's
    // typed name for a brand-new profile). Runs alongside the profile load
    // so it never delays app start; refreshes only when something linked.
    const signedInUserId = session.user.id;
    let cancelled = false;
    claimManualPlayerIdentities().then((linked) => {
      if (cancelled || linked <= 0) return;
      fetchProfile(signedInUserId);
      qc.invalidateQueries();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [session?.user.id, fetchProfile, subscribeToProfile, clearProfile, qc]);

  // A superadmin revoking venue-admin access while that person is already
  // signed in flips their profile.type live via the subscription above —
  // catch that specific transition to tell them plainly what happened,
  // instead of the admin dashboard just silently disappearing underneath
  // them mid-tap.
  const prevTypeRef = useRef<string | null>(null);
  useEffect(() => {
    const prevType = prevTypeRef.current;
    const nextType = profile?.type ?? null;
    if (prevType === "owner" && nextType !== null && nextType !== "owner") {
      Alert.alert(
        "Admin access removed",
        "You're no longer an admin of any venue. You're now using the app as a regular user."
      );
    }
    prevTypeRef.current = nextType;
  }, [profile?.type]);

  // Push notifications only start once the person is fully signed in and
  // past onboarding, so the system permission prompt never interrupts
  // profile setup. Also waits on terms acceptance and gates out a
  // suspended account entirely.
  const pushReady =
    !!session &&
    !isProfileLoading &&
    isProfileComplete(profile) &&
    termsAccepted(profile) &&
    profile?.isactive !== false;

  useEffect(() => {
    if (pushReady) registerForPushNotifications();
  }, [pushReady, session?.user.id]);

  // This listener only adds an in-app presentation of foreground pushes.
  // The existing setNotificationHandler remains responsible for native OS
  // presentation, and background/tap behavior stays on its existing path.
  useEffect(() => {
    if (!session?.user.id) {
      setForegroundNotifications([]);
      return;
    }

    const subscription = Notifications.addNotificationReceivedListener((notification) => {
      // Only the active app gets the in-app banner. Read AppState at receipt
      // time so transitions to background cannot reuse a stale React value.
      if (AppState.currentState !== "active") return;
      const id = `${session.user.id}:${notification.request.identifier}`;
      if (seenForegroundNotificationIds.current.has(id)) return;
      seenForegroundNotificationIds.current.add(id);
      if (seenForegroundNotificationIds.current.size > 120) {
        const oldest = seenForegroundNotificationIds.current.values().next().value;
        if (oldest) seenForegroundNotificationIds.current.delete(oldest);
      }
      setForegroundNotifications((current) => [...current, notification]);
    });

    return () => subscription.remove();
  }, [session?.user.id]);

  // Tapping a push notification (including the one that cold-started the
  // app) opens its destination directly when the payload identifies one.
  const lastResponse = Notifications.useLastNotificationResponse();
  const handledResponseRef = useRef<string | null>(null);
  useEffect(() => {
    if (!lastResponse || !pushReady) return;
    if (lastResponse.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const responseKey = lastResponse.notification.request.identifier;
    if (handledResponseRef.current === responseKey) return;

    const isAdminSide = profile?.type === "owner" || profile?.type === "superadmin";
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      if (!navigationRef.isReady()) {
        retry = setTimeout(open, 300);
        return;
      }
      handledResponseRef.current = responseKey;
      const data = lastResponse.notification.request.content.data;
      void openNotificationDestination(data, isAdminSide).then((opened) => {
        if (opened) return;
        if (isAdminSide) navigationRef.navigate("AdminNotifications");
        else navigateIntoTab("Home", "Notifications");
      });
    };
    open();
    return () => {
      if (retry) clearTimeout(retry);
    };
  }, [lastResponse, pushReady, profile?.type]);

  // A shared https://www.hitlit.pk/<kind>/<id> link (comment/game/event/
  // squad — see src/lib/shareLinks.ts and commentShareLink.ts) opens that
  // entity directly instead of a browser. Same retry-until-ready pattern as
  // the push-notification handler above, since the nav tree may not be
  // mounted yet (cold start) when the link arrives.
  useEffect(() => {
    const openWithRetry = (navigate: () => void) => {
      let retry: ReturnType<typeof setTimeout> | undefined;
      const attempt = () => {
        if (!navigationRef.isReady()) {
          retry = setTimeout(attempt, 300);
          return;
        }
        navigate();
      };
      attempt();
      return () => {
        if (retry) clearTimeout(retry);
      };
    };

    const openSharedLink = async (url: string) => {
      const { path, queryParams } = Linking.parse(url);

      const commentMatch = path?.match(/^comment\/([^/?]+)/);
      if (commentMatch) {
        const rootId = commentMatch[1];
        const highlightId = typeof queryParams?.highlight === "string" ? queryParams.highlight : undefined;
        openWithRetry(() => navigateIntoTab("Community", "CommentThread", { rootId, highlightId }));
        return;
      }

      const eventMatch = path?.match(/^event\/([^/?]+)/);
      if (eventMatch) {
        openWithRetry(() => navigateIntoTab("Home", "EventDetail", { eventId: eventMatch[1] }));
        return;
      }

      // A shared player profile: /player/<name>-<PLAYERID> (or just
      // /player/<PLAYERID>) — only the player ID after the last "-" is
      // used, so an old link still opens after a name change. Also accepts
      // playoye://player/<slug>, the public web page's "Open in App" button.
      const playerMatch =
        path?.match(/^player\/([^/?#]+)/) ?? url.match(/^playoye:\/\/player\/([^/?#]+)/i);
      if (playerMatch) {
        const code = playerCodeFromSlug(playerMatch[1]);
        let userId: string | null = null;
        if (code) {
          try {
            userId = await resolvePlayerIdByCode(code);
          } catch {
            userId = null;
          }
        }
        if (userId) {
          const id = userId;
          openWithRetry(() => navigateIntoTab("Home", "PlayerProfile", { userId: id }));
        } else {
          Alert.alert("Player not found", "This player profile link is no longer available.");
        }
        return;
      }

      // A shared cricket match (Live Scoring's "Share Match"):
      // /match/<cricketMatchId> opens its Match Centre — scoring controls
      // only for its scorer, everyone else watches live.
      const cricketMatchLink = path?.match(/^match\/([^/?#]+)/);
      if (cricketMatchLink) {
        const matchId = cricketMatchLink[1];
        openWithRetry(() => navigateIntoTab("Home", "LiveScoring", { matchId }));
        return;
      }

      const squadMatch = path?.match(/^squad\/([^/?]+)/);
      if (squadMatch) {
        openWithRetry(() => navigateIntoTab("Home", "SquadDetail", { squadId: squadMatch[1] }));
        return;
      }

      // A "game" link covers both plain games and tournaments (one shared
      // `games` table) — which screen it opens depends on number_of_teams,
      // same branching GamesListScreen's own card tap already uses: any
      // team-based game (tournament or team-based regular game) opens the
      // Hub ("TournamentMatches"), an old-style flat player-list game opens
      // the simpler GameDetail screen.
      const gameMatch = path?.match(/^game\/([^/?]+)/);
      if (gameMatch) {
        const gameId = gameMatch[1];
        let isTeamBased = false;
        try {
          const game = await fetchGameDetail(gameId);
          isTeamBased = game.number_of_teams != null;
        } catch {
          // If the lookup fails, fall through to the plain GameDetail
          // screen — it has its own "not found"/error state to show.
        }
        openWithRetry(() =>
          navigateIntoTab("Home", isTeamBased ? "TournamentMatches" : "GameDetail", { gameId })
        );
      }
    };

    Linking.getInitialURL().then((url) => {
      if (url) openSharedLink(url);
    });
    const subscription = Linking.addEventListener("url", (event) => openSharedLink(event.url));
    return () => subscription.remove();
  }, []);

  if (isInitializing || !loginIntentHydrated) {
    return <SplashScreen />;
  }

  let content;
  if (!session) {
    content = <AuthNavigator />;
  } else if (isProfileLoading || pendingNameCapture) {
    content = <SplashScreen />;
  } else if (profile && profile.isactive === false) {
    // A superadmin ejected this account via the Moderation screen — checked
    // before anything else so a suspended user never sees onboarding or the
    // rest of the app, only the sign-out screen. subscribeToProfile's
    // realtime subscription means an already-open session is suspended live
    // the moment the flag flips, not just on next login.
    content = <AccountSuspendedScreen />;
  } else if (!termsAccepted(profile)) {
    // Required under App Store guideline 1.2 — covers both a brand-new
    // sign-up and any pre-existing account/session that predates this
    // requirement.
    content = <AcceptTermsScreen />;
  } else if (loginIntent === "owner" && profile?.type === "user") {
    // Signed in from "Login as Venue Owner" and not an owner yet — only the
    // venue request flow (form / waiting / rejected), never the player app.
    content = <VenueOwnerGateScreen />;
  } else if (!isProfileComplete(profile)) {
    // Google/Apple sign-in doesn't give us a phone number or gender — a
    // brand-new account stops here to fill those in; a returning account
    // that already has them skips straight past to its dashboard below.
    content = <CompleteDetailsScreen />;
  } else if (profile?.type === "superadmin") {
    content = <SuperAdminNavigator />;
  } else if (profile?.type === "owner") {
    content = <AdminNavigator />;
  } else {
    content = <MainTabNavigator />;
  }

  const navigationTheme = {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: palette.primary,
      background: palette.app,
      card: palette.surface,
      text: palette.ink,
      border: palette.border,
    },
  };

  return (
    <View
      style={[
        { flex: 1 },
        vars({
          "--jazba-app": palette.app,
          "--jazba-surface": palette.surface,
          "--jazba-surface-raised": palette.surfaceRaised,
          "--jazba-sheet": resolvedTheme === "light" ? "#FFFFFF" : "#1E1E30",
          "--jazba-border": palette.border,
          "--jazba-ink": palette.ink,
          "--jazba-muted": palette.muted,
          "--jazba-primary": palette.primary,
          "--jazba-primary-dark": palette.primaryDark,
          "--jazba-primary-light": palette.primaryLight,
          "--jazba-white": resolvedTheme === "light" ? "#FFFFFF" : "#14141F",
          "--jazba-gray-50": resolvedTheme === "light" ? "#F8F7F4" : "#1A1A27",
          "--jazba-gray-100": resolvedTheme === "light" ? "#F0EEE9" : "#1E1E2C",
          "--jazba-gray-200": resolvedTheme === "light" ? "#E4E2DC" : "#2A2A3B",
          "--jazba-gray-300": resolvedTheme === "light" ? "#CFCCC4" : "#4A4A60",
          "--jazba-gray-400": resolvedTheme === "light" ? "#9A98A6" : "#6E6E86",
          "--jazba-gray-500": resolvedTheme === "light" ? "#6E6E80" : "#9A9AB2",
          "--jazba-gray-600": resolvedTheme === "light" ? "#5E5E73" : "#A6A6BC",
          "--jazba-gray-700": resolvedTheme === "light" ? "#34344A" : "#D4D4E0",
          "--jazba-gray-800": resolvedTheme === "light" ? "#1E1E2C" : "#E8E8EF",
          "--jazba-gray-900": resolvedTheme === "light" ? "#0B0B14" : "#F4F3F0",
          ...getUtilityColorVariables(resolvedTheme),
        }),
      ]}
    >
      <NavigationContainer ref={navigationRef} theme={navigationTheme} onUnhandledAction={handleUnhandledAction}>{content}</NavigationContainer>
      <InAppNotificationBanner
        notification={foregroundNotifications[0] ?? null}
        onDismiss={handleForegroundNotificationDismiss}
        onPress={handleForegroundNotificationPress}
      />
      {/* "Update Required" / "Update Available" (public.app_versions). */}
      <AppUpdateGate />
    </View>
  );
}
