# Making shared links clickable (hitlit.pk)

This makes links shared from a Share button (comments, games/tournaments —
events and squads can be added the same way) show up as real tappable
links in WhatsApp/SMS/etc. instead of plain text, and open the app
directly to that comment/game/event/squad.

## Current status (checked 2026-11-21)

- The app's code is done for comments and games/tournaments: shared links
  look like `https://www.hitlit.pk/comment/<id>` or
  `https://www.hitlit.pk/game/<id>` instead of the old
  `playoye://comment/<id>` scheme, `app.json` declares both `hitlit.pk`
  and `www.hitlit.pk` as associated domains (iOS) / intent filters
  (Android) for the `/comment`, `/game`, `/event`, `/squad` paths, and
  `RootNavigator.tsx` opens all four kinds of link straight into the right
  screen.
- **Your canonical domain is `www.hitlit.pk`, not the bare `hitlit.pk`** —
  confirmed live: `hitlit.pk` redirects to `www.hitlit.pk`. Every link this
  app generates uses `www.hitlit.pk` (see `src/lib/shareLinks.ts`), and
  that's the host that must actually serve the two files below directly
  (no redirect) — both iOS and Android verification can fail silently if
  the exact declared host doesn't serve them itself.
- **Both `.well-known` files are already live** at
  `https://www.hitlit.pk/.well-known/apple-app-site-association` and
  `.../assetlinks.json`, served by your Vercel project **`web-hitlit`**
  (account `talhamahmoods-projects`) — but still with the original
  placeholder values, and only covering `/comment/*`, not the newer
  `/game`, `/event`, `/squad` paths.
- **Android's value is already filled in correctly** in this repo's copy
  of `assetlinks.json` — the real SHA-256 fingerprint of
  `android/app/playoye-release.keystore` (the key already registered with
  Google Play), gotten locally via `keytool`, no account access needed.
- **Apple's value is still a placeholder** — `apple-app-site-association`
  needs your real 10-character Apple Team ID in place of
  `REPLACE_WITH_APPLE_TEAM_ID` (developer.apple.com → Account →
  Membership, or App Store Connect → your app → App Information). I have
  no way to look this up myself without your Apple ID login.

## What's left

1. **Give me (or fill in yourself) the Apple Team ID** — once it's in
   `.well-known/apple-app-site-association` in this folder, both files
   here are the exact final content that needs to replace what's
   currently live on `web-hitlit`.
2. **Redeploy `web-hitlit`** with the two updated files. I have Vercel CLI
   access to your account and found the project, but the sandbox this
   session runs in blocks me from pulling/deploying a separate project
   that isn't part of this repo — that's a deliberate safety boundary, not
   a bug, so I won't try to work around it. Either:
   - you deploy the two updated files yourself (wherever `web-hitlit`'s
     source lives — copy this folder's `.well-known/` over the one it
     currently serves), or
   - you explicitly tell me to go ahead and I'll do it from here with the
     Vercel CLI (`vercel link --project web-hitlit`, update the files,
     `vercel --prod`), understanding that's a real deploy to your live
     site.
3. **A new app build** — `app.json`'s `associatedDomains`/`intentFilters`
   are native config; a JS-only OTA update can't add them, so this needs a
   fresh `eas build` for both platforms before the in-app link handling
   can actually take effect. I won't build automatically; tell me when
   you're ready (and note: do **not** do this while an iOS build is still
   in Apple review or on TestFlight from a prior submission).
4. Once live, test on a real device: send yourself a
   `https://www.hitlit.pk/game/<a real game id>` link over WhatsApp/iMessage
   and tap it with the app installed — it should open straight to that
   game/tournament instead of a browser.

## Extending this to event/squad share buttons

`app.json`'s paths and the in-app link handler already cover `/event/:id`
and `/squad/:id`, and `src/lib/shareLinks.ts` already has
`buildEventShareUrl`/`buildSquadShareUrl` ready — but EventDetailScreen and
SquadDetailScreen don't currently have a Share button at all (only
TournamentHubScreen's game/tournament share and CommunityChatContent's
comment share exist today). Adding one to either screen is a small,
separate follow-up once you confirm you want it.
