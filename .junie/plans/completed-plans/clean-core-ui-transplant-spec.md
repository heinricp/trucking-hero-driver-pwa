---
sessionId: session-261207-124353-2lit
---

# Requirements

### Overview & Goals
Generate **only** the Clean Core architecture specification (`CLEAN_CORE_SPEC.md`) and standalone supporting Supabase PostgreSQL migration & verification SQL scripts (`migration-context/sql/`) inside `trucking-hero-driver-pwa`, building directly on top of the Stage 1 audit (`stage-1-supabase-migration-audit.md`).

**No application code, dependencies, tests, or reference repositories (`trucking-hero-cntrl`, `trucking-hero-pwa`) will be modified**—executing this plan produces only the specification markdown and SQL script artifacts for review and approval prior to implementation.

Instead of wrapping legacy Airtable record shapes (`rec...`, `fld...`, `airtableId`, and 27 hardcoded `LOAD_STATES` strings), the specification blueprints a clean `Vite 8 + Vue 3.5 + TypeScript + Pinia 4 + Tailwind 4 + Dexie 4 + @supabase/supabase-js` PWA aligned with `trucking-hero-cntrl`, while transplanting the battle-tested Vue templates, CSS variables, modals, camera/PDF utilities, and UX flows from `trucking-hero-pwa` so drivers experience a ~95%–98% visually identical app with native support for unlimited `PICKUP`/`DROPOFF` stops and `SCALE` waypoints.

### Scope

#### In Scope
- Authoring `CLEAN_CORE_SPEC.md` with all 6 required sections:
  1. *Target Stack & Folder Structure*
  2. *Normalized Dexie v1 Schema & Domain Sync Queue*
  3. *Dynamic `useTripProgression` State Machine*
  4. *UI Transplant Map*
  5. *Phase 2 Backend SQL Specification*
  6. *Execution Plan*
- Generating standalone, ready-to-review SQL scripts inside `../../../migration-context/sql` (within `trucking-hero-driver-pwa`, keeping `trucking-hero-cntrl` untouched):
  - `../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql` — Complete idempotent Supabase migration script (scoped `driver` RLS policies, `expense-documents` Storage policies, `handover_load_order_driver` RPC, and client-UUID idempotent `save_expense_transaction` RPC).
  - `../../../migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql` — Rollback-wrapped (`BEGIN ... ROLLBACK;`) verification SQL script to smoke-test driver RLS, handover audit messaging, and expense retry idempotency safely.
- Incorporating all 6 locked-in architectural decisions (Client SDK + IndexedDB `SupportedStorage` + decoupled Email OTP, Option A `SCALE` Waypoint Banner, Option A Local-Only App Logs + "Share Diagnostics", Option A Client-Generated UUID Idempotency in `save_expense_transaction`, Option A `handover_load_order_driver` RPC with system `load_order_message`, and Option A Scoped `expense_type` + `expense_type_truck` Sync).

#### Out of Scope
- Implementing or modifying any PWA application code, `../../../package.json`, configuration files, or Vitest suites (deferred until explicit user approval of `CLEAN_CORE_SPEC.md` and the SQL scripts).
- Creating, modifying, or deleting any files in `trucking-hero-cntrl` or `trucking-hero-pwa` (both strictly read-only references).
- Executing migrations against a live Supabase database before user approval.
- Repeating the Airtable BFF endpoint inventory already completed in `stage-1-supabase-migration-audit.md`.

### Locked-In Functional & Architectural Requirements
1. **Auth & Sync:** Direct `@supabase/supabase-js` client using a custom Dexie-backed `SupportedStorage` adapter shared between the UI thread and Service Worker (`../../../src/workers/sw.ts`); login via `check-and-send-magic-link` Edge Function behind a decoupled `AuthDeliveryProvider` interface so WhatsApp link delivery can be plugged in later without touching UI or session code; offline token expiry never blocks local reads/writes.
2. **Dynamic Stops & `SCALE` Waypoints:** Unlimited `PICKUP` stops followed by unlimited `DROPOFF` stops driven by `(trip_status, current_stop_sequence, load_order_stops[])`. `SCALE` stops require zero changes to `trucking-hero-cntrl`: they render in true route sequence in `LoadDetailsView.vue` (with Google Maps & alt-route buttons) and surface as a highlighted waypoint reminder banner on the Home load card.
3. **Local-Only Diagnostics:** Retire `syncAppLogs`; retain structured IndexedDB `app_logs` (with automatic ring-buffer pruning) and add a **"Share Diagnostics"** action in `SettingsView.vue` using Web Share API (`navigator.share` with JSON file) and a fallback file download.
4. **Idempotent Client-UUID Expenses:** Update `public.save_expense_transaction` so client-generated `expense_header.id` (and `expense_detail.id`) UUIDs execute `INSERT ... ON CONFLICT (id) DO UPDATE` safely instead of raising `'Expense record not found.'` on initial insert, eliminating post-sync ID rewriting.
5. **Audited Atomic Driver Handover:** Provide `public.handover_load_order_driver(p_load_order_id uuid)` (`SECURITY DEFINER`) to remove the outgoing primary `load_order_driver` row, promote the `is_takeover_driver = true` row to primary (`is_takeover_driver = false`), and insert `"Driver handover: [Outgoing Driver] -> [Incoming Driver]"` into `public.load_order_message`.
6. **Scoped Driver Expense Types:** Sync only active `expense_type` rows where `is_driver_expense = true` plus matching `expense_type_truck` rows; in `ExpenseAddView.vue`, exclude `system_code === 'FUEL'` and show expense types that either have zero `expense_type_truck` rows or explicitly allow the selected `truck_id`.

