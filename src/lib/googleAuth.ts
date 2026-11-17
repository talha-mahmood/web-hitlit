import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { supabase } from "./supabase";

// webClientId must be the Web Application OAuth client from Google Cloud Console.
// Google uses it server-side to verify the ID token before Supabase trusts it.
// iosClientId is the separate iOS OAuth client (Bundle ID: com.playoye.app) —
// required for the native iOS Google Sign-In SDK to complete the flow.
GoogleSignin.configure({
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
  scopes: ["openid", "profile", "email"],
});

/**
 * Opens the native Android/iOS Google account picker and returns its ID
 * token. Split out from the Supabase exchange below so the caller can show
 * a splash/loading state only once an account is actually picked, not
 * while the native picker itself is still up — there's nothing to show a
 * loading state for during that part. Returns null if the user dismisses
 * the picker (not an error).
 */
export async function pickGoogleAccount(): Promise<{ idToken: string } | null> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();

  if (response.type !== "success") {
    return null; // user dismissed the picker
  }

  const idToken = response.data.idToken;
  if (!idToken) throw new Error("Google sign-in did not return an ID token.");
  return { idToken };
}

/** Exchanges a Google ID token (from pickGoogleAccount) for a Supabase session. */
export async function completeGoogleSignIn(idToken: string) {
  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: idToken,
  });
  if (error) throw error;
  return data.session;
}

export async function signOutGoogle() {
  try {
    await GoogleSignin.signOut();
  } catch {
    // swallow — Supabase signOut is the authoritative logout
  }
}
