# Tingles

> The app used to be called "ASMR World". The code folder, the Expo project slug (`asmr-world`) and the web address https://asmr-world.expo.app keep the old name on purpose, so the live web link and the Expo project keep working. The name people see is Tingles.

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
4. Create the database tables: open **SQL Editor** in Supabase and run these two files, in this order
   (paste the whole file, press **Run**, then do the next one):
   1. [`supabase/migrations/20261211000000_initial_schema.sql`](supabase/migrations/20261211000000_initial_schema.sql)
   2. [`supabase/migrations/20261212000000_mvp_features.sql`](supabase/migrations/20261212000000_mvp_features.sql)

   (Developers can instead use the Supabase CLI: `npx supabase link` then `npx supabase db push`.)
5. Make yourself a moderator, so you can approve new pins: sign up in the app, then in Supabase open
   **Authentication → Users**, copy your user's **UID**, and run this in **SQL Editor**:
   ```sql
   insert into public.moderators (user_id) values ('PASTE-YOUR-UID-HERE');
   ```
   Restart the app. A **Safety check queue** button appears on your **Me** page.

### Testing tips

- **Email confirmation**: Supabase sends a confirmation link at sign-up by default. For quick testing you can turn it off in
  **Authentication → Sign In / Providers → Email → Confirm email**. Turn it back on before launch.
- **Approving a kid account by hand**: the parent email step is not connected to a real email service yet. To unlock a test kid
  account, open **Table Editor → account_settings**, find the row and set `parent_consent` to `approved`.
- **Giving a test account Premium**: in **Table Editor → account_settings** set `premium_expires_at` to a date 3 years ahead.
- Videos need a **development build** or Expo Go on a real phone; the web preview is only for a quick look.

**Never** put the `secret` / `service_role` key in `.env` or in the app. Anything starting with `EXPO_PUBLIC_` ends up inside the app that users download. The `.env` file is ignored by git, so your keys are never committed.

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

Row level security is on for every table. Built-in safety rules:

- Age is checked at sign-up: under 10 is refused, 10–12 becomes a kid account, 13+ a teen account. The app cannot change this later.
- Kid accounts cannot post, comment, react or save until a parent approves.
- New pins and comments start as **pending** and are only shown to others after moderation.
- Kid boards are always private; kids can only send preset comment phrases.
- Blocked users disappear from each other's feeds, comments and boards.
- Videos live in a private `pin-media` storage bucket and are only viewable once their pin is approved.

## Design

The theme follows the v1 product spec: bubblegum pink `#FF8FB8`, lavender `#C8B6FF`, mint `#A8E6CF`, butter `#FFE89A`, sky `#A0D8FF`, cream background `#FFF8F2`, plum text `#5B4A6B`; Baloo 2 for headings and Nunito for body text; 20–28 px rounded corners and chunky 2 px outlines. Always use `src/theme` instead of hard-coding colors.

## Not built yet

- **Parent approval email**: kid accounts store the grown-up's email, but nothing emails the parent yet. This needs a consent
  provider (for example k-ID or PRIVO) or a Supabase Edge Function with an email service. Until then, approve test kids by hand (see Testing tips).
- **Buying Premium**: the Premium page is ready but the App Store / Google Play purchase is not connected (needs store accounts
  and an in-app purchase library). Offline video downloads also come with that step.
- **Following** creators, push notifications, automatic AI checks for teen posts, and account deletion.