# Technical Design

### Current Reference Baseline
- **`trucking-hero-cntrl` (Read-Only Toolchain & Backend Reference):** Uses `vite ^8.2.1`, `vue ^3.5.40`, `vue-router ^5.2.0`, `pinia ^4.0.2`, `tailwindcss ^4.3.3` (`@tailwindcss/postcss`), `@supabase/supabase-js ^2.110.8`, `vitest ^4.1.10`, `oxlint` + `eslint`, `../../../src` module layout (`@` alias), `src/utils/coordinates.ts` (EWKB/WKT/GeoJSON parser), `src/stores/auth.ts` (`check-and-send-magic-link`), and `src/stores/expense.ts` (`save_expense_transaction` + private Storage path conventions).
- **`trucking-hero-pwa` (Read-Only UI/UX & Offline Reference):** Contains the 20 proven Nuxt pages, 5 shared components (`BrandLogo`, `DocumentCapture`, `QueueUpdateModal`, `ConfirmationModal`, `Toast`), `assets/css/main.css` theme variables, `utils/image.ts`, `utils/pdf.ts`, non-blocking timer/Service Worker rules (Guidelines Section 6), and 14 Vitest suites.

### Key Architecture Diagram (to be included in `CLEAN_CORE_SPEC.md`)
```mermaid
graph TD
    subgraph Client ["trucking-hero-driver-pwa (Vite 8 + Vue 3.5 SPA/PWA)"]
        Views["Transplanted Views & 5 Shared Components"]
        Prog["useTripProgression (Dynamic PICKUP/DROPOFF + SCALE Banner)"]
        Dexie[("TruckingHeroDriverDb (Dexie v1 Normalized)")]
        Blobs[("document_blobs Cache")]
        Queue[("sync_queue (Idempotent UUID Ops)")]
        AuthStore[("auth_sessions (Dexie SupportedStorage)")]
        SyncSvc["syncService.ts + authService.ts"]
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
    SyncSvc -->|AuthDeliveryProvider| Edge
    Edge --> Auth
    Auth --> AuthStore
    SyncSvc <-->|Typed PostgREST| PG
    SyncSvc -->|Idempotent Expense/Fuel Save| RPC1
    SyncSvc -->|Atomic Handover + Audit Note| RPC2
    SyncSvc <-->|Upload & Pre-fetch Signed URLs| Buckets
```

---

### Detailed Blueprint for Each Section of `CLEAN_CORE_SPEC.md`

