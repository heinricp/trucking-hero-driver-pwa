# Clean Core + UI Transplant Architecture Specification

**Status:** Draft for Review (Pre-Implementation)  
**Target Repository:** `trucking-hero-driver-pwa`  
**Read-Only References:** `trucking-hero-cntrl` (Backend Schema, RLS, RPCs & Toolchain), `trucking-hero-pwa` (Proven UI Templates, CSS, Camera/PDF Utilities & Offline UX)  
**Stage 1 Audit Baseline:** [`completed-plans/stage-1-supabase-migration-audit.md`](completed-plans/stage-1-supabase-migration-audit.md)

---

## Executive Summary & Locked-In Architectural Decisions

Building directly on the Stage 1 audit ([`completed-plans/stage-1-supabase-migration-audit.md`](completed-plans/stage-1-supabase-migration-audit.md)—which already cataloged all legacy Airtable BFF endpoints, field IDs, and schema normalization gaps), this specification defines the **Clean Core + UI Transplant** architecture for `trucking-hero-driver-pwa`:

- **Clean Core Underneath:** Replace the legacy Nuxt 4 / Nitro Airtable BFF, `HeroDb` (`version(20)`), `rec...`/`fld...` identifiers, `profile.airtableId` aliases, and hardcoded 27-string `LOAD_STATES` array with a native `Vite 8 + Vue 3.5 + TypeScript 6 + Pinia 4 + Tailwind 4 + Dexie 4 + @supabase/supabase-js` PWA aligned with `trucking-hero-cntrl`.
- **UI Transplant on Top (~95%–98% Visual Continuity):** Transplant the proven CSS custom properties, 5 shared components (`BrandLogo`, `DocumentCapture`, `QueueUpdateModal`, `ConfirmationModal`, `Toast`), client-side image/PDF utilities (`image.ts`, `pdf.ts`), and screen layouts from `trucking-hero-pwa` so drivers require near-zero retraining while gaining native support for unlimited `PICKUP`/`DROPOFF` stops and `SCALE` waypoints.

### Locked-In Decisions Summary

| # | Decision Area | Locked-In Architectural Choice |
| :--- | :--- | :--- |
| **1** | **Auth & Sync** | Direct `@supabase/supabase-js` client configured with a Dexie-backed `SupportedStorage` adapter shared across the main UI thread and Service Worker (`src/workers/sw.ts`). Login uses the `check-and-send-magic-link` Edge Function (Supabase Email OTP) behind a decoupled `AuthDeliveryProvider` interface so WhatsApp magic-link delivery can be added later without changing UI or session mechanics. Offline JWT expiry never blocks local reads or writes. |
| **2** | **`SCALE` Stops (Option A)** | **Waypoint Banner (zero changes to `trucking-hero-cntrl`):** `SCALE` stops render in true route sequence inside `LoadDetailsView.vue` (with Google Maps and alternative-route buttons) and display as a highlighted waypoint reminder banner on the Home load card, while `useTripProgression` steps dynamically through any number of `PICKUP` stops followed by any number of `DROPOFF` stops. |
| **3** | **App Logs (Option A)** | **Local-Only Diagnostics:** Retire `syncAppLogs` and do not create a remote `app_log` table in Supabase. Retain structured ring-buffered `app_logs` in IndexedDB and add a **"Share Diagnostics"** export action in `SettingsView.vue` (Web Share API JSON file + fallback file download). |
| **4** | **Expense Idempotency (Option A)** | **Client-Generated UUIDs:** Update `public.save_expense_transaction` in Supabase to accept client-generated UUIDs on initial insert (`INSERT ... ON CONFLICT (id) DO UPDATE`) for both `expense_header` and `expense_detail`, making offline sync retries 100% idempotent with zero post-sync local PK rewriting. |
| **5** | **Driver Handover Audit (Option A)** | **Atomic RPC + System Message:** Provide `public.handover_load_order_driver(p_load_order_id uuid)` (`SECURITY DEFINER`) to atomically swap the outgoing primary driver with the assigned takeover driver (`is_takeover_driver = false`) and insert `"Driver handover: [Outgoing Driver] -> [Incoming Driver]"` into `public.load_order_message`. |
| **6** | **Expense Type Filtering (Option A)** | **Scoped Driver Sync:** Pull only active `expense_type` rows where `is_driver_expense = true` plus linked `expense_type_truck` rows. In `ExpenseAddView.vue`, exclude `system_code === 'FUEL'` and display expense types that either have zero `expense_type_truck` rows or explicitly include the selected `truck_id`. |

### End-to-End Clean Core Architecture

```mermaid
graph TD
    subgraph Client ["trucking-hero-driver-pwa (Vite 8 + Vue 3.5 SPA/PWA)"]
        Views["Transplanted Views & 5 Shared Components"]
        Prog["useTripProgression (Dynamic PICKUP/DROPOFF + SCALE Banner)"]
        Dexie[("TruckingHeroDriverDb (Dexie v1 Normalized)")]
        Blobs[("document_blobs Cache")]
        Queue[("sync_queue (Idempotent UUID Ops)")]
        AuthStore[("auth_sessions (Dexie SupportedStorage)")]
        SyncSvc["syncService.ts + storageService.ts"]
        AuthDeliv["authDelivery.ts (EmailOtpAuthProvider)"]
        SW["src/workers/sw.ts (Workbox injectManifest)"]
    end

    subgraph Supabase ["Supabase Backend (trucking-hero-cntrl Schema)"]
        Edge["Edge Fn: check-and-send-magic-link"]
        Auth["Supabase Auth + custom_access_token_hook"]
        PG[("PostgreSQL + Scoped Driver RLS")]
        RPC1["RPC: save_expense_transaction (Client UUID Upsert)"]
        RPC2["RPC: handover_load_order_driver (SECURITY DEFINER + System Msg)"]
        Buckets[("Private Storage: load-order-documents & expense-documents")]
    end

    Views <-->|liveQuery| Dexie
    Views <--> Prog
    Prog --> Dexie
    Views -->|Immediate Local Write + Enqueue| Queue
    SW -->|periodicsync / TRIGGER_SYNC| SyncSvc
    Queue <--> SyncSvc
    Dexie <--> SyncSvc
    Blobs <--> SyncSvc
    AuthStore <--> SyncSvc
    Views -->|sendLoginLink| AuthDeliv
    AuthDeliv --> Edge
    Edge --> Auth
    Auth --> AuthStore
    SyncSvc <-->|Typed PostgREST| PG
    SyncSvc -->|Idempotent Expense/Fuel Save| RPC1
    SyncSvc -->|Atomic Handover + Audit Note| RPC2
    SyncSvc <-->|Upload & Pre-fetch Signed URLs| Buckets
```

---

## 1. Target Stack & Folder Structure

### 1.1 Toolchain & Dependency Alignment with `trucking-hero-cntrl`

Because the PWA uses `@supabase/supabase-js` directly with publishable anon keys, scoped PostgreSQL RLS policies, and Supabase Edge Functions, the Nuxt/Nitro BFF (`server/**`, `NUXT_AIRTABLE_PAT`, custom `jose` HS256 JWT signing) is retired completely. Core build, framework, styling, type-checking, and linting dependencies match `trucking-hero-cntrl/package.json` verbatim:

| Category | Retired (`trucking-hero-pwa`) | Target (`trucking-hero-driver-pwa`) | Alignment Notes |
| :--- | :--- | :--- | :--- |
| **Build & Bundler** | `nuxt ^4.2.2`, `@pinia/nuxt` | `vite ^8.2.1`, `@vitejs/plugin-vue ^6.0.8`, `npm-run-all2 ^9.0.2` | Exact match with `trucking-hero-cntrl`; pure SPA/PWA build (`dist/`). |
| **UI & Routing** | `vue ^3.5.25`, `vue-router ^4.6.3` (file-based) | `vue ^3.5.40`, `vue-router ^5.2.0` (explicit `src/router/index.ts`) | Exact match with `trucking-hero-cntrl`; preserves all 20 existing URL paths. |
| **State Management** | `pinia ^3.0.4`, `pinia-plugin-persistedstate ^4.7.1` | `pinia ^4.0.2` (no `pinia-plugin-persistedstate`) | Matches `trucking-hero-cntrl`; eliminates sync flag persistence deadlocks (Guideline 6.2). |
| **Backend & Auth SDK** | `dotenv`, `jose`, Nitro `/api/*` | `@supabase/supabase-js ^2.110.8` | Exact match with `trucking-hero-cntrl`; typed via `Database` (`PostgrestVersion: "14.5"`). |
| **Styling** | `@nuxtjs/tailwindcss ^6.14.0` (Tailwind v3), `tailwind.config.ts` | `tailwindcss ^4.3.3`, `@tailwindcss/postcss ^4.3.3` | Exact match with `trucking-hero-cntrl`; preserves all `:root`/`.dark` CSS custom properties. |
| **Offline DB & Reactivity** | `dexie ^4.2.1`, `@vueuse/nuxt`, `@vueuse/rxjs`, `rxjs` | `dexie ^4.2.1`, `@vueuse/core ^14.1.0`, `@vueuse/rxjs ^14.1.0`, `rxjs ^7.8.2` | Retains battle-tested reactive `useObservable(liveQuery(...))` pattern. |
| **PWA & Service Worker** | `@vite-pwa/nuxt ^1.1.0` | `vite-plugin-pwa ^1.0.0`, `workbox-precaching ^7.3.0`, `workbox-routing ^7.3.0` | `strategies: 'injectManifest'` compiling `src/workers/sw.ts` with TypeScript. |
| **PDF, Date & Icons** | `jspdf ^4.2.1`, `lucide-vue-next ^0.561.0` | `jspdf ^4.2.1`, `lucide-vue-next ^0.561.0`, `date-fns ^4.4.0` | Preserves transplanted `DocumentCapture.vue` & `pdf.ts` without icon or PDF changes. |
| **TypeScript & Linting** | `@nuxt/test-utils` | `typescript ~6.0.0`, `vue-tsc ^3.3.7`, `oxlint ^1.73.0`, `eslint ^10.7.0`, `prettier 3.9.5` | Exact match with `trucking-hero-cntrl` (`npm run type-check`, `npm run lint`). |
| **Testing** | `vitest ^4.1.7`, `happy-dom`, `fake-indexeddb ^6.2.5` | `vitest ^4.1.10`, `@vue/test-utils ^2.4.11`, `jsdom ^29.1.1`, `fake-indexeddb ^6.2.5`, `vite-plugin-mkcert ^1.17.6` | Matches `trucking-hero-cntrl` Vitest runner + `fake-indexeddb` for offline Dexie specs. |

