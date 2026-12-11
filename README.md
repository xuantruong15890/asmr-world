# Tingles

> The app used to be called "ASMR World". The code folder keeps the old name. The Expo project is now `tingles` (owner `xuantruong15890`) and the web app lives at https://tingles.expo.app. The old address https://asmr-world.expo.app belongs to the earlier `asmr-world` Expo project and is no longer updated. The name people see is Tingles.

A kawaii, Pinterest-style app where kids (10+) and teens share short tutorial videos and step-by-step recipes for slime, squishies and other ASMR crafts. Built with **Expo (React Native, TypeScript, Expo Router)** for iOS and Android, with **Supabase** for login, database and video storage.

> Status: MVP. Sign-up, personalised feed with videos, posting recipes, reactions, boards, comments, search, safety checks and a Premium page all work once Supabase is connected. See "Not built yet" at the bottom.

## Run it on your computer

You need [Node.js](https://nodejs.org) (version 20 or newer) and the **Expo Go** app on your phone, or an iOS / Android simulator.

```bash
git clone https://github.com/xuantruong15890/asmr-world.git
cd asmr-world
npm install
cp .env.example .env     # then paste your Supabase keys into .env (see below)
npm start                # scan the QR code with Expo Go
```

Other commands:

| Command | What it does |
| --- | --- |
| `npm run ios` / `npm run android` / `npm run web` | Open on a simulator or in the browser |
| `npm run lint` | Check code style |
| `npm run typecheck` | Check TypeScript types |

## Connect Supabase

1. Create a free project at [supabase.com](https://supabase.com/dashboard).
2. In the project, open **Project Settings → API Keys** (or **Connect**) and copy:
   - the **Project URL** → `EXPO_PUBLIC_SUPABASE_URL`
   - the **Publishable key** (starts with `sb_publishable_`; older projects call it the `anon` public key) → `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
3. Paste both into `.env`. Restart `npm start`.
4. Create the database tables: open **SQL Editor** in Supabase and run these files, in this order
   (paste the whole file, press **Run**, then do the next one):
   1. [`supabase/migrations/20261211000000_initial_schema.sql`](supabase/migrations/20261211000000_initial_schema.sql)
   2. [`supabase/migrations/20261212000000_mvp_features.sql`](supabase/migrations/20261212000000_mvp_features.sql)
   3. [`supabase/migrations/20261213000000_safety_and_premium.sql`](supabase/migrations/20261213000000_safety_and_premium.sql)
   4. [`supabase/migrations/20261214000000_guest_accounts.sql`](supabase/migrations/20261214000000_guest_accounts.sql)
   5. [`supabase/migrations/20261215000000_table_grants.sql`](supabase/migrations/20261215000000_table_grants.sql)
   6. [`supabase/migrations/20261216000000_publish_right_away.sql`](supabase/migrations/20261216000000_publish_right_away.sql)
   7. [`supabase/migrations/20261217000000_watch_only.sql`](supabase/migrations/20261217000000_watch_only.sql) (watch-only mode: read-only public access to published pins, nothing else for signed-out visitors)

   (Developers can instead use the Supabase CLI: `npx supabase link` then `npx supabase db push`.)
5. Turn on joining without an email: **Authentication → Sign In / Providers**, switch on
   **Allow anonymous sign-ins**, press **Save**. (Sign-up shows an error until this is on.)
6. Make yourself a moderator, so you can handle reports: sign up in the app, then in Supabase open
   **Authentication → Users**, copy your user's **UID**, and run this in **SQL Editor**:
   ```sql
   insert into public.moderators (user_id) values ('PASTE-YOUR-UID-HERE');
   ```
   Restart the app. A **Safety check queue** button appears on your **Me** page.

### How joining works (no email)

- Sign-up asks only for a birth year, interests and a 6-number **secret passcode** (typed twice; a safe name is
  made for you). The app then makes a **guest account** (Supabase anonymous sign-in), saves the passcode (only a
  bcrypt hash, on the server) and the feed opens. Kids 10-12 add one step: a grown-up's email, used only to ask the
  grown-up for permission.
- Everyone signs back in on any phone with **I have an account → profile name + passcode**. They can change it on
  **Me → My secret passcode**. Accounts made before the passcode step can still add one there. Guests can also save
  their account with an email: type an email, tap the link Supabase emails them, then pick a password.
- Spam limits for guest accounts (saved accounts are not limited): 3 pins, 20 comments, 10 reports and 10 boards a
  day. Guest reports reach moderators but do not hide a pin automatically.
- Supabase also limits new guest accounts to 30 an hour from one internet address (Authentication → Rate Limits).
  Schools share one address, so raise it if needed. Before launch, consider turning on CAPTCHA
  (Authentication → Attack Protection) to stop bots.
- Supabase never deletes guest accounts by itself. Unused ones can be cleaned up later.

### Testing tips

- **Email confirmation**: only used when someone saves their account (Me → Save my account). Leave
  **Authentication → Sign In / Providers → Email → Confirm email** on.
- **Approving a kid account by hand**: until the parent email is set up (below), unlock a test kid
  account in **Table Editor → account_settings**: find the row and set `parent_consent` to `approved`.
- **Giving a test account Premium**: in **Table Editor → account_settings** set `premium_expires_at` to a date 3 years ahead.
- Videos need a **development build** or Expo Go on a real phone; the web preview is only for a quick look.

**Never** put the `secret` / `service_role` key in `.env` or in the app. Anything starting with `EXPO_PUBLIC_` ends up inside the app that users download. The `.env` file is ignored by git, so your keys are never committed.

## Server functions (parent email, account deletion, Premium)

Four small server programs live in `supabase/functions`. They run on Supabase, never in the app, because they use secret keys.

| Function | What it does |
| --- | --- |
| `parent-consent` | Emails the grown-up of a kid account a private link. The link opens the app's `/grown-up` page, where they say yes, not yet, or delete the account. |
| `delete-account` | Deletes the signed-in user's account, pins, videos, comments and boards (Me → My account → Delete my account). |
| `passcode-login` | Profile name + 6-digit secret passcode sign-in (no email). Stores only a bcrypt hash, counts wrong tries per name and per network address, and locks after too many. |
| `verify-purchase` | Checks a Premium purchase with Apple or Google and adds 3 years of Premium. The app can never turn Premium on by itself. |

Deploy them (developers, from the project folder):

```bash
npx supabase login
npx supabase link
npx supabase functions deploy parent-consent --no-verify-jwt
npx supabase functions deploy delete-account --no-verify-jwt
npx supabase functions deploy verify-purchase --no-verify-jwt
npx supabase functions deploy passcode-login --no-verify-jwt
```

(`--no-verify-jwt` is needed with the new publishable keys; each function checks the login itself.)

Then add the secrets with `npx supabase secrets set NAME=value`:

| Secret | For | Where to get it |
| --- | --- | --- |
| `RESEND_API_KEY` | parent email | [resend.com](https://resend.com) account → API Keys (verify your email domain there) |
| `CONSENT_EMAIL_FROM` | parent email | e.g. `Tingles <grown-ups@your-domain.com>` |
| `PARENT_PAGE_URL` | parent email | The web address of the app's `/grown-up` page, e.g. `https://your-domain.com/grown-up` (host the web build with `npx expo export --platform web` and EAS Hosting) |
| `PREMIUM_PRODUCT_ID` | Premium | Same as `EXPO_PUBLIC_PREMIUM_PRODUCT_ID` (default `premium_3_years`) |
| `APPLE_BUNDLE_ID` | Premium (iPhone) | Your app's bundle id |
| `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_KEY_ID`, `APPLE_IAP_PRIVATE_KEY` | Premium (iPhone) | App Store Connect → Users and Access → Integrations → In-App Purchase: create a key, paste the `.p8` file contents |
| `APPLE_ALLOW_SANDBOX` | Premium (iPhone) | `true` while testing with TestFlight / sandbox testers |
| `GOOGLE_PACKAGE_NAME` | Premium (Android) | Your app's package name |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Premium (Android) | A Google Cloud service account key (JSON) that you invite in Play Console → Users and permissions, with access to financial data / orders |

### Set up Premium in the stores

1. **App Store Connect**: create an in-app purchase of type **Non-Renewing Subscription** with the product id `premium_3_years`, price nearest to 1,000,000 VND.
2. **Play Console**: create a **one-time product** with the same id and price.
3. Premium needs a **development build** (`npx expo run:ios` / `run:android` or EAS Build), not Expo Go. Test with sandbox (Apple) and license testers (Google).

Not built yet for Premium: refunds are not removed automatically (Apple / Google refund notifications), and offline video downloads.

## Safety tools

- **Report**: every pin and every comment from someone else has a Report button. One report per person per thing.
- **Auto-hide**: when 3 different people report a pin or comment, it is hidden and goes back to the safety check queue.
- **Published right away**: new pins and comments (all ages) show up for others as soon as they are posted, and edits stay visible. Safety works through reports, auto-hide and moderators.
- **Moderators** see open reports at the top of the Safety check queue, with the reasons, and choose **Remove** or **Keep**.
- **Block**: on any pin, "Report this pin" → Block the creator.

## Folder structure

```
src/
  app/                     Screens (Expo Router: every file is a route)
    _layout.tsx            Root: fonts, theme, login check, "no internet" screen
    (tabs)/                Bottom tabs: Home (feed), Search, Create, Boards, Me
    (onboarding)/          Welcome, sign in, age gate, account, profile name, ask a grown-up, interests
    pin/[id].tsx           Pin: video, ingredients, steps, reactions, save, comments, report/block
    board/[id].tsx         One board's pins, offline switch (Premium)
    premium.tsx            Premium page (1,000,000 VND once, 3 years)
    grown-up.tsx           Page the grown-up opens from the consent email (no sign-in)
    moderation.tsx         Safety check queue (moderators only)
  components/              Shared UI: buttons, chips, masonry feed, pin card, offline screen
  constants/               Interest tiles, categories, reactions, name word lists, stickers
  lib/auth.tsx             Login session, profile, kid/teen, Premium, moderator
  lib/posts.ts             Feed, search, private video links, friendly errors
  lib/premium.ts           Premium price and renewal reminders
  lib/supabase.ts          Supabase client (reads keys from .env)
  theme/index.ts           Kawaii pastel colors, fonts, corners, shadows
  types/database.ts        TypeScript types for the database tables
supabase/
  migrations/              Database tables and security rules (SQL)
  functions/               Server functions: parent-consent, delete-account, verify-purchase
```

## Database at a glance

| Table | Holds |
| --- | --- |
| `profiles` | Public profile: generated name, sticker avatar |
| `account_settings` | Private: kid/teen, birth year, parent consent status, watching style, Premium expiry |
| `parental_consents` | Parent email for kid accounts (server-only, the app cannot read it) |
| `interests`, `profile_interests` | The 10 interest tiles and what each user picked |
| `posts`, `post_ingredients`, `post_steps`, `post_interests` | Pins with their recipe |
| `reactions` | Heart, sparkle, "I made it!" |
| `boards`, `board_pins` | Saves |
| `comments` | Comments (kids use preset phrases) |
| `comment_presets` | The friendly phrases kids tap to comment |
| `reports`, `blocks` | Safety |
| `moderators` | Who can approve pins and comments |
| `parent_consent_links` | Private consent links sent to grown-ups (server-only, hashed) |
| `premium_purchases` | Checked store purchases (server-only) |

Row level security is on for every table. Built-in safety rules:

- Age is checked at sign-up: under 10 is refused, 10–12 becomes a kid account, 13+ a teen account. The app cannot change this later.
- Kid accounts cannot post, comment, react or save until a parent approves.
- New pins and comments are published right away. They only become **pending** (hidden) after 3 reports, until a moderator decides.
- Kid boards are always private; kids can only send preset comment phrases.
- Blocked users disappear from each other's feeds, comments and boards.
- Videos live in a private `pin-media` storage bucket and are only viewable once their pin is approved.

## Design

The theme follows the v1 product spec: bubblegum pink `#FF8FB8`, lavender `#C8B6FF`, mint `#A8E6CF`, butter `#FFE89A`, sky `#A0D8FF`, cream background `#FFF8F2`, plum text `#5B4A6B`; Baloo 2 for headings and Nunito for body text; 20–28 px rounded corners and chunky 2 px outlines. Always use `src/theme` instead of hard-coding colors.

## Not built yet

- **Stronger parent check**: the parent email link may not be enough in every country (see the launch plan). A consent provider
  such as k-ID or PRIVO can replace the "send" step and call `record_parent_decision` from its own webhook.
- **Vietnam phone verification** (Decree 147/2024) and Apple's Declared Age Range check, if needed for the launch countries.
- **Offline video downloads** for Premium, and removing Premium automatically after a refund.
- **Following** creators, push notifications, automatic AI checks for teen posts.