#### Section 1: Target Stack & Folder Structure
- **Toolchain Alignment:** Drop `nuxt`, `nitro`, `jose`, `dotenv`, `@nuxtjs/tailwindcss`, `@vite-pwa/nuxt`, and `server/**`. Adopt `trucking-hero-cntrl`'s exact core versions plus offline PWA packages (`vite-plugin-pwa` with `strategies: 'injectManifest'`, `dexie ^4.2.1`, `@vueuse/core`, `@vueuse/rxjs`, `rxjs`, `jspdf ^4.2.1`, `lucide-vue-next`, `fake-indexeddb`).
- **Tailwind v3 -> v4 Parity:** Replace `@tailwind base/components/utilities` and `tailwind.config.ts` with Tailwind v4 CSS directives in `../../../src/assets/main.css`:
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
  ```
  followed verbatim by the `:root` and `.dark` CSS custom properties from `trucking-hero-pwa/assets/css/main.css`.
- **Target `../../../src` Directory Layout:**
  - `../../../src/lib/supabase.ts` — Typed `createClient<Database>` configured with `dexieAuthStorage` (`autoRefreshToken: true`, `persistSession: true`, `detectSessionInUrl: true`).
  - `../../../src/db/index.ts` & `src/db/types.ts` — `TruckingHeroDriverDb` (Dexie v1) + local diagnostic logger & legacy `HeroDb` cleanup.
  - `src/services/{authDelivery.ts, syncService.ts, storageService.ts, diagnosticsService.ts}` — Decoupled login trigger (`EmailOtpAuthProvider` implementing `AuthDeliveryProvider`), pull/push sync orchestrators safe for both Window and `ServiceWorkerGlobalScope`, private bucket blob caching, and JSON diagnostics export.
  - `src/composables/{useTripProgression.ts, useSync.ts, useBootstrap.ts, useDarkMode.ts}`.
  - `../../../src/stores/app.ts` — Ephemeral UI/sync progress, toast state, PWA `beforeinstallprompt` (never persisting `backgroundSyncStarted` per Guideline 6.2).
  - `../../../src/router/index.ts` — Explicit Vue Router 5 routes mirroring existing paths (`/`, `/login`, `/auth/verify`, `/session-expired`, `/settings`, `/load-details`, `/add-note`, `/load-status/load-status-pickup`, `/load-status/load-status-dropoff`, `/load-status/summary-view`, `/driver-change/initiate-driver-change`, `/driver-change/driver-change-sync`, `/fuel-expense/*`, `/expenses/*`, `/history/history-view`) + offline-safe auth navigation guard.
  - `../../../src/components`, `src/views/`, `src/utils/{coordinates.ts, image.ts, pdf.ts, paymentMethod.ts}`, `src/workers/sw.ts`, `src/__tests__/`.

#### Section 2: Normalized Dexie v1 Schema & Domain Sync Queue
- **Clean Cutover DB (`TruckingHeroDriverDb`, `version(1)`):** Deletes legacy `HeroDb` and `TruckingHeroDB` on boot. Re-authenticating as the same `user_id` after token expiry preserves all domain tables and pending `sync_queue` items; logging in as a *different* `user_id` clears domain tables while preserving `auth_sessions`.
- **Normalized Tables & Indexes:**
  - `auth_sessions`: `'key'` (stores Supabase session JSON for UI + SW `SupportedStorage`).
  - `user_profile`: `'id'` (`user_id` UUID, `trucking_hero_client_id`, `tenant_name`, `username`, `first_name`, `last_name`, `email`, `fuel_order_usage`).
  - Lookups: `trucks` (`'id, status'`, includes `prior_max_odometer_km` fetched via `get_truck_prior_max_odometer`), `drivers` (`'id, status'`), `locations` (`'id, location_type_code, status'`, pre-parsed `latitude`, `longitude`, `google_maps_url`), `location_fuel_prices` (`'id, location_id, [effective_start_date+effective_end_date]'`), `master_clients` (`'id'`), `commodities` (`'id'`), `trip_statuses` (`'id, name, sort_order'`), `trip_stop_types` (`'id, code'`), `vat_rates` (`'id, vat_rate_type'`), `expense_types` (`'id, system_code, is_driver_expense'`), `expense_type_trucks` (`'id, expense_type_id, truck_id, [expense_type_id+truck_id]'`).
  - Operational Load Tables: `load_orders` (`'id, truck_id, trip_status_id, is_current_load, load_order_number'`), `load_order_stops` (`'id, load_order_id, [load_order_id+location_sequence_number], stop_type_code, is_completed'`), `load_order_drivers` (`'id, load_order_id, driver_id, [load_order_id+is_takeover_driver]'`), `load_order_messages` (`'id, load_order_id, created_on'`).
  - Operational Expense Tables: `expenses` (`'id, expense_type_id, truck_id, status, expense_date, is_fuel_order'`, unifying pre-authorized `'Open Order'` fuel orders, completed fuel orders within 15 days, and driver-submitted `'Incomplete'` ad-hoc expenses using client-generated UUIDs).
  - Binary & Queue Tables: `document_blobs` (`'key, entity_id, bucket, storage_path, sync_state'`), `sync_queue` (`'++id, status, op_type, entity_id, created_at'`), `app_logs` (`'++id, level, timestamp'`, capped at 1,000 entries locally).
- **Idempotent Domain Sync Queue Operations:**
  - `TRIP_PROGRESSION_UPDATE` (uploads optional weighbridge/POD blobs from `document_blobs` -> updates `load_order_stop` completion -> updates `load_order` `trip_status_id`, `current_stop_sequence`, weights, doc paths, `proof_of_delivery_number`).
  - `STOP_QUEUE_UPDATE` (updates `load_order_stop.queue_order_number` and `queue_updated_on`).
  - `LOAD_MESSAGE_CREATE` (inserts `load_order_message` with client-generated `id` / `ON CONFLICT DO NOTHING`).
  - `LOAD_DRIVER_HANDOVER` (calls `supabase.rpc('handover_load_order_driver', { p_load_order_id })`).
  - `FUEL_ORDER_COMPLETE` (uploads odometer, pump 1, optional pump 2, and slip blobs to `expense-documents` -> calls `save_expense_transaction` with existing fuel order `id` and `target_status: 'Incomplete'`).
  - `DRIVER_EXPENSE_CREATE` (uploads slip blob to `expense-documents` -> calls `save_expense_transaction` with client-generated `expense.id`, `detail.id`, `vat_rate_perc`, and `target_status: 'Incomplete'`).

#### Section 3: Dynamic `useTripProgression` State Machine
- **Inputs:** Active `load_order` (where caller is `load_order_drivers` row with `is_takeover_driver === false` and `is_current_load === true`), ordered `load_order_stops` (`ORDER BY location_sequence_number ASC`), `trip_status`, and `commodity`.
- **Operational vs. Waypoint Stops (Option A):**
  - `operationalStops = stops.filter(s => s.stop_type_code === 'PICKUP' || s.stop_type_code === 'DROPOFF')`, with per-type 1-based ordinal labels (`Pickup 1..N`, `Drop off 1..M`).
  - `scaleStops = stops.filter(s => s.stop_type_code === 'SCALE')` exposed as `upcomingScaleWaypoints` (any `SCALE` stop whose `location_sequence_number` falls before or immediately between the previous completed operational stop and `currentOperationalStop`) for the Home card reminder banner.
- **Deterministic Step Transitions (preserving exact driver button copy):**
  1. `'Trip not started'` -> `'Driving'` at first `PICKUP` (*"En route to Pickup 1"*).
  2. `'Driving'` at `Pickup k` -> `'Waiting'` at `Pickup k` (*"Waiting at Pickup k"*).
  3. `'Waiting'` at `Pickup k`: if `stop.queue_order_number !== 1`, open `QueueUpdateModal`; once `1`, transition to `'Busy loading'` at `Pickup k` (*"Busy loading at Pickup k"*).
  4. `'Busy loading'` at `Pickup k`:
     - If `k < N` (more `PICKUP` stops remain): mark `Pickup k` `is_completed = true`, advance `current_stop_sequence` to `Pickup (k+1).location_sequence_number`, set `'Driving'` (*"En route to Pickup {k+1}"*).
     - If `k === N` (last `PICKUP`): route to `/load-status/load-status-pickup` (`Pickup Summary`), enforcing Load Doc PDF capture + Tare/Full weights when `commodity.is_weighted_commodity === true`, marking `Pickup N` `is_completed = true`, setting `'Done with pickups'`, and advancing `current_stop_sequence` to `Drop off 1.location_sequence_number`.
  5. `'Done with pickups'` -> `'Driving'` at `Drop off 1` (*"En route to Drop off 1"*).
  6. `'Driving'` at `Drop off j` -> `'Waiting'` at `Drop off j` -> (queue `=== 1` gate) -> `'Busy offloading'` at `Drop off j`.
  7. `'Busy offloading'` at `Drop off j`:
     - If `j < M`: mark `Drop off j` `is_completed = true`, advance `current_stop_sequence` to `Drop off (j+1).location_sequence_number`, set `'Driving'` (*"En route to Drop off {j+1}"*).
     - If `j === M` (last `DROPOFF`): route to `/load-status/load-status-dropoff` (`Drop off Summary`), enforcing Offload Doc + POD Doc + alphanumeric `proof_of_delivery_number` (`varchar(50)`) + Tare/Full weights when `commodity.is_weighted_commodity === true`, marking `Drop off M` `is_completed = true`, and setting `'Done with trip'`.

#### Section 4: UI Transplant Map
- Categorizes all files from `trucking-hero-pwa` into:
  - **Verbatim Copy (0 changes):** `BrandLogo.vue`, `DocumentCapture.vue`, `QueueUpdateModal.vue`, `ConfirmationModal.vue`, `Toast.vue`, `utils/image.ts`, `utils/pdf.ts`, `public/*` icons.
  - **Template/CSS Frozen, Normalized Dexie Binding Only (12 views):** `load-status-pickup.vue` (`POD/Weight` props), `load-status-dropoff.vue` (`POD #` input `type="text" maxlength="50"`), `summary-view.vue`, `add-note.vue`, `initiate-driver-change.vue`, `driver-change-sync.vue` (removes artificial 3s Airtable sleep), `select-truck.vue`, `truck-orders.vue`, `fuel-order.vue`, `complete-order.vue`, `fuel-order-hist.vue`, `expense-view.vue`, `history-view.vue`, `session-expired.vue`.
  - **Targeted UI Enhancements (4 views):**
    1. `HomeView.vue` (`pages/index.vue`): Dynamic `useTripProgression` button label + highlighted `SCALE` waypoint banner inside `.current-load-card` when a scale stop precedes/accompanies the active leg.
    2. `LoadDetailsView.vue` (`pages/load-details.vue`): Single `v-for` over `stops` in `location_sequence_number` order rendering `PICKUP`, `DROPOFF`, and `SCALE` stops with per-stop `scheduled_date`/`scheduled_time`, completion badge, `📍` Google Maps button (`coordinates.ts`), and `🛣️` `alternative_route_url` button.
    3. `SettingsView.vue` (`pages/settings.vue`): Adds **"Diagnostics -> Share Diagnostics"** card exporting device metadata, sync queue summary, and `app_logs` via `navigator.share({ files })` or JSON download.
    4. `LoginView.vue` & `VerifyAuthView.vue` (`pages/login.vue`, `pages/auth/verify.vue`) + `ExpenseAddView.vue` (`pages/expenses/expense-add.vue`): Email magic-link copy + decoupled `authDelivery.sendLoginLink(email)` in Login; Supabase PKCE/hash session exchange in Verify; scoped `expense_type_truck` filtering and `PaymentMethodEnum` mapping in Expense Add.

#### Section 5: Phase 2 Backend SQL Specification & Standalone SQL Scripts
To keep `trucking-hero-cntrl` strictly read-only while giving you ready-to-apply SQL artifacts, this plan generates two standalone SQL files inside `../../../migration-context/sql` (and documents them in Section 5 of `CLEAN_CORE_SPEC.md`):

- `../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql` — Ready to copy into `trucking-hero-cntrl/supabase/migrations/` upon approval.
- `../../../migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql` — Transaction-wrapped (`BEGIN ... ROLLBACK;`) verification script testing driver JWT claims against all new RLS policies and RPCs.

##### Exact Migration SQL Design (`../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql`)
```sql
-- ============================================================================
-- Migration: Driver Companion PWA Scoped RLS Policies & Transactional RPCs
-- Target:    trucking-hero-cntrl (Supabase PostgreSQL)
-- ============================================================================

-- 1. Scoped Driver UPDATE Policy on public.load_order
DROP POLICY IF EXISTS "load_order_driver_assigned_update" ON public.load_order;
CREATE POLICY "load_order_driver_assigned_update" ON public.load_order
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND is_deleted = false
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.load_order_driver lod
            WHERE lod.load_order_id = load_order.id
              AND lod.trucking_hero_client_id = load_order.trucking_hero_client_id
              AND lod.driver_id = (SELECT auth.uid())
              AND lod.is_takeover_driver = false
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND is_deleted = false
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.load_order_driver lod
            WHERE lod.load_order_id = load_order.id
              AND lod.trucking_hero_client_id = load_order.trucking_hero_client_id
              AND lod.driver_id = (SELECT auth.uid())
              AND lod.is_takeover_driver = false
        )
    );

-- 2. Scoped Driver INSERT & UPDATE Policies on Expense Tables
DROP POLICY IF EXISTS "expense_header_driver_insert" ON public.expense_header;
CREATE POLICY "expense_header_driver_insert" ON public.expense_header
    FOR INSERT TO authenticated
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND status = 'Incomplete'::public.expense_status_enum
        AND driver_id = (SELECT auth.uid())
    );

DROP POLICY IF EXISTS "expense_header_driver_update" ON public.expense_header;
CREATE POLICY "expense_header_driver_update" ON public.expense_header
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND (
            status = 'Open Order'::public.expense_status_enum
            OR (
                status = 'Incomplete'::public.expense_status_enum
                AND driver_id = (SELECT auth.uid())
            )
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND status = 'Incomplete'::public.expense_status_enum
        AND driver_id = (SELECT auth.uid())
    );

DROP POLICY IF EXISTS "expense_detail_driver_insert" ON public.expense_detail;
CREATE POLICY "expense_detail_driver_insert" ON public.expense_detail
    FOR INSERT TO authenticated
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND is_deleted = false
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS "expense_detail_driver_update" ON public.expense_detail;
CREATE POLICY "expense_detail_driver_update" ON public.expense_detail
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS "expense_fuel_detail_driver_insert" ON public.expense_fuel_detail;
CREATE POLICY "expense_fuel_detail_driver_insert" ON public.expense_fuel_detail
    FOR INSERT TO authenticated
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_fuel_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

DROP POLICY IF EXISTS "expense_fuel_detail_driver_update" ON public.expense_fuel_detail;
CREATE POLICY "expense_fuel_detail_driver_update" ON public.expense_fuel_detail
    FOR UPDATE TO authenticated
    USING (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_fuel_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['driver'::text])
        AND EXISTS (
            SELECT 1
            FROM public.expense_header eh
            WHERE eh.id = expense_fuel_detail.expense_header_id
              AND eh.trucking_hero_client_id = public.get_jwt_user_trucking_hero_client_id()
              AND eh.is_deleted = false
              AND eh.status = 'Incomplete'::public.expense_status_enum
              AND eh.driver_id = (SELECT auth.uid())
        )
    );

-- 3. Storage Policies for Private Bucket 'expense-documents' (add 'driver' role)
DROP POLICY IF EXISTS "Expense Documents Storage Authenticated INSERT" ON storage.objects;
CREATE POLICY "Expense Documents Storage Authenticated INSERT" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'expense-documents'
        AND (storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text, 'driver'::text])
    );

DROP POLICY IF EXISTS "Expense Documents Storage Authenticated UPDATE" ON storage.objects;
CREATE POLICY "Expense Documents Storage Authenticated UPDATE" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'expense-documents'
        AND (storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text, 'driver'::text])
    )
    WITH CHECK (
        bucket_id = 'expense-documents'
        AND (storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text
        AND public.is_jwt_user_client_contractor()
        AND public.has_any_role(ARRAY['sys_admin'::text, 'fin_admin'::text, 'controller'::text, 'driver'::text])
    );

-- 4. Atomic Audited Driver Handover RPC (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.handover_load_order_driver(p_load_order_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_caller_id UUID;
    v_client_id UUID;
    v_is_privileged BOOLEAN;
    v_load_exists BOOLEAN;
    v_primary_row RECORD;
    v_takeover_row RECORD;
    v_outgoing_name TEXT;
    v_incoming_name TEXT;
    v_message_id UUID;
    v_already_handed_over BOOLEAN;
BEGIN
    v_caller_id := auth.uid();
    v_client_id := public.get_jwt_user_trucking_hero_client_id();

    IF v_caller_id IS NULL OR v_client_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: missing user or tenant context.';
    END IF;

    IF NOT public.has_any_role(ARRAY['driver'::text, 'controller'::text, 'sys_admin'::text]) THEN
        RAISE EXCEPTION 'Forbidden: insufficient role to perform driver handover.';
    END IF;

    v_is_privileged := public.has_any_role(ARRAY['controller'::text, 'sys_admin'::text]);

    SELECT EXISTS (
        SELECT 1
        FROM public.load_order lo
        WHERE lo.id = p_load_order_id
          AND lo.trucking_hero_client_id = v_client_id
          AND lo.is_deleted = false
    ) INTO v_load_exists;

    IF NOT v_load_exists THEN
        RAISE EXCEPTION 'Load order not found or access denied.';
    END IF;

    -- Lock assigned driver rows for atomic swap
    PERFORM 1
    FROM public.load_order_driver lod
    WHERE lod.load_order_id = p_load_order_id
      AND lod.trucking_hero_client_id = v_client_id
    FOR UPDATE;

    SELECT lod.id, lod.driver_id
    INTO v_primary_row
    FROM public.load_order_driver lod
    WHERE lod.load_order_id = p_load_order_id
      AND lod.trucking_hero_client_id = v_client_id
      AND lod.is_takeover_driver = false
    ORDER BY lod.created_on ASC
    LIMIT 1;

    SELECT lod.id, lod.driver_id
    INTO v_takeover_row
    FROM public.load_order_driver lod
    WHERE lod.load_order_id = p_load_order_id
      AND lod.trucking_hero_client_id = v_client_id
      AND lod.is_takeover_driver = true
    ORDER BY lod.created_on ASC
    LIMIT 1;

    -- Offline retry idempotency: if takeover slot is already empty and caller already logged handover
    IF v_takeover_row.id IS NULL AND v_primary_row.id IS NOT NULL AND v_primary_row.driver_id <> v_caller_id THEN
        SELECT EXISTS (
            SELECT 1
            FROM public.load_order_message lom
            WHERE lom.load_order_id = p_load_order_id
              AND lom.trucking_hero_client_id = v_client_id
              AND lom.sender_user_id = v_caller_id
              AND lom.message_text LIKE 'Driver handover: %'
        ) INTO v_already_handed_over;

        IF v_already_handed_over THEN
            RETURN jsonb_build_object(
                'load_order_id', p_load_order_id,
                'previous_driver_id', v_caller_id,
                'new_primary_driver_id', v_primary_row.driver_id,
                'already_completed', true
            );
        END IF;
    END IF;

    IF v_primary_row.id IS NULL THEN
        RAISE EXCEPTION 'No active primary driver found on this load order.';
    END IF;

    IF NOT v_is_privileged AND v_primary_row.driver_id <> v_caller_id THEN
        RAISE EXCEPTION 'Forbidden: only the active primary driver can initiate handover.';
    END IF;

    IF v_takeover_row.id IS NULL THEN
        RAISE EXCEPTION 'No takeover driver is assigned to this load order.';
    END IF;

    SELECT COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''), u.username)
    INTO v_outgoing_name
    FROM public.trucking_hero_user u
    WHERE u.id = v_primary_row.driver_id;

    SELECT COALESCE(NULLIF(TRIM(CONCAT_WS(' ', u.first_name, u.last_name)), ''), u.username)
    INTO v_incoming_name
    FROM public.trucking_hero_user u
    WHERE u.id = v_takeover_row.driver_id;

    DELETE FROM public.load_order_driver
    WHERE id = v_primary_row.id;

    UPDATE public.load_order_driver
    SET is_takeover_driver = false,
        updated_by = v_caller_id,
        updated_on = CURRENT_TIMESTAMP
    WHERE id = v_takeover_row.id;

    INSERT INTO public.load_order_message (
        trucking_hero_client_id,
        load_order_id,
        sender_user_id,
        message_text,
        is_acknowledged,
        created_by,
        updated_by
    ) VALUES (
        v_client_id,
        p_load_order_id,
        v_caller_id,
        FORMAT('Driver handover: %s -> %s', COALESCE(v_outgoing_name, v_primary_row.driver_id::text), COALESCE(v_incoming_name, v_takeover_row.driver_id::text)),
        false,
        v_caller_id,
        v_caller_id
    )
    RETURNING id INTO v_message_id;

    RETURN jsonb_build_object(
        'load_order_id', p_load_order_id,
        'previous_driver_id', v_primary_row.driver_id,
        'new_primary_driver_id', v_takeover_row.driver_id,
        'message_id', v_message_id,
        'already_completed', false
    );
END;
$$;

REVOKE ALL ON FUNCTION public.handover_load_order_driver(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.handover_load_order_driver(UUID) TO authenticated, service_role;

-- 5. Client-UUID Idempotent public.save_expense_transaction(p_payload jsonb)
-- (Full CREATE OR REPLACE FUNCTION written in migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql:
--  - Distinguishes existing tenant record (v_is_existing = true) vs new client-generated UUID (v_is_existing = false)
--  - Enforces fuel_order_usage = 'Required' whenever NOT v_is_existing
--  - Forces pure 'driver' callers to driver_id = auth.uid() and target_status = 'Incomplete'
--  - Upserts expense_header and expense_detail via INSERT ... ON CONFLICT (id) DO UPDATE scoped to v_client_id)
```

#### Section 6: Execution Plan (Documented Inside `CLEAN_CORE_SPEC.md` for Subsequent Approval)
- **Milestone 1 — Phase 2 Backend Prep (Supabase Migration & SQL Tests):** Apply `../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql` in `trucking-hero-cntrl` and run `verify_driver_pwa_rls_and_rpcs.sql`.
- **Milestone 2 — Clean Core Scaffold (`Vite 8` + `Dexie v1` + Auth + Sync):** Replace Nuxt/BFF scaffold in `trucking-hero-driver-pwa` with Vite 8 + Vue 3.5 + Tailwind 4 + `TruckingHeroDriverDb` + IndexedDB `SupportedStorage` + `syncService.ts` + `sw.ts` (preserving Guideline 6.1/6.2 non-blocking timer & SW boot rules).
- **Milestone 3 — UI Transplant & Dynamic Trip Progression:** Transplant the 5 components, CSS, PDF/image utilities, and 18 views; wire `useTripProgression` (`SCALE` banners + dynamic stops), `SettingsView` "Share Diagnostics", `LoginView` decoupled Email OTP, and `ExpenseAddView` scoped truck filtering.
- **Milestone 4 — Automated Tests, Docs Refresh & Pilot Cutover:** Port and expand the 14 Vitest specs (`fake-indexeddb`) to cover 5+ dynamic stops, `SCALE` banners, offline token expiry, idempotent expense retries, and handover RPCs; update `../../../README.md`, `docs/architecture/overview.md`, and `docs/specification/` per Guideline 1.

### File Structure (Produced When This Plan Executes)
- **Added (Specification & SQL Scripts Only):**
  - `CLEAN_CORE_SPEC.md`
  - `../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql`
  - `../../../migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql`
- **Untouched:**
  - 100% of application source, config, and test files in `trucking-hero-driver-pwa`.
  - 100% of files in `trucking-hero-cntrl` and `trucking-hero-pwa`.

# Delivery Steps

### ✓ Step 1: Author Target Stack, Folder Structure, and Normalized Dexie v1 Schema in CLEAN_CORE_SPEC.md
`CLEAN_CORE_SPEC.md` is created with complete **Section 1 (Target Stack & Folder Structure)** and **Section 2 (Normalized Dexie v1 Schema & Domain Sync Queue)** without modifying any application files, `trucking-hero-cntrl`, or `trucking-hero-pwa`.

- Create `CLEAN_CORE_SPEC.md` referencing `stage-1-supabase-migration-audit.md` as the Stage 1 baseline without repeating the legacy Airtable endpoint inventory.
- Author **Section 1: Target Stack & Folder Structure**, aligning exact dependencies with `trucking-hero-cntrl` (`vite ^8.2.1`, `vue ^3.5.40`, `vue-router ^5.2.0`, `pinia ^4.0.2`, `tailwindcss ^4.3.3` + `@tailwindcss/postcss`, `@supabase/supabase-js ^2.110.8`, `typescript ~6.0.0`, `vitest ^4.1.10`, `oxlint` + `eslint`), adding PWA/offline packages (`vite-plugin-pwa`, `dexie ^4.2.1`, `@vueuse/core`, `@vueuse/rxjs`, `rxjs`, `jspdf ^4.2.1`, `lucide-vue-next`), and mapping the `../../../src` directory layout (`lib`, `db`, `services`, `stores`, `composables`, `views`, `components`, `utils`, `workers`, `__tests__`).
- Author **Section 2: Normalized Dexie v1 Schema & Domain Sync Queue**, defining `TruckingHeroDriverDb` (`version(1)`), automatic first-boot cleanup of legacy `HeroDb`/`TruckingHeroDB`, normalized table schemas and indexes (including `auth_sessions` `SupportedStorage`, `load_orders`, `load_order_stops`, `load_order_drivers`, `load_order_messages`, `expenses`, `expense_types`, `expense_type_trucks`, `document_blobs`, `sync_queue`, and local-only `app_logs`), Storage blob pre-fetching/signed-URL fallback, and the idempotent `DomainSyncOperation` queue contract.

### ✓ Step 2: Author Dynamic Trip State Machine and UI Transplant Map in CLEAN_CORE_SPEC.md
`CLEAN_CORE_SPEC.md` includes **Section 3 (Dynamic `useTripProgression` State Machine)** and **Section 4 (UI Transplant Map)** covering dynamic stops, `SCALE` waypoint banners, and every file transplanted from `trucking-hero-pwa`.

- Author **Section 3: Dynamic `useTripProgression` State Machine**, specifying how `(trip_status.name, current_stop_sequence, load_order_stops[])` drives unlimited `PICKUP` and `DROPOFF` stops, `QueueUpdateModal` gating (`queue_order_number === 1`), `commodity.is_weighted_commodity` Tare/Gross weight checks, `proof_of_delivery_number` (`varchar(50)`), and Option A `SCALE` stop handling (passive waypoint banner on Home + true route sequence rendering in `LoadDetailsView.vue` with zero changes to `current_stop_sequence` or `trip_status`).
- Author **Section 4: UI Transplant Map**, providing a complete file-by-file table distinguishing verbatim copies from `trucking-hero-pwa` (`BrandLogo.vue`, `DocumentCapture.vue`, `QueueUpdateModal.vue`, `ConfirmationModal.vue`, `Toast.vue`, `utils/image.ts`, `utils/pdf.ts`, scoped CSS, and 14 near-identical views) versus targeted adaptations in `assets/main.css` (Tailwind v4 `@import "tailwindcss"`, `@custom-variant dark`, `@theme`), `HomeView.vue`, `LoadDetailsView.vue`, `SettingsView.vue` ("Share Diagnostics" export), `LoginView.vue` / `VerifyAuthView.vue` (Supabase Email OTP + decoupled `AuthDeliveryProvider`), and `ExpenseAddView.vue` (`expense_type_truck` filtering + `system_code !== 'FUEL'`).

### ✓ Step 3: Generate Standalone Supabase Migration & Verification SQL Scripts and Finalize CLEAN_CORE_SPEC.md
`../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql`, `migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql`, and **Sections 5 & 6** of `CLEAN_CORE_SPEC.md` are created, with zero application code or reference-repo modifications.

- Create `../../../migration-context/sql/20261208100000_driver_pwa_rls_and_rpcs.sql` containing the complete, idempotent PostgreSQL migration script for `trucking-hero-cntrl`: scoped `driver` `UPDATE` policy on `public.load_order`, scoped `driver` `INSERT`/`UPDATE` policies on `public.expense_header`, `public.expense_detail`, and `public.expense_fuel_detail`, updated `expense-documents` policies on `storage.objects`, `SECURITY DEFINER` `public.handover_load_order_driver(p_load_order_id uuid)` RPC (with row locking, retry idempotency, and system `load_order_message`), and full `CREATE OR REPLACE FUNCTION public.save_expense_transaction(p_payload jsonb)` supporting client-generated UUID upserts on `expense_header` and `expense_detail`.
- Create `../../../migration-context/sql/verify_driver_pwa_rls_and_rpcs.sql` wrapped in `BEGIN ... ROLLBACK;` to test `driver` JWT claims (`request.jwt.claims`) against assigned vs. unassigned loads, open fuel order completion, repeated client-UUID expense retries, and atomic driver handover.
- Author **Section 5 (Phase 2 Backend SQL Specification)** and **Section 6 (Execution Plan)** in `CLEAN_CORE_SPEC.md`, cross-referencing the standalone SQL scripts and breaking future implementation into 4 reviewable milestones.
- Verify via `git status` in `trucking-hero-driver-pwa`, `trucking-hero-cntrl`, and `trucking-hero-pwa` that **only** `CLEAN_CORE_SPEC.md` and `migration-context/sql/*.sql` were created and zero application code or reference repositories were modified.