**Environment Variables (`.env` / `.env.example`):**
```ini
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable-anon-key>
VITE_APP_NAME="Trucking Hero Driver"
```

### 1.2 Tailwind v4 + Legacy CSS Custom Properties Parity (`src/assets/main.css`)

In `trucking-hero-pwa`, ~90% of styling uses scoped CSS referencing `:root` / `.dark` custom properties (`var(--primary-color)`, `var(--card-background)`, etc.), while ~10% uses Tailwind utility classes (`bg-primary`, `rounded-xl`, `flex`, `gap-2`). Replacing `tailwind.config.ts` with Tailwind v4's `@theme` and `@custom-variant` in `src/assets/main.css` guarantees pixel-identical light and dark mode rendering:

```css
@import "tailwindcss";
@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --color-primary: #007bff;
  --color-secondary: #6c757d;
  --color-background: #f8f9fa;
  --color-text: #212529;
  --radius-xl: 8px;
}

:root {
  --primary-color: #007bff;
  --secondary-color: #6c757d;
  --background-color: #f8f9fa;
  --card-background: #ffffff;
  --text-color: #212529;
  --text-muted: #6b7280;
  --border-color: #e5e7eb;
  --input-bg: #ffffff;
  --font-family: 'Inter', sans-serif;
  --spacing-unit: 1rem;
  --border-radius: 8px;
}

.dark {
  --background-color: #111827;
  --card-background: #1f2937;
  --text-color: #f9fafb;
  --text-muted: #9ca3af;
  --border-color: #374151;
  --input-bg: #111827;
}

body {
  margin: 0;
  font-family: var(--font-family);
  background-color: var(--background-color);
  color: var(--text-color);
  -webkit-font-smoothing: antialiased;
  transition: background-color 0.3s, color 0.3s;
}

* {
  box-sizing: border-box;
}

a {
  text-decoration: none;
  color: inherit;
}

button {
  cursor: pointer;
}
```

### 1.3 Target Directory Structure (`src/` Layout)

Aligned with `trucking-hero-cntrl` (`@` -> `./src` alias in `vite.config.ts` and `tsconfig.app.json`):

```text
trucking-hero-driver-pwa/
├── index.html                          # SPA entry point + PWA theme/apple-touch-icon meta tags
├── package.json
├── postcss.config.js                   # @tailwindcss/postcss
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.node.json
├── vite.config.ts                      # vue(), VitePWA({ strategies: 'injectManifest', srcDir: 'src/workers', filename: 'sw.ts' }), mkcert()
├── vitest.config.ts
├── eslint.config.ts
├── public/                             # Verbatim PWA icons & static assets from trucking-hero-pwa/public
├── docs/                               # Architecture & specification docs (updated in Milestone 4)
├── migration-context/
│   ├── database.types.ts               # Exported Supabase types reference
│   ├── public_schema.sql               # Exported Supabase schema reference
│   └── sql/                            # Ready-to-review Phase 2 backend SQL scripts
│       ├── 20261208100000_driver_pwa_rls_and_rpcs.sql
│       └── verify_driver_pwa_rls_and_rpcs.sql
└── src/
    ├── main.ts                         # createApp(App) + Pinia + Vue Router
    ├── App.vue                         # Root shell, Toast host, non-blocking timer & SW boot (Guideline 6.1/6.2)
    ├── assets/
    │   └── main.css                    # Tailwind v4 @theme + verbatim :root/.dark variables
    ├── types/
    │   ├── database.types.ts           # Generated Supabase Database types (copied from migration-context)
    │   ├── domain.ts                   # Normalized Dexie row interfaces & UI view models
    │   └── sync.ts                     # DomainSyncOperation union & sync status contracts
    ├── lib/
    │   └── supabase.ts                 # Singleton createClient<Database> using dexieAuthStorage (Window + SW safe)
    ├── db/
    │   ├── index.ts                    # TruckingHeroDriverDb (Dexie v1), legacy HeroDb deletion, ring-buffered app_logs
    │   └── authStorage.ts              # Supabase SupportedStorage backed by db.auth_sessions
    ├── services/
    │   ├── authDelivery.ts             # AuthDeliveryProvider interface + EmailOtpAuthProvider (check-and-send-magic-link)
    │   ├── authService.ts              # Session verification, profile hydration, same-user vs cross-user cache policy
    │   ├── syncService.ts              # Worker-safe pull & push sync engine (processSyncQueue + pullAllTables)
    │   ├── storageService.ts           # Private bucket upload, signed-URL refresh, and offline Blob pre-fetching
    │   └── diagnosticsService.ts       # Local app_logs + sync_queue JSON bundle builder & Web Share / download helper
    ├── stores/
    │   └── app.ts                      # Ephemeral Pinia store: isOnline, isSyncing, lastSyncAt, toast, deferredInstallPrompt
    ├── composables/
    │   ├── useTripProgression.ts       # Dynamic PICKUP/DROPOFF state machine + SCALE waypoint banner resolver
    │   ├── useSync.ts                  # Typed enqueue helpers (enqueueTripProgression, enqueueExpense, etc.) + manual sync trigger
    │   ├── useBootstrap.ts             # Post-login initial sync & reactive readiness state
    │   └── useDarkMode.ts              # Dark mode toggle persisted to localStorage ('hero-theme')
    ├── router/
    │   └── index.ts                    # Explicit Vue Router 5 routes (all 20 paths) + offline-safe auth navigation guard
    ├── components/                     # 5 Verbatim Shared Components from trucking-hero-pwa
    │   ├── BrandLogo.vue
    │   ├── ConfirmationModal.vue
    │   ├── DocumentCapture.vue
    │   ├── QueueUpdateModal.vue
    │   └── Toast.vue
    ├── utils/
    │   ├── coordinates.ts              # PostGIS EWKB hex / WKT / GeoJSON parser + Google Maps URL builder (from cntrl)
    │   ├── image.ts                    # Client-side canvas compression <= 1024px (verbatim from trucking-hero-pwa)
    │   ├── pdf.ts                      # Multi-photo to PDF blob generator via jspdf (verbatim from trucking-hero-pwa)
    │   └── paymentMethod.ts            # UI payment label <-> Database['public']['Enums']['payment_method_enum'] mapper
    ├── views/                          # 20 Transplanted Views matching legacy URL structure
    │   ├── HomeView.vue                # /
    │   ├── LoginView.vue               # /login
    │   ├── SessionExpiredView.vue      # /session-expired
    │   ├── SettingsView.vue            # /settings
    │   ├── LoadDetailsView.vue         # /load-details
    │   ├── AddNoteView.vue             # /add-note
    │   ├── auth/
    │   │   └── VerifyAuthView.vue      # /auth/verify
    │   ├── load-status/
    │   │   ├── LoadStatusPickupView.vue   # /load-status/load-status-pickup
    │   │   ├── LoadStatusDropoffView.vue  # /load-status/load-status-dropoff
    │   │   └── SummaryView.vue            # /load-status/summary-view
    │   ├── driver-change/
    │   │   ├── InitiateDriverChangeView.vue # /driver-change/initiate-driver-change
    │   │   └── DriverChangeSyncView.vue     # /driver-change/driver-change-sync
    │   ├── fuel-expense/
    │   │   ├── SelectTruckView.vue     # /fuel-expense/select-truck
    │   │   ├── TruckOrdersView.vue     # /fuel-expense/truck-orders
    │   │   ├── FuelOrderView.vue       # /fuel-expense/fuel-order
    │   │   ├── CompleteOrderView.vue   # /fuel-expense/complete-order
    │   │   └── FuelOrderHistView.vue   # /fuel-expense/fuel-order-hist
    │   ├── expenses/
    │   │   ├── ExpenseAddView.vue      # /expenses/expense-add
    │   │   └── ExpenseView.vue         # /expenses/expense-view
    │   └── history/
    │       └── HistoryView.vue         # /history/history-view
    ├── workers/
    │   └── sw.ts                       # Workbox precache + periodicsync + message ('TRIGGER_SYNC') invoking syncService
    └── __tests__/                      # Ported & expanded Vitest suites (fake-indexeddb + @vue/test-utils)
```

### 1.4 Decoupled Login Trigger (`src/services/authDelivery.ts`)

To align immediately with `trucking-hero-cntrl`'s `check-and-send-magic-link` Edge Function while keeping WhatsApp magic-link delivery pluggable later without touching `LoginView.vue` or `VerifyAuthView.vue`:

