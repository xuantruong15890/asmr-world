# ASMR World

A kawaii, Pinterest-style app where kids (10+) and teens share short tutorial videos and step-by-step recipes for slime, squishies and other ASMR crafts. Built with **Expo (React Native, TypeScript, Expo Router)** for iOS and Android, with **Supabase** for login, database and video storage.

> Status: scaffolding only. Every screen is a "Coming soon" placeholder; features come in step 3.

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
4. Create the database tables: open **SQL Editor** in Supabase, paste the whole of
   [`supabase/migrations/20261211000000_initial_schema.sql`](supabase/migrations/20261211000000_initial_schema.sql) and press **Run**.
   (Developers can instead use the Supabase CLI: `npx supabase link` then `npx supabase db push`.)

**Never** put the `secret` / `service_role` key in `.env` or in the app. Anything starting with `EXPO_PUBLIC_` ends up inside the app that users download. The `.env` file is ignored by git, so your keys are never committed.

## Folder structure

```
src/
  app/                     Screens (Expo Router: every file is a route)
    _layout.tsx            Root: fonts, theme, navigation stack
    (tabs)/                Bottom tabs: Home, Search, Create, Boards, Me
    (onboarding)/          Sign-up: age gate, profile name, interests, parent consent
    pin/[id].tsx           Pin detail: video, ingredients, steps
    no-connection.tsx      "No internet" screen (Premium works offline)
  components/              Shared UI pieces
  constants/interests.ts   Interest tiles, feed tabs, reactions, 90 s video limit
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
| `reports`, `blocks` | Safety |

Row level security is on for every table. Built-in safety rules:

- Age is checked at sign-up: under 10 is refused, 10–12 becomes a kid account, 13+ a teen account. The app cannot change this later.
- Kid accounts cannot post, comment, react or save until a parent approves.
- New pins and comments start as **pending** and are only shown to others after moderation.
- Kid boards are always private; kids can only send preset comment phrases.
- Blocked users disappear from each other's feeds, comments and boards.
- Videos live in a private `pin-media` storage bucket and are only viewable once their pin is approved.

## Design

The theme follows the v1 product spec: bubblegum pink `#FF8FB8`, lavender `#C8B6FF`, mint `#A8E6CF`, butter `#FFE89A`, sky `#A0D8FF`, cream background `#FFF8F2`, plum text `#5B4A6B`; Baloo 2 for headings and Nunito for body text; 20–28 px rounded corners and chunky 2 px outlines. Always use `src/theme` instead of hard-coding colors.
