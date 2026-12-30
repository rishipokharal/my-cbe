# My CBE — Personal Performance Tracker

A responsive, local-first + cloud-synced **Personal Performance Tracker** inspired by **Pat Riley's CBE (Contribution to Basketball Excellence)** scoring system.

**Live App:** https://my-cbe.vercel.app

## Features
- **Custom Name & Branding** — Set your display name at sign-up, in Settings, or by clicking your greeting on the Dashboard; the sidebar, browser tab title, Weekly Scorecard PNG, and exports update dynamically.
- **Interest Presets (Phase 1)** — Personalize your tracker for **Student / Exam Prep**, **Creator / YouTube**, **Fitness & Health**, **Coding / Career**, **Balanced / General**, or **Start Blank / Custom** (combine up to 3 presets with automatic deduplication).
- **Customizable Activity Rings & Reports (Phase 2)** — Outer ring stays **CBE Average**, while **Rings 2 & 3** let you customize names, categories, colors, and daily targets. Weekly Reports and PNG Scorecards automatically highlight your top 4 positive activities each week.
- **Optional Modules & Integrations (Phase 3)** — Toggle **Focus Timer**, **Nightly Check-in**, **Mood & Energy**, and **Chess / Lichess** on or off in Settings so every user only sees what they actually use.
- **Daily CBE Scoring** — Log Wins (`+1` to `+2`) and Penalties (`-1` to `-2`), Active Hours (`0.5 hr` steps), Day Mode freeze tags (`Rest` / `Exam` / `Sick`), Mood/Energy, and Nightly Check-in notes.
- **Offline-First & Multi-Device Sync** — Instant local writes via IndexedDB + `localStorage` mirror, PWA Service Worker offline caching, and real-time Supabase sync across devices with Row Level Security.

## Project Structure
```text
├── public/                 # PWA manifest, icons, self-hosted Inter font, sw.js
├── src/
│   ├── components/
│   │   ├── layout/         # AppShell (sidebar, header, mobile tab bar)
│   │   └── ui/             # ActivityRings, modals, buttons, badges, toasts
│   ├── context/            # AuthContext, CBEContext, ToastContext
│   ├── lib/                # calculations, presets, defaults, db, cloudSync, dates, exportImport
│   ├── pages/              # Dashboard, DailyTracker, History, Analytics, WeeklyReports, Activities, Settings
│   └── types/              # Shared TypeScript interfaces
├── tests/                  # Node native unit tests (calculations.test.ts)
├── .env.example            # Template for optional Supabase environment variables
└── vite.config.ts
```

## Local Development
```bash
npm install
npm test
npm run dev
```

To enable cloud sync, copy `.env.example` to `.env.local` and fill in your Supabase project values:
```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

## Build
```bash
npm run build
```