```ts
export type AuthDeliveryChannel = 'email' | 'whatsapp'

export interface AuthDeliveryResult {
  channel: AuthDeliveryChannel
  destinationHint: string
}

export interface AuthDeliveryProvider {
  readonly channel: AuthDeliveryChannel
  sendLoginLink(identifier: string, redirectTo: string): Promise<AuthDeliveryResult>
}

/**
 * Day-1 implementation aligned with trucking-hero-cntrl/src/stores/auth.ts.
 * Invokes the existing Supabase Edge Function 'check-and-send-magic-link'.
 * A future WhatsAppMagicLinkProvider can implement AuthDeliveryProvider
 * without altering session storage, router guards, or VerifyAuthView.vue.
 */
export class EmailOtpAuthProvider implements AuthDeliveryProvider {
  readonly channel = 'email' as const

  async sendLoginLink(email: string, redirectTo: string): Promise<AuthDeliveryResult> {
    const normalizedEmail = email.trim().toLowerCase()
    const { data, error } = await supabase.functions.invoke('check-and-send-magic-link', {
      body: { email: normalizedEmail, redirectTo },
    })

    if (error || data?.error) {
      throw new Error(data?.error || error?.message || 'Unable to send login link.')
    }

    return { channel: 'email', destinationHint: normalizedEmail }
  }
}
```

### 1.5 Non-Blocking Timer & Service Worker Boot Rules (Guidelines 6.1 & 6.2)

`src/App.vue` and `src/stores/app.ts` strictly preserve the hard-won offline lifecycle rules from Project Guidelines Section 6:
1. **No Persisted Sync Flags:** `useAppStore` keeps `isSyncing` and `backgroundSyncStarted` purely in memory (`ref(false)`), and `App.vue` calls `appStore.resetSyncStatus()` at the top of `onMounted`.
2. **Listeners & Timers Before Initial Sync:** `App.vue` registers the 10-minute `setInterval` timer, `window.addEventListener('online', ...)`, and `document.addEventListener('visibilitychange', ...)` **before** triggering `syncService.runFullSync('startup')`.
3. **Un-awaited Service Worker Registration:** Service Worker registration and `navigator.serviceWorker.ready` run inside a fire-and-forget async helper (`void initServiceWorkerBackgroundSync()`) so slow SW activation or dev SSL hiccups never block UI rendering or foreground sync timers.
4. **Structured Boot Logs:** Logs `[DEBUG_LOG] Periodic sync timer started. Next sync scheduled for approx. {TIME}`, `[DEBUG_LOG] Starting periodic 10-minute sync. Next sync scheduled for approx. {TIME}`, and `[DEBUG_LOG] Running initial sync on startup` to both `console` and `db.app_logs`.

---

## 2. Normalized Dexie v1 Schema & Domain Sync Queue

### 2.1 Clean Cutover & Multi-Session Cache Policy (`TruckingHeroDriverDb`)

1. **Legacy Database Cleanup on First Boot:** On startup, `initDatabase()` checks `Dexie.getDatabaseNames()` and deletes legacy Airtable IndexedDB instances (`HeroDb`, `TruckingHeroDB`) once so stale `rec...` caches never consume mobile storage quota.
2. **Same-User Re-Authentication (Zero Data Loss):** If a driver's refresh token eventually expires after weeks offline and they re-authenticate via `/login` as the **same** `user_id` (`existingProfile.id === session.user.id`), all domain tables, cached `document_blobs`, and pending `sync_queue` operations are **preserved** and immediately flushed (`processSyncQueue()`) before pulling fresh server state.
3. **Cross-User Device Handover:** If a *different* driver logs in on a shared handset (`existingProfile && existingProfile.id !== session.user.id`), all tenant/driver domain tables and `document_blobs` are cleared inside a transaction before hydrating the new user's profile.

### 2.2 IndexedDB-Backed Supabase `SupportedStorage` (`src/db/authStorage.ts`)

Standard `@supabase/supabase-js` defaults to `window.localStorage`, which is undefined inside `ServiceWorkerGlobalScope` (`src/workers/sw.ts`). Storing auth sessions in `db.auth_sessions` lets both threads share `access_token` and `refresh_token` rotation seamlessly:

```ts
import type { SupportedStorage } from '@supabase/supabase-js'
import { db } from './index'

export const dexieAuthStorage: SupportedStorage = {
  async getItem(key: string): Promise<string | null> {
    const row = await db.auth_sessions.get(key)
    return row?.value ?? null
  },
  async setItem(key: string, value: string): Promise<void> {
    await db.auth_sessions.put({
      key,
      value,
      updated_at: new Date().toISOString(),
    })
  },
  async removeItem(key: string): Promise<void> {
    await db.auth_sessions.delete(key)
  },
}
```

**Offline Session Guard (`src/router/index.ts`):**
- If `db.user_profile.get('current')` exists and `!navigator.onLine`, the router guard **always allows navigation** to offline screens—even if the cached 1-hour JWT `exp` timestamp is in the past (satisfying Guideline 3.3).
- Redirect to `/session-expired` occurs **only** when `navigator.onLine === true` AND Supabase returns a terminal refresh-token error (`AuthApiError` with status `400`/`401` on `refreshSession()`).

### 2.3 Dexie `version(1)` Schema & Indexes (`src/db/index.ts`)

```ts
import Dexie, { type EntityTable } from 'dexie'

export class TruckingHeroDriverDb extends Dexie {
  auth_sessions!: EntityTable<AuthSessionRow, 'key'>
  user_profile!: EntityTable<UserProfileRow, 'key'>

  // Reference & Lookup Tables
  trucks!: EntityTable<TruckRow, 'id'>
  drivers!: EntityTable<DriverRow, 'id'>
  locations!: EntityTable<LocationRow, 'id'>
  location_fuel_prices!: EntityTable<LocationFuelPriceRow, 'id'>
  master_clients!: EntityTable<MasterClientRow, 'id'>
  commodities!: EntityTable<CommodityRow, 'id'>
  trip_statuses!: EntityTable<TripStatusRow, 'id'>
  trip_stop_types!: EntityTable<TripStopTypeRow, 'id'>
  vat_rates!: EntityTable<VatRateRow, 'id'>
  expense_types!: EntityTable<ExpenseTypeRow, 'id'>
  expense_type_trucks!: EntityTable<ExpenseTypeTruckRow, 'id'>

  // Operational Load Tables (Normalized)
  load_orders!: EntityTable<LoadOrderRow, 'id'>
  load_order_stops!: EntityTable<LoadOrderStopRow, 'id'>
  load_order_drivers!: EntityTable<LoadOrderDriverRow, 'id'>
  load_order_messages!: EntityTable<LoadOrderMessageRow, 'id'>

  // Operational Fuel & Ad-Hoc Driver Expenses
  expenses!: EntityTable<LocalExpenseRow, 'id'>

  // Offline Binary Storage, Domain Sync Queue & Local Diagnostics
  document_blobs!: EntityTable<DocumentBlobRow, 'key'>
  sync_queue!: EntityTable<SyncQueueItem, 'id'>
  app_logs!: EntityTable<AppLogRow, 'id'>

  constructor() {
    super('TruckingHeroDriverDb')

    this.version(1).stores({
      auth_sessions: 'key',
      user_profile: 'key, user_id, trucking_hero_client_id',

      trucks: 'id, status, registration_number',
      drivers: 'id, status, username',
      locations: 'id, location_type_name, status',
      location_fuel_prices: 'id, location_id, [location_id+effective_start_date]',
      master_clients: 'id, status',
      commodities: 'id, status',
      trip_statuses: 'id, name, sort_order',
      trip_stop_types: 'id, code',
      vat_rates: 'id, vat_rate_type',
      expense_types: 'id, system_code, is_driver_expense, status',
      expense_type_trucks: 'id, expense_type_id, truck_id, [expense_type_id+truck_id]',

      load_orders: 'id, load_order_number, truck_id, trip_status_id, is_current_load, updated_on',
      load_order_stops:
        'id, load_order_id, [load_order_id+location_sequence_number], stop_type_code, is_completed',
      load_order_drivers:
        'id, load_order_id, driver_id, [load_order_id+is_takeover_driver], [driver_id+is_takeover_driver]',
      load_order_messages: 'id, load_order_id, created_on',

      expenses:
        'id, expense_type_id, truck_id, driver_id, status, is_fuel_order, expense_date, sync_state',

      document_blobs: 'key, entity_id, bucket, storage_path, sync_state',
      sync_queue: '++id, status, op_type, entity_id, created_at',
      app_logs: '++id, level, category, timestamp',
    })
  }
}
```

### 2.4 Normalized TypeScript Row Contracts (`src/types/domain.ts`)

Every field uses exact PostgreSQL column naming and native enum unions from `migration-context/database.types.ts`—zero `airtableId` or `fld...` properties:

```ts
import type { Enums } from './database.types'

export type PaymentMethod = Enums<'payment_method_enum'> // 'Account' | 'Fleet Card' | 'Cash' | 'EFT' | 'Bank Card'
export type ExpenseStatus = Enums<'expense_status_enum'> // 'Open Order' | 'Incomplete' | 'Complete'
export type FeatureUsage = Enums<'feature_usage_enum'>   // 'Required' | 'Optional' | 'Disabled'
export type VatRateType = Enums<'vat_rate_type_enum'>    // 'standard' | 'zero-rated' | 'exempt'
export type StopTypeCode = 'PICKUP' | 'DROPOFF' | 'SCALE'
export type TripStatusName =
  | 'Trip not started'
  | 'Driving'
  | 'Waiting'
  | 'Busy loading'
  | 'Done with pickups'
  | 'Busy offloading'
  | 'Done with trip'

export interface UserProfileRow {
  key: 'current'
  user_id: string                  // auth.users.id === trucking_hero_user.id (UUID)
  trucking_hero_client_id: string  // tenant UUID from JWT app_metadata / trucking_hero_user
  tenant_name: string
  country_id: string
  fuel_order_usage: FeatureUsage
  username: string
  first_name: string
  last_name: string
  full_name: string
  email: string
  roles: Enums<'app_role_enum'>[]
  synced_at: string
}

export interface TruckRow {
  id: string
  name: string
  registration_number: string
  fuel_tank_capacity_litre: number | null
  max_range_per_tank_km: number | null
  prior_max_odometer_km: number | null // Populated via get_truck_prior_max_odometer RPC
  status: Enums<'record_status_enum'>
}

export interface LocationRow {
  id: string
  name: string
  location_type_id: string
  location_type_name: 'Pick Up / Drop Off' | 'Fuel - Commercial' | 'Fuel - Negotiated' | string
  address: string | null
  latitude: number | null              // Decoded once on pull via utils/coordinates.ts
  longitude: number | null
  google_maps_url: string | null       // Pre-built https://www.google.com/maps/search/?api=1&query={lat},{lng}
  status: Enums<'record_status_enum'>
}

export interface LocationFuelPriceRow {
  id: string
  location_id: string
  effective_start_date: string         // YYYY-MM-DD
  effective_end_date: string           // YYYY-MM-DD
  price_rand_litre: number
}

export interface ExpenseTypeRow {
  id: string
  name: string
  system_code: string | null           // 'FUEL' for fuel orders, null for ad-hoc expenses
  vat_rate_type: VatRateType
  max_expense_amount: number | null
  is_driver_expense: boolean
  scope_name: string                   // 'Single Truck' | ...
  status: Enums<'record_status_enum'>
}

export interface ExpenseTypeTruckRow {
  id: string
  expense_type_id: string
  truck_id: string
}

export interface LoadOrderRow {
  id: string
  load_order_number: number
  trucking_hero_client_id: string
  master_client_id: string
  commodity_id: string
  truck_id: string | null
  load_order_status_id: string
  load_order_status_name: string       // e.g. 'Accepted', 'Completed', 'Rejected'
  trip_status_id: string
  trip_status_name: TripStatusName
  current_stop_sequence: number
  is_current_load: boolean             // Joined from truck_current_load_view.is_current_load
  load_confirmation_number: string | null
  truck_stop_order_doc_url: string | null
  load_doc_url: string | null
  offload_doc_url: string | null
  proof_of_delivery_doc_url: string | null
  proof_of_delivery_number: string | null
  empty_pickup_weight_ton: number | null
  full_pickup_weight_ton: number | null
  empty_dropoff_weight_ton: number | null
  full_dropoff_weight_ton: number | null
  sync_state: 'synced' | 'pending' | 'orphaned'
  updated_on: string
}

export interface LoadOrderStopRow {
  id: string
  load_order_id: string
  stop_type_id: string
  stop_type_code: StopTypeCode         // 'PICKUP' | 'DROPOFF' | 'SCALE'
  location_id: string
  location_sequence_number: number     // 1-based true route sequence
  scheduled_date: string | null
  scheduled_time: string | null
  alternative_route_url: string | null
  queue_order_number: number | null    // Native integer (replaces legacy string '1'..'10+')
  queue_updated_on: string | null
  is_completed: boolean
  completed_on: string | null
}

export interface LoadOrderDriverRow {
  id: string
  load_order_id: string
  driver_id: string
  is_takeover_driver: boolean          // false = primary driver, true = incoming takeover driver
}

export interface LoadOrderMessageRow {
  id: string                           // Client-generated UUID for offline notes
  load_order_id: string
  sender_user_id: string
  message_text: string
  is_acknowledged: boolean
  created_on: string
}

export interface LocalExpenseRow {
  id: string                           // Server UUID (Open Order) OR client-generated UUID (ad-hoc expense)
  detail_id: string                    // expense_detail.id (client-generated UUID on ad-hoc creation)
  expense_number: number | null        // Assigned by DB sequence on sync; null while offline-pending
  expense_type_id: string
  is_fuel_order: boolean               // true when expense_type.system_code === 'FUEL'
  truck_id: string
  driver_id: string | null
  expense_date: string                 // YYYY-MM-DD
  status: ExpenseStatus                // 'Open Order' | 'Incomplete' | 'Complete'
  payment_method: PaymentMethod
  amount_incl_vat: number
  vat_rate_perc: number
  supplier_order_number: string | null
  supplier_order_doc_url: string | null
  slip_doc_url: string | null
  // Fuel-specific columns (populated when is_fuel_order === true)
  location_id: string | null
  litres_pumped: number | null
  price_per_litre: number | null
  odometer_km: number | null
  odometer_photo_url: string | null
  pump_photo_1_url: string | null
  pump_photo_2_url: string | null
  sync_state: 'synced' | 'pending' | 'orphaned'
  updated_on: string
}

export interface DocumentBlobRow {
  key: string                          // e.g. `${entity_id}:load_doc` or `${entity_id}:slip`
  entity_id: string                    // load_order.id or expense_header.id
  bucket: 'load-order-documents' | 'expense-documents'
  storage_path: string                 // `{tenantId}/{folder}/{timestamp}_{filename}`
  mime_type: string                    // 'application/pdf' | 'image/jpeg'
  file_name: string
  blob: Blob
  sync_state: 'cached' | 'pending_upload' | 'uploaded'
  created_at: string
}

export interface AppLogRow {
  id?: number
  timestamp: string
  level: 'debug' | 'info' | 'warn' | 'error'
  category: 'sync' | 'auth' | 'trip' | 'expense' | 'storage' | 'sw' | 'ui'
  message: string
  context?: Record<string, unknown>
}
```

### 2.5 Scoped Pull Sync Matrix (`src/services/syncService.ts`)

All pull queries execute concurrently in two waves (Reference Lookups -> Operational Records) using `@supabase/supabase-js`:

| Dexie Table | Supabase Source & Scoped Filter | Offline Optimization Details |
| :--- | :--- | :--- |
| `user_profile` | `trucking_hero_user` (`id = auth.uid()`) joined with `trucking_hero_client` (`id, name, country_id, fuel_order_usage`) & `trucking_hero_user_role` | Hydrates tenant config (`fuel_order_usage`, `country_id`) in 1 query. |
| `trip_statuses`, `trip_stop_types`, `vat_rates` | `trip_status` (`status = 'active'`), `trip_stop_type`, `vat_rate` (`country_id = profile.country_id`) | Allows offline VAT calculation (`standard` -> 15%, `zero-rated`/`exempt` -> 0%) for `save_expense_transaction`. |
| `trucks` | `truck` (`status = 'active'`) + RPC `get_truck_prior_max_odometer` | Pre-populates `prior_max_odometer_km` for offline odometer validation in `CompleteOrderView.vue`. |
| `drivers` | `trucking_hero_user` (`status = 'active'`) inner-joined with `trucking_hero_user_role` (`app_role = 'driver'`) | Populates driver handover names and load driver display names. |
| `locations` & `location_fuel_prices` | `location` (`status = 'active'`) joined with `location_type(name)` + `location_fuel_price` (`effective_end_date >= today - 30d`) | Decodes PostGIS EWKB `coordinates` once on pull into `latitude`, `longitude`, and `google_maps_url`. |
| `master_clients` & `commodities` | `trucking_hero_client_client` (`status = 'active'`) -> `master_client`, and `commodity` (`status = 'active'`) | Drives `is_weighted_commodity` checks offline on Pickup/Drop-off summaries. |
| `expense_types` & `expense_type_trucks` | **Decision 6:** `expense_type` (`status = 'active' AND is_driver_expense = true`) + `expense_type_truck` (`expense_type_id IN (...)`) | Syncs only driver-eligible types + their truck restrictions (includes `system_code = 'FUEL'` for fuel orders; UI filters `'FUEL'` out of Other Expenses). |
| `load_orders` (+ stops, drivers, messages) | `load_order` (`is_deleted = false`) where driver is in `load_order_driver`, joined with `load_order_stop`, `load_order_driver`, `load_order_message`, and `truck_current_load_view(is_current_load)` | Pulls active trips (`trip_status.name != 'Done with trip'`) plus recent completed trips (last 30 days) for `HistoryView.vue`. Never overwrites rows with pending `sync_queue` mutations. |
| `expenses` | `expense_header` (`is_deleted = false`) joined with `expense_detail` & `expense_fuel_detail` where `(status = 'Open Order') OR (expense_date >= today - 15d)` | Covers all open fuel orders across active trucks, 15-day fuel history (`FuelOrderHistView.vue`), and driver's submitted ad-hoc expenses (`ExpenseView.vue`). |

### 2.6 Private Storage Blob Caching & Signed URL Strategy (`src/services/storageService.ts`)

Both `load-order-documents` and `expense-documents` are **private** Supabase Storage buckets (5 MB limit, tenant folder prefix `{trucking_hero_client_id}/...`):

1. **Inbound Dispatcher Documents (`truck_stop_order_doc_url`, `supplier_order_doc_url`):**
   - During pull sync, if an active load or open fuel order has a non-null doc path not yet present in `db.document_blobs`, `storageService.prefetchBlob(bucket, path, key)` downloads the binary `Blob` via `supabase.storage.from(bucket).download(path)` and caches it in `db.document_blobs` (`sync_state: 'cached'`).
   - When the driver taps `📄 View Order` offline, the UI reads `db.document_blobs.get(key)` and opens `URL.createObjectURL(row.blob)` instantly without needing a live signed URL. If online and uncached, it falls back to `createSignedUrl(path, 3600)`.
2. **Outbound Driver Captures (Weighbridge PDFs, POD PDFs, Odometer/Pump/Slip JPEGs):**
   - `DocumentCapture.vue` + `image.ts` / `pdf.ts` write the compressed `Blob` directly into `db.document_blobs` (`sync_state: 'pending_upload'`) using deterministic paths matching `trucking-hero-cntrl`:
     - `load-order-documents`: `{tenantId}/weighbridge_slips/{ts}_load_doc.pdf`, `{tenantId}/weighbridge_slips/{ts}_offload_doc.pdf`, `{tenantId}/pod_docs/{ts}_pod_doc.pdf`
     - `expense-documents`: `{tenantId}/odometers/{ts}_odometer.jpg`, `{tenantId}/pumps/{ts}_pump1.jpg`, `{tenantId}/pumps/{ts}_pump2.jpg`, `{tenantId}/slips/{ts}_slip.jpg`
   - During `processSyncQueue()`, `storageService.ensureUploaded(blobKey)` uploads via `supabase.storage.from(bucket).upload(storage_path, blob, { contentType, upsert: true })` and marks `sync_state = 'uploaded'` **before** executing the parent PostgreSQL update/RPC. If the DB call fails and retries later, already-uploaded blobs skip re-uploading.

### 2.7 Idempotent Domain Sync Queue Contract (`src/types/sync.ts`)

`db.sync_queue` stores strongly typed domain operations (never raw column dictionaries or base64 strings):

```ts
export interface SyncQueueItem {
  id?: number
  op_type: DomainSyncOperation['op']
  entity_id: string                  // load_order.id or expense_header.id
  status: 'pending' | 'processing' | 'failed' | 'orphaned'
  retry_count: number                // Max 5 retries with exponential backoff (Guideline 4.2)
  last_error: string | null
  payload: DomainSyncOperation
  created_at: string
}

export type DomainSyncOperation =
  | {
      op: 'TRIP_PROGRESSION_UPDATE'
      loadOrderId: string
      completedStopId?: string
      completedOn?: string
      nextTripStatusId: string
      nextStopSequence: number
      emptyPickupWeightTon?: number | null
      fullPickupWeightTon?: number | null
      emptyDropoffWeightTon?: number | null
      fullDropoffWeightTon?: number | null
      proofOfDeliveryNumber?: string | null
      blobKeys?: {
        loadDoc?: string
        offloadDoc?: string
        podDoc?: string
      }
    }
  | {
      op: 'STOP_QUEUE_UPDATE'
      loadOrderId: string
      stopId: string
      queueOrderNumber: number
      queueUpdatedOn: string
    }
  | {
      op: 'LOAD_MESSAGE_CREATE'
      messageId: string              // Client-generated UUID (idempotent upsert)
      loadOrderId: string
      truckingHeroClientId: string
      senderUserId: string
      messageText: string
      createdOn: string
    }
  | {
      op: 'LOAD_DRIVER_HANDOVER'
      loadOrderId: string            // Calls supabase.rpc('handover_load_order_driver')
    }
  | {
      op: 'FUEL_ORDER_COMPLETE'
      expenseId: string              // Existing Open Order expense_header.id
      detailId: string               // Existing expense_detail.id
      expenseTypeId: string
      truckId: string
      driverId: string
      locationId: string
      expenseDate: string
      paymentMethod: PaymentMethod
      litresPumped: number
      odometerKm: number
      amountInclVat: number          // 0 for Negotiated (RPC calculates from location_fuel_price), slip amount for Commercial
      vatRatePerc: number
      supplierOrderNumber: string | null
      supplierOrderDocUrl: string | null
      blobKeys: {
        odometer: string
        pump1: string
        pump2?: string
        slip: string
      }
    }
  | {
      op: 'DRIVER_EXPENSE_CREATE'
      expenseId: string              // Client-generated UUID -> idempotent save_expense_transaction
      detailId: string               // Client-generated UUID -> idempotent expense_detail upsert
      expenseTypeId: string
      truckId: string
      driverId: string
      expenseDate: string
      paymentMethod: PaymentMethod
      amountInclVat: number
      vatRatePerc: number
      blobKeys: {
        slip: string
      }
    }
```

**Retry, Conflict & Zombie Record Rules (Guideline 4.2 & 4.3):**
- Items process FIFO (`ORDER BY id ASC`).
- Transient network/5xx errors increment `retry_count` (up to `5`) and log to `db.app_logs` (`category: 'sync', level: 'warn'`).
- If Supabase reports the target `load_order` or `expense_header` was soft-deleted or no longer exists (`PGRST116` / `'Load order not found'` / `'Fuel order not found'`), the queue item transitions to `status = 'orphaned'`, the local row is marked `sync_state = 'orphaned'`, and a non-blocking Toast notifies the driver without stalling subsequent queue items.

---

## 3. Dynamic `useTripProgression` State Machine

### 3.1 Design Goals & Backend Compatibility (`trucking-hero-cntrl`)

`src/composables/useTripProgression.ts` replaces `composables/useLoadStatus.ts` and its hardcoded 27-string `LOAD_STATES` array. It computes trip state directly from normalized Dexie tables while staying **100% compatible** with `trucking-hero-cntrl/src/stores/loadOrder.ts` and `supabase/migrations/20261111120000_ignore_scale_stops_in_trip_progression.sql`:

1. **Active Load Resolution:** A load is the driver's active load when:
   - `load_order_drivers` contains `(load_order_id = load.id, driver_id = profile.user_id, is_takeover_driver = false)`,
   - `load.is_current_load === true` (sourced from `truck_current_load_view`, or locally promoted after the previous load reaches `'Done with trip'`), and
   - `load.trip_status_name !== 'Done with trip'`.
2. **Unlimited `PICKUP` -> Unlimited `DROPOFF` Topology:** Supports `1..N` `PICKUP` stops followed by `1..M` `DROPOFF` stops (ordered by `location_sequence_number ASC`) without code changes or string-table lookups.
3. **Option A `SCALE` Waypoint Handling (Zero `trucking-hero-cntrl` Changes):**
   - `current_stop_sequence` and `trip_status` only ever land on operational stops (`stop_type_code IN ('PICKUP', 'DROPOFF')`), matching `trucking-hero-cntrl` where `SCALE` stops are ignored in `current_stop_sequence`.
   - `SCALE` stops are surfaced passively in two places:
     1. **Home Load Card Waypoint Banner:** Any `SCALE` stop whose `location_sequence_number` falls between the previously completed operational stop (`prevOpSeq`, defaulting to `0` before Pickup 1) and the active operational stop (`currentOperationalStop.location_sequence_number`)—or after the final `DROPOFF` before `'Done with trip'`—is exposed in `upcomingScaleWaypoints`.
     2. **Load Details True-Sequence List:** Rendered in exact `location_sequence_number` order alongside `PICKUP` and `DROPOFF` stops with its own `📍` Google Maps and `🛣️` alternative route actions.

### 3.2 State Transition Diagram

```mermaid
stateDiagram-v2
    [*] --> TripNotStarted: Load Assigned (seq = Pickup 1)
    TripNotStarted --> DrivingPickup: Confirm -> ('Driving', seq = Pickup 1)

    state "Pickup Loop (k = 1 .. N)" as PickupPhase {
        DrivingPickup --> WaitingPickup: Confirm -> ('Waiting', seq = Pickup k)
        WaitingPickup --> QueueModalPickup: Tap when queue_order_number != 1
        QueueModalPickup --> WaitingPickup: Save queue_order_number (1..10)
        WaitingPickup --> BusyLoading: Confirm (gated on queue_order_number == 1) -> ('Busy loading', seq = Pickup k)
        BusyLoading --> DrivingPickup: k < N -> Complete Pickup k, ('Driving', seq = Pickup k+1)
    }

    BusyLoading --> PickupSummary: k == N -> Route /load-status/load-status-pickup
    PickupSummary --> DoneWithPickups: Capture Load Doc PDF (+ Tare/Gross if weighted) -> Complete Pickup N, ('Done with pickups', seq = Drop off 1)
    DoneWithPickups --> DrivingDropoff: Confirm -> ('Driving', seq = Drop off 1)

    state "Drop-off Loop (j = 1 .. M)" as DropoffPhase {
        DrivingDropoff --> WaitingDropoff: Confirm -> ('Waiting', seq = Drop off j)
        WaitingDropoff --> QueueModalDropoff: Tap when queue_order_number != 1
        QueueModalDropoff --> WaitingDropoff: Save queue_order_number (1..10)
        WaitingDropoff --> BusyOffloading: Confirm (gated on queue_order_number == 1) -> ('Busy offloading', seq = Drop off j)
        BusyOffloading --> DrivingDropoff: j < M -> Complete Drop off j, ('Driving', seq = Drop off j+1)
    }

    BusyOffloading --> DropoffSummary: j == M -> Route /load-status/load-status-dropoff
    DropoffSummary --> DoneWithTrip: Capture Offload PDF + POD PDF + POD # (+ Weights if weighted) -> Complete Drop off M, ('Done with trip', is_current_load = false)
    DoneWithTrip --> [*]
```

### 3.3 Stop Classification & Display Label Derivation

Each operational stop receives a 1-based per-phase ordinal (`Pickup 1..N`, `Drop off 1..M`) while preserving its true database `location_sequence_number` (which may skip numbers when `SCALE` stops sit between operational stops, e.g., Seq 1 = `PICKUP` ("Pickup 1"), Seq 2 = `SCALE` ("Scale / Sample"), Seq 3 = `PICKUP` ("Pickup 2"), Seq 4 = `DROPOFF` ("Drop off 1")):

| DB `trip_status_name` | Active Operational Stop (`current_stop_sequence`) | Derived `currentDisplayLabel` (Driver UI) | Next Action / `nextDisplayLabel` | Target DB Mutation |
| :--- | :--- | :--- | :--- | :--- |
| `'Trip not started'` | `Pickup 1` (`k = 1`) | `"Trip not started"` | Confirm -> `"En route to Pickup 1"` | `trip_status = 'Driving'`, `current_stop_sequence = Pickup[0].seq` |
| `'Driving'` | `Pickup k` (`1 <= k <= N`) | `"En route to Pickup {k}"` | Confirm -> `"Waiting at Pickup {k}"` | `trip_status = 'Waiting'` |
| `'Waiting'` (`queue != 1`) | `Pickup k` | `"Waiting at Pickup {k}"` | Open `QueueUpdateModal` (`type="Pickup"`) | `load_order_stop.queue_order_number = q`, `queue_updated_on = now()` |
| `'Waiting'` (`queue == 1`) | `Pickup k` | `"Waiting at Pickup {k}"` | Confirm -> `"Busy loading at Pickup {k}"` | `trip_status = 'Busy loading'` |
| `'Busy loading'` | `Pickup k` where `k < N` | `"Busy loading at Pickup {k}"` | Confirm -> `"En route to Pickup {k+1}"` | Mark `Pickup k` `is_completed = true`; `trip_status = 'Driving'`, `current_stop_sequence = Pickup[k].seq` |
| `'Busy loading'` | `Pickup N` (final pickup) | `"Busy loading at Pickup {N}"` | Route `/load-status/load-status-pickup` (`"Done with all pickups"`) | Mark `Pickup N` `is_completed = true`; save Load Doc + optional Pickup weights; `trip_status = 'Done with pickups'`, `current_stop_sequence = Dropoff[0].seq` |
| `'Done with pickups'` | `Drop off 1` (`j = 1`) | `"Done with all pickups"` | Confirm -> `"En route to Drop off 1"` | `trip_status = 'Driving'`, `current_stop_sequence = Dropoff[0].seq` |
| `'Driving'` | `Drop off j` (`1 <= j <= M`) | `"En route to Drop off {j}"` | Confirm -> `"Waiting at Drop off {j}"` | `trip_status = 'Waiting'` |
| `'Waiting'` (`queue != 1`) | `Drop off j` | `"Waiting at Drop off {j}"` | Open `QueueUpdateModal` (`type="Drop off"`) | `load_order_stop.queue_order_number = q`, `queue_updated_on = now()` |
| `'Waiting'` (`queue == 1`) | `Drop off j` | `"Waiting at Drop off {j}"` | Confirm -> `"Busy offloading at Drop off {j}"` | `trip_status = 'Busy offloading'` |
| `'Busy offloading'` | `Drop off j` where `j < M` | `"Busy offloading at Drop off {j}"` | Confirm -> `"En route to Drop off {j+1}"` | Mark `Drop off j` `is_completed = true`; `trip_status = 'Driving'`, `current_stop_sequence = Dropoff[j].seq` |
| `'Busy offloading'` | `Drop off M` (final drop-off) | `"Busy offloading at Drop off {M}"` | Route `/load-status/load-status-dropoff` (`"Done with loads trip"`) | Mark `Drop off M` `is_completed = true`; save Offload Doc + POD Doc + `proof_of_delivery_number` + optional Drop-off weights; `trip_status = 'Done with trip'`, local `is_current_load = false` |
| `'Done with trip'` | — | `"Done with loads trip"` | `null` (Trip complete) | Promotes next queued assigned load locally if present |

*Note on Clean String Formatting:* The 4 legacy Airtable double-space typos (`'Busy loading  at Pickup 2'`, `'Waiting at  Drop off 1'`, `'Busy offloading at  Drop off 1'`, `'En route to  Drop off 2'`) are eliminated—every label uses clean single-spaced English (`Busy loading at Pickup {k}`, `Waiting at Drop off {j}`).

### 3.4 `useTripProgression` TypeScript Composable Contract

```ts
export interface EnrichedStop extends LoadOrderStopRow {
  location_name: string
  google_maps_url: string | null
  phase_ordinal: number | null       // 1..N for PICKUP, 1..M for DROPOFF, null for SCALE
  display_label: string              // 'Pickup 1', 'Drop off 2', 'Scale / Sample'
}

export interface TripProgressionState {
  orderedStops: ComputedRef<EnrichedStop[]>
  pickupStops: ComputedRef<EnrichedStop[]>
  dropoffStops: ComputedRef<EnrichedStop[]>
  currentOperationalStop: ComputedRef<EnrichedStop | null>
  upcomingScaleWaypoints: ComputedRef<EnrichedStop[]> // Option A banner data source

  currentDisplayLabel: ComputedRef<string>
  nextDisplayLabel: ComputedRef<string | null>
  currentQueuePosition: ComputedRef<number | null>
  queuePhaseLabel: ComputedRef<'Pickup' | 'Drop off'>

  isWaiting: ComputedRef<boolean>
  needsQueueUpdate: ComputedRef<boolean>              // isWaiting && currentQueuePosition !== 1
  needsConfirmation: ComputedRef<boolean>             // !needsQueueUpdate && !summaryRoute
  summaryRoute: ComputedRef<'/load-status/load-status-pickup' | '/load-status/load-status-dropoff' | null>
  isWeightedCommodity: ComputedRef<boolean>           // commodity.is_weighted_commodity === true
  hasTakeoverDriver: ComputedRef<boolean>             // Enables 'Change Driver' button on Home

  advanceStep(): Promise<void>
  updateStopQueuePosition(queueNumber: number): Promise<void>
  completePickupPhase(input: {
    loadDocBlob: Blob
    emptyWeightTon?: number
    fullWeightTon?: number
  }): Promise<void>
  completeDropoffPhase(input: {
    offloadDocBlob: Blob
    podDocBlob: Blob
    podNumber: string
    emptyWeightTon?: number
    fullWeightTon?: number
  }): Promise<void>
}
```

### 3.5 Domain Validation Rules Enforced Offline

1. **Queue Position Gate (`QueueUpdateModal.vue`):**
   - Because `queue_order_number` lives per-stop on `load_order_stops` (`integer | null`), arriving at `Pickup 2` starts with `Pickup 2.queue_order_number` (`null`) automatically—no manual string clearing required.
   - Selecting `"10+"` in `QueueUpdateModal` persists integer `10` (and displays `"10+"` when `>= 10`); driver can only confirm transition to `'Busy loading'` / `'Busy offloading'` once `queue_order_number === 1`.
2. **Weighted Commodity Gate (`commodity.is_weighted_commodity === true`):**
   - **Pickup Summary (`LoadStatusPickupView.vue`):** Requires `loadDocBlob` (multi-page PDF via `DocumentCapture.vue`) AND `empty_pickup_weight_ton > 0`, `full_pickup_weight_ton > empty_pickup_weight_ton`.
   - **Drop-off Summary (`LoadStatusDropoffView.vue`):** Requires `offloadDocBlob`, `podDocBlob`, trimmed non-empty `proof_of_delivery_number` (`maxlength="50"`, alphanumeric/hyphens allowed), AND when `is_weighted_commodity === true`, `empty_dropoff_weight_ton > 0` and `full_dropoff_weight_ton > empty_dropoff_weight_ton`.
3. **Offline Multi-Load Continuity:**
   - When `completeDropoffPhase()` sets `trip_status_name = 'Done with trip'` and `is_current_load = false` on the finished load, it checks Dexie for the lowest-numbered remaining `Accepted` load on the same `truck_id` assigned to `profile.user_id` and sets its local `is_current_load = true` immediately so the driver can start their next scheduled trip even without cell coverage.

---

## 4. UI Transplant Map

Every visual component, utility, and screen from `trucking-hero-pwa` is accounted for below across **3 transplant tiers**:
- **Tier 1 — Verbatim Copy (0 Visual or Logic Changes):** Copied directly with `@/` import path updates only.
- **Tier 2 — Frozen `<template>` & `<style scoped>`, Normalized `<script setup>` Binding (14 Views):** Identical layout, CSS, buttons, and form validations, wired to `TruckingHeroDriverDb` and `useSync()`.
- **Tier 3 — Targeted Functional / Copy Adaptations (6 Views + Global CSS):** Preserves existing card/button aesthetics while enabling dynamic stops, `SCALE` banners, local diagnostics sharing, Email OTP, and scoped `expense_type_truck` filtering.

### 4.1 Tier 1: Shared Components, Utilities & Static Assets (Verbatim Copy)

| Source (`trucking-hero-pwa`) | Target (`trucking-hero-driver-pwa`) | Transplant Notes |
| :--- | :--- | :--- |
| `components/BrandLogo.vue` | `src/components/BrandLogo.vue` | **100% verbatim.** |
| `components/DocumentCapture.vue` | `src/components/DocumentCapture.vue` | **100% verbatim** (`lucide-vue-next` camera/retake/add-page icons, multi-page capture into `generatePdfFromImages`). |
| `components/QueueUpdateModal.vue` | `src/components/QueueUpdateModal.vue` | **99% verbatim.** Emits numeric `1..10` (mapping `'10+'` <-> `10`) while keeping exact modal markup and styles. |
| `components/ConfirmationModal.vue` | `src/components/ConfirmationModal.vue` | **100% verbatim.** Receives `currentDisplayLabel` and `nextDisplayLabel` from `useTripProgression`. |
| `components/Toast.vue` | `src/components/Toast.vue` | **100% verbatim.** Bound to `useAppStore().toast`. |
| `utils/image.ts` | `src/utils/image.ts` | **100% verbatim** client-side canvas JPEG resize/compression (`<= 1024px`, `0.8` quality). |
| `utils/pdf.ts` | `src/utils/pdf.ts` | **100% verbatim** `jspdf` multi-image-to-PDF `Blob` generator. |
| `trucking-hero-cntrl/src/utils/coordinates.ts` | `src/utils/coordinates.ts` | Copied from `trucking-hero-cntrl` to parse PostGIS EWKB hex / GeoJSON / WKT into `{ lat, lng }` + `buildGoogleMapsUrl(lat, lng)`. |
| `public/*` | `public/*` | **100% verbatim** PWA manifest icons, favicons, and splash assets. |

### 4.2 Tier 2: Template & CSS Frozen Views (14 Views)

| Legacy Nuxt Page (`trucking-hero-pwa`) | Target View (`src/views/...`) | Route Path | Script-Only Adaptation Details (Template & Scoped CSS Untouched) |
| :--- | :--- | :--- | :--- |
| `pages/load-status/load-status-pickup.vue` | `load-status/LoadStatusPickupView.vue` | `/load-status/load-status-pickup` | Reads `isWeightedCommodity` from `useTripProgression`; stores `load_doc` PDF in `db.document_blobs` and calls `completePickupPhase()`. |
| `pages/load-status/load-status-dropoff.vue` | `load-status/LoadStatusDropoffView.vue` | `/load-status/load-status-dropoff` | Changes `POD #` `<input>` from `type="number"` to `type="text" maxlength="50"` (matching `varchar(50)` in PostgreSQL); calls `completeDropoffPhase()`. |
| `pages/load-status/summary-view.vue` | `load-status/SummaryView.vue` | `/load-status/summary-view` | Reads completed pickup/drop-off weights and cached PDF blobs from `db.load_orders` + `db.document_blobs`. |
| `pages/add-note.vue` | `AddNoteView.vue` | `/add-note` | Replaces direct Airtable `db.syncQueue.add` with `useSync().enqueueLoadMessage(load.id, text)` inserting a `LoadOrderMessageRow` (`crypto.randomUUID()`). |
| `pages/driver-change/initiate-driver-change.vue` | `driver-change/InitiateDriverChangeView.vue` | `/driver-change/initiate-driver-change` | Displays outgoing primary driver & incoming `is_takeover_driver = true` driver from `db.load_order_drivers` + `db.drivers`; confirms handover. |
| `pages/driver-change/driver-change-sync.vue` | `driver-change/DriverChangeSyncView.vue` | `/driver-change/driver-change-sync` | Enqueues `LOAD_DRIVER_HANDOVER` (`handover_load_order_driver` RPC), flushes queue if online, and removes the legacy artificial 3-second Airtable automation sleep. |
| `pages/fuel-expense/select-truck.vue` | `fuel-expense/SelectTruckView.vue` | `/fuel-expense/select-truck` | Queries `db.trucks` (`status === 'active'`), pre-selecting active load's `truck_id` when applicable. |
| `pages/fuel-expense/truck-orders.vue` | `fuel-expense/TruckOrdersView.vue` | `/fuel-expense/truck-orders` | Lists `db.expenses` where `is_fuel_order === true && status === 'Open Order' && truck_id === selectedTruckId`. |
| `pages/fuel-expense/fuel-order.vue` | `fuel-expense/FuelOrderView.vue` | `/fuel-expense/fuel-order` | Displays `supplier_order_number`, fuel station (`db.locations`), and opens cached `supplier_order_doc` `Blob` offline. |
| `pages/fuel-expense/complete-order.vue` | `fuel-expense/CompleteOrderView.vue` | `/fuel-expense/complete-order` | Preserves conditional amount input (`location_type_name === 'Fuel - Commercial'` vs `'Fuel - Negotiated'`), tank capacity check (`fuel_tank_capacity_litre`), and odometer range check (`prior_max_odometer_km + max_range_per_tank_km`). Enqueues `FUEL_ORDER_COMPLETE`. |
| `pages/fuel-expense/fuel-order-hist.vue` | `fuel-expense/FuelOrderHistView.vue` | `/fuel-expense/fuel-order-hist` | Queries `db.expenses` where `is_fuel_order === true && status !== 'Open Order'` (last 15 days). |
| `pages/expenses/expense-view.vue` | `expenses/ExpenseView.vue` | `/expenses/expense-view` | Queries `db.expenses` where `!is_fuel_order && driver_id === profile.user_id`, displaying `sync_state` badge (`Pending` / `Synced`) and cached slip preview. |
| `pages/history/history-view.vue` | `history/HistoryView.vue` | `/history/history-view` | Displays completed `load_orders`, message history (`load_order_messages`), and recent fuel/expense activity. |
| `pages/session-expired.vue` | `SessionExpiredView.vue` | `/session-expired` | **100% identical UI.** Routes driver back to `/login` while keeping unsynced local data intact for same-user re-login. |

### 4.3 Tier 3: Targeted Functional & Copy Adaptations (6 Views + CSS)

#### 1. `src/views/HomeView.vue` (from `pages/index.vue`)
- **Unchanged:** Header (`BrandLogo`, online/sync indicator, `🔄 Sync`, `⚙️`), `Hi, {first_name}` greeting, 7-button 4-row `.actions-grid`, `QueueUpdateModal`, `ConfirmationModal`, and conversational `.load-card` paragraphs.
- **Targeted Adaptation (Decision 2 — `SCALE` Waypoint Banner):** Inside `.load-card.conversational-layout`, renders a compact highlighted reminder banner whenever `upcomingScaleWaypoints.length > 0`:
  ```html
  <div v-for="scaleStop in upcomingScaleWaypoints" :key="scaleStop.id" class="scale-waypoint-banner">
    <div class="scale-banner-text">
      <span>⚖️</span>
      <span>Via Scale: <strong class="emphasized">{{ scaleStop.location_name }}</strong></span>
    </div>
    <button
      v-if="scaleStop.google_maps_url"
      type="button"
      class="icon-btn"
      title="Open Scale in Maps"
      @click="openMap(scaleStop.google_maps_url)"
    >
      📍
    </button>
  </div>
  ```
- **Latest Note Binding:** Displays the newest `load_order_messages` row (`ORDER BY created_on DESC LIMIT 1`), falling back to `'No notes'`.

#### 2. `src/views/LoadDetailsView.vue` (from `pages/load-details.vue`)
- **Unchanged:** `.load-details-card`, `🏠 Home` header button, `LOAD DETAIL` heading, `Truckstop order document` `📄` block, and `.detail-block.with-map` styling.
- **Targeted Adaptation (Dynamic Stops & `SCALE` in True Sequence):** Replaces hardcoded `altScaleSampleLocation`, `pickupLocation1..3`, and `dropOffLocation1..5` blocks with a single `v-for="stop in orderedStops" :key="stop.id"` loop:
  - Renders `Stop {stop.location_sequence_number} — {stop.display_label}` (`Pickup 1`, `Scale / Sample`, `Drop off 1`, etc.) with a `✅` badge when `stop.is_completed === true`.
  - Renders per-stop `scheduled_date` and `scheduled_time` directly beneath each stop when present.
  - Renders `📍` button when `stop.google_maps_url` exists and `🛣️` button when `stop.alternative_route_url` exists.

#### 3. `src/views/SettingsView.vue` (from `pages/settings.vue`)
- **Unchanged:** Profile summary, Dark Mode toggle, App version/sync status, and Logout / Install PWA controls.
- **Targeted Adaptation (Decision 3 — Local-Only App Logs + "Share Diagnostics"):** Adds a **"Troubleshooting & Diagnostics"** section with a **`📤 Share Diagnostics`** button invoking `diagnosticsService.exportDiagnostics()`:
  - Bundles `{ generatedAt, appVersion, userAgent, online, userId, tenantId, syncQueueSummary, recentSyncFailures, appLogs }` (up to 1,000 ring-buffered local log entries; zero auth tokens included).
  - If `navigator.canShare?.({ files: [diagnosticFile] })` is supported (Android Chrome / iOS Safari), opens the native mobile share sheet (`WhatsApp`, `Email`, etc.) with `trucking-hero-diagnostics-{timestamp}.json`.
  - Otherwise falls back cleanly to a browser `<a download>` file download + confirmation Toast.

#### 4. `src/views/LoginView.vue` & `src/views/auth/VerifyAuthView.vue` (from `pages/login.vue` & `pages/auth/verify.vue`)
- **`LoginView.vue` (Decision 1):** Keeps exact card, `BrandLogo`, email input, and button layout. Updates helper copy from *"link sent to you via WhatsApp"* to *"magic link sent to your email"* and calls `authDeliveryProvider.sendLoginLink(email, `${window.location.origin}/auth/verify`)`.
- **`VerifyAuthView.vue` (Decision 1):** Handles both Supabase PKCE (`?code=...` via `supabase.auth.exchangeCodeForSession`) and implicit/OTP hash/token callbacks (`?token_hash=...&type=magiclink` via `supabase.auth.verifyOtp` or `getSession()`), hydrates `db.user_profile`, triggers initial sync, and navigates to `/`.

#### 5. `src/views/expenses/ExpenseAddView.vue` (from `pages/expenses/expense-add.vue`)
- **Unchanged:** Form layout, locked truck behavior when on an active load, max expense amount hint (`Max allowed: R {max_expense_amount}`), camera slip capture, and `✅ Saved Offline!` feedback.
- **Targeted Adaptations (Decisions 4 & 6):**
  1. **Scoped Truck Filtering:** Computes `availableExpenseTypes` from `db.expense_types` + `db.expense_type_trucks`:
     ```ts
     const availableExpenseTypes = computed(() =>
       expenseTypes.value.filter((et) => {
         if (et.status !== 'active' || !et.is_driver_expense || et.system_code === 'FUEL') return false
         const allowedTrucks = truckLinksByExpenseType.value.get(et.id)
         return !allowedTrucks || allowedTrucks.size === 0 || allowedTrucks.has(formData.truckId)
       }),
     )
     ```
  2. **Payment Method Mapping (`src/utils/paymentMethod.ts`):** Maps UI dropdown options cleanly to `payment_method_enum` (`'Fleet Card'`, `'Account'`, `'Bank Card'`, `'EFT'`, `'Cash'`)—displaying familiar driver labels while storing strict PostgreSQL enum values.
  3. **Client-UUID Enqueue:** Generates `expenseId = crypto.randomUUID()` and `detailId = crypto.randomUUID()`, saves `Blob` to `db.document_blobs`, inserts `LocalExpenseRow` into `db.expenses`, and enqueues a single atomic `DRIVER_EXPENSE_CREATE` operation (removing the legacy two-step `_isImage` + post-create PK rewrite).

---

## 5. Phase 2 Backend SQL Specification

To keep `trucking-hero-cntrl` 100% untouched during review while providing ready-to-apply database artifacts, the complete PostgreSQL migration and rollback-safe verification suite are authored as standalone files inside `migration-context/sql/`:

- **Migration DDL:** [`migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql`](../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql) — Ready to copy into `trucking-hero-cntrl/supabase/migrations/` upon approval.
- **Rollback-Safe Verification Suite:** [`migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql`](../../migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql) — Wrapped in `BEGIN; ... ROLLBACK;` to smoke-test `driver` JWT claims (`app_metadata.trucking_hero_client_id` & `app_metadata.user_roles`) without persisting test rows.

### 5.1 Summary of Backend Gaps Closed for `driver` Role

| Target Object | Previous State (`public_schema.sql`) | Phase 2 Migration Change (`20261208100000_driver_pwa_rls_and_rpcs.sql`) |
| :--- | :--- | :--- |
| `public.load_order` (`UPDATE`) | Restricted to `['controller', 'fin_admin', 'sys_admin']`. | Adds `"load_order_driver_assigned_update"` allowing `driver` to `UPDATE` non-deleted tenant loads where `auth.uid()` is the active primary driver (`is_takeover_driver = false`). |
| `public.load_order_driver` (Handover) | Restricted to `['controller', 'sys_admin']`; direct RLS `UPDATE` fails `WITH CHECK` once ownership leaves `auth.uid()`. | Adds `SECURITY DEFINER` RPC `public.handover_load_order_driver(p_load_order_id uuid)` (`SET search_path = public, pg_temp`) with row-level `FOR UPDATE` locking, retry idempotency, primary swap, and system `load_order_message` audit note. |
| `public.expense_header`, `expense_detail`, `expense_fuel_detail` | `INSERT` & `UPDATE` restricted to `['sys_admin', 'fin_admin', 'controller']` (blocking `SECURITY INVOKER` `save_expense_transaction`). | Adds scoped `driver` `INSERT` & `UPDATE` policies for Contractor tenants allowing `'Open Order'` -> `'Incomplete'` completion and updates to the driver's own `'Incomplete'` rows (`driver_id = auth.uid()`). |
| `storage.objects` (`expense-documents`) | Only `SELECT` allowed `'driver'`; `INSERT` & `UPDATE` excluded `'driver'`. | Updates `"Expense Documents Storage Authenticated INSERT"` and `"UPDATE"` policies to include `'driver'::text` within the caller's `{trucking_hero_client_id}/` folder. |
| `public.save_expense_transaction(jsonb)` | Raised `'Expense record not found.'` if `id` was supplied on a new record; ignored new `details[].id` UUIDs. | Resolves `v_is_existing` (`true` vs `false`), enforces `fuel_order_usage = 'Required'` when `NOT v_is_existing`, enforces pure-driver security invariants (`driver_id = auth.uid()`, `target_status = 'Incomplete'`, `is_driver_expense = true`, `expense_type_truck` check), and upserts `expense_header` & `expense_detail` via `ON CONFLICT (id) DO UPDATE`. |
| `load_order_stop` (`UPDATE`), `load_order_message` (`INSERT`), `load-order-documents` Storage | Already include `'driver'` role in `public_schema.sql`. | **No change required.** |

### 5.2 Key Security & Idempotency Invariants Verified by `verify_driver_pwa_rls_and_rpcs.sql`

1. **Takeover / Unassigned Load Isolation:** A driver listed with `is_takeover_driver = true` (or unassigned) affects `0` rows on `UPDATE public.load_order` and raises `'Forbidden: only the active primary driver can initiate handover.'` if they call `handover_load_order_driver` prematurely.
2. **Pure-Driver Status Ceiling:** Even if a tampered client payload sends `'target_status': 'Complete'` or `'is_docs_checked': true` to `save_expense_transaction`, pure-`driver` callers are server-coerced to `'Incomplete'` with `driver_id = auth.uid()`, and existing `'Complete'` records cannot be altered.
3. **Zero-Duplicate Offline Expense Retries:** Re-submitting `save_expense_transaction` with the same client-generated `expense_header.id` and `expense_detail.id` updates the existing row in place and returns the **exact same** `expense_number` without burning gaps on normal edits.
4. **Zero-Duplicate Handover Retries:** If a mobile client loses connectivity before receiving the HTTP 200 response from `handover_load_order_driver` and replays `LOAD_DRIVER_HANDOVER`, the RPC detects the completed swap + existing `'Driver handover: ...'` `load_order_message` and returns `{ "already_completed": true }` without inserting a duplicate audit note.

---

## 6. Execution Plan

Implementation will proceed **only after explicit review and approval** of this specification and the SQL scripts in `migration-context/sql/`, broken into 4 sequential, independently testable milestones:

```mermaid
gantt
    title Clean Core + UI Transplant Execution Milestones
    dateFormat  YYYY-MM-DD
    section M1: Backend Prep
    Apply & Verify Driver RLS + RPC SQL      :m1, 2026-12-09, 1d
    section M2: Clean Core Scaffold
    Vite 8 + Tailwind 4 + Dexie v1 + Auth/SW :m2, after m1, 2d
    section M3: UI Transplant
    Components + 20 Views + Trip Progression :m3, after m2, 3d
    section M4: QA, Docs & Pilot
    Vitest Suites + Docs Refresh + Pilot     :m4, after m3, 2d
```

### Milestone 1 — Phase 2 Backend Prep (Supabase Migration & SQL Verification)
- **Scope:** Apply `migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql` to the target Supabase database (via `trucking-hero-cntrl` workflow once approved) and execute `migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql`.
- **Exit Criteria:**
  - All 6 assertions in `verify_driver_pwa_rls_and_rpcs.sql` emit `PASS` notices and roll back cleanly.
  - Regenerate / refresh `database.types.ts` so `handover_load_order_driver` is typed in `Database['public']['Functions']`.

### Milestone 2 — Clean Core Scaffold (`Vite 8` + `Dexie v1` + Auth + Worker-Safe Sync)
- **Scope:**
  - Replace Nuxt/Nitro build files (`nuxt.config.ts`, `server/`, `tailwind.config.ts`) in `trucking-hero-driver-pwa` with `Vite 8`, `Vue 3.5.40`, `Vue Router 5.2`, `Pinia 4`, `Tailwind 4`, `vite-plugin-pwa` (`injectManifest`), `oxlint`, and `eslint`.
  - Implement `TruckingHeroDriverDb` (`src/db/index.ts`), `dexieAuthStorage` (`src/db/authStorage.ts`), `supabase.ts`, `EmailOtpAuthProvider` (`src/services/authDelivery.ts`), `storageService.ts`, `syncService.ts`, `diagnosticsService.ts`, `src/workers/sw.ts`, and `App.vue` non-blocking boot timers (Guidelines 6.1 & 6.2).
- **Exit Criteria:**
  - `npm run type-check`, `npm run lint`, and `npm run build` pass with zero errors.
  - Unit tests (`fake-indexeddb`) pass for legacy `HeroDb` cleanup, `dexieAuthStorage` session sharing, offline router guard when `!navigator.onLine`, and FIFO `sync_queue` retry/orphan transitions.

### Milestone 3 — UI Transplant & Dynamic `useTripProgression`
- **Scope:**
  - Copy Tier 1 components (`BrandLogo`, `DocumentCapture`, `QueueUpdateModal`, `ConfirmationModal`, `Toast`), `image.ts`, `pdf.ts`, `coordinates.ts`, and `public/*` assets.
  - Implement `useTripProgression.ts` supporting unlimited `PICKUP` -> `DROPOFF` stops, per-stop `queue_order_number === 1` gating, `is_weighted_commodity` validations, offline next-load promotion, and Option A `SCALE` waypoint banners.
  - Transplant all 14 Tier 2 views and 6 Tier 3 views (`HomeView`, `LoadDetailsView`, `SettingsView` with **Share Diagnostics**, `LoginView`, `VerifyAuthView`, and `ExpenseAddView` with scoped `expense_type_truck` filtering).
- **Exit Criteria:**
  - Visual parity audit against `trucking-hero-pwa` across light and dark modes (`src/assets/main.css`).
  - Full offline walkthrough succeeds in Airplane Mode: start trip -> queue modal -> multi-pickup -> weighbridge PDF -> multi-dropoff with `SCALE` banner -> POD PDF -> fuel order completion -> ad-hoc expense -> reconnect & flush `sync_queue`.

### Milestone 4 — Vitest Suite Expansion, Documentation Refresh & Pilot Cutover
- **Scope:**
  - Port and expand the 14 Vitest test suites under `src/__tests__/` covering:
    1. Dynamic 5-pickup / 6-dropoff progression and `SCALE` waypoint banner visibility.
    2. Queue number gate (`queue_order_number !== 1` vs `=== 1`) per stop.
    3. Offline JWT expiry resilience (no `/session-expired` redirect while offline; same-user re-login preserves `sync_queue`).
    4. Client-UUID `DRIVER_EXPENSE_CREATE` and `FUEL_ORDER_COMPLETE` sync payload construction & `expense_type_truck` filtering.
    5. Atomic `LOAD_DRIVER_HANDOVER` + `diagnosticsService` JSON bundle generation (verifying zero auth tokens leaked).
  - Update `README.md`, `docs/architecture/overview.md` (with Mermaid diagrams), and `docs/specification/` per Project Guideline 1 to reflect the Vite + Supabase Clean Core architecture.
- **Exit Criteria:**
  - `npm run test:unit`, `npm run type-check`, `npm run lint`, and `npm run build` pass 100%.
  - Ready for staged driver handset pilot on Supabase.
