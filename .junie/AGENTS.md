# Project Guidelines: Trucking Hero PWA

These guidelines define the architectural patterns, coding standards, and best practices for the "Trucking Hero Driver PWA" project.

## Important
- Treat `trucking-hero-cntrl` as strictly read-only reference. 
- Treat `trucking-hero-pwa` as strictly read-only reference. `trucking-hero-pwa` is the old PWA version as was used to transplant the UI templates, CSS, DocumentCapture.vue, utils/image.ts, utils/pdf.ts, and Vitest specs directly.
- Never create, modify, or delete any files inside `trucking-hero-cntrl` or `trucking-hero-pwa`. 
- All edits must happen only inside `trucking-hero-driver-pwa`.

## 1. Documentation

- Use markdown files for documentation.
- Use Mermaid to create any diagrams for documentation
- Create Implementation Plans inside the .junie/plans folder
- After implementing code changes:
  - Review and update the relevant documentation (inside the .docs/ folder). Include mermaid diagrams where it will add value. 
  - Verify that the README.md is reflecting the truth. Keep the README.md file clean and concise.
- It is important to review the docs/architecture/overview.md and docs/specification/“Trucking Hero Driver PWA Specification.md” files for accuracy.

## 2. Technology Stack 

- **Build Tool / Bundler:** Vite `^8.2.1` (`vite.config.ts`, `@` -> `./src` alias)
- **UI Runtime:** Vue `^3.5.40` (`<script setup lang="ts">`)
- **Router:** `vue-router` `^5.2.0` (explicit routes in `src/router/index.ts`)
- **State Management:** Pinia `^4.0.2` (ephemeral in-memory UI/sync state only; no `pinia-plugin-persistedstate`)
- **Backend & Auth:** `@supabase/supabase-js` `^2.110.8` (typed via `src/types/database.types.ts`)
- **Styling:** Tailwind CSS `^4.3.3` (`@tailwindcss/postcss`, `src/assets/main.css` with `@theme` and `:root`/`.dark` custom properties)
- **Offline Storage & Reactivity:** Dexie `^4.2.1` (`TruckingHeroDriverDb`), `@vueuse/core`, `@vueuse/rxjs`, `rxjs`
- **PWA & Service Worker:** `vite-plugin-pwa` (`strategies: 'injectManifest'`, `src/workers/sw.ts`)
- **PDF & Icons:** `jspdf`, `lucide-vue-next`, `date-fns`
- **Quality & Testing:** TypeScript `~6.0.0`, `vue-tsc`, Oxlint, ESLint, Vitest, `@vue/test-utils`, `fake-indexeddb`

## 3. Core Architecture Rules

### 3.1. The "Offline-First" Mandate
**Critical:** Once a driver is past `/login`, the UI must **never** wait for a network request to display data or confirm an action.
- **Reads:** All post-login views query **Dexie.js** (`TruckingHeroDriverDb`) reactively via `liveQuery`, never Supabase directly.
- **Writes:** User actions commit immediately to **Dexie.js** and enqueue a typed operation via `useSync()`, returning instant feedback to the driver.
- **Sync:** Network synchronization runs in the background via `src/services/syncService.ts` (shared by the main thread and `src/workers/sw.ts`).

### 3.2. Direct Supabase Client SDK + Scoped RLS & RPCs
- There is **no BFF / Nitro server**. The client communicates directly with Supabase using publishable anon keys (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) secured by PostgreSQL Row-Level Security (RLS).
- **Database Access Boundary:** Only `src/services/` (`syncService.ts`, `authService.ts`, `storageService.ts`, `authDelivery.ts`) may call `supabase`. Views and components must never import `src/lib/supabase.ts` directly.
- **Atomic / Privileged Operations:** Use the dedicated Supabase RPCs:
  - `save_expense_transaction` (client-generated UUID upsert for idempotent fuel & ad-hoc expenses).
  - `handover_load_order_driver` (`SECURITY DEFINER` RPC for atomic driver swap + system `load_order_message`).
- **Dynamic Trip Progression:** `src/composables/useTripProgression.ts` drives unlimited `PICKUP` -> `DROPOFF` stops from normalized `load_order_stops`. `SCALE` stops are rendered in true sequence on `LoadDetailsView` and as a waypoint banner on `HomeView` without altering `current_stop_sequence`.

### 3.3. Authentication & Session Flow
- Login is passwordless via `AuthDeliveryProvider` (`src/services/authDelivery.ts`). Day-1 uses `EmailOtpAuthProvider` invoking the `check-and-send-magic-link` Edge Function; keep this decoupled so WhatsApp magic-link delivery can be added later without changing UI or session logic.
- **Shared Auth Storage:** Supabase Auth uses `dexieAuthStorage` (`db.auth_sessions`) so both the main UI thread and `src/workers/sw.ts` share access/refresh tokens.
- **Offline Session Rule:** When `!navigator.onLine`, never redirect to `/session-expired` even if the cached JWT has expired.
- **Multi-User Safety:** Same-user re-login preserves local domain tables and pending `sync_queue` items; cross-user login clears domain tables and `document_blobs`.

## 4. Specific Implementation Instructions

### 4.1. Image & Document Handling
- Capture photos via `DocumentCapture.vue` / HTML `<input type="file" capture>`.
- **Compression & PDF:** Compress JPEGs client-side via `src/utils/image.ts` (`<= 1024px`) and bundle multi-page weighbridge/POD docs via `src/utils/pdf.ts`.
- **Storage & Caching:** Store binary `Blob`s directly in `db.document_blobs` (no Base64 JSON proxying).
  - Inbound dispatcher docs (`truck_stop_order_doc_url`, `supplier_order_doc_url`) are pre-fetched into `db.document_blobs` during sync for offline viewing.
  - Outbound driver captures upload directly to private Supabase Storage buckets (`load-order-documents`, `expense-documents`) using `{tenantId}/{folder}/{timestamp}_{filename}` with `{ upsert: true }` before the parent DB update/RPC runs.

### 4.2. Sync Queue & Idempotency
- Initial pull sync runs immediately after authentication verification.
- All outbound mutations use strongly typed `DomainSyncOperation` items in `db.sync_queue` (FIFO order).
- **Client-Generated UUIDs:** Generate UUIDs (`crypto.randomUUID()`) client-side for new expenses, expense details, and load messages so retries are 100% idempotent with zero post-sync PK rewriting.
- **Retry Logic:** Retry transient failures up to 5 times.
- **Orphaned Records:** If Supabase reports a target record was soft-deleted or missing, mark the queue item and local row as `'orphaned'` and notify the driver via Toast without blocking subsequent items.

### 4.3. Error Handling & Local Diagnostics
- **UI:** Use `Toast.vue` (`useAppStore().showToast`) for non-blocking feedback.
- **Local-Only Logs:** Log sync/auth/app events to ring-buffered `db.app_logs` (no remote log table).
- **Diagnostics Export:** `SettingsView.vue` exposes **Share Diagnostics** (`src/services/diagnosticsService.ts`), which must strictly sanitize/exclude all auth tokens, passwords, and `auth_sessions` secrets.

## 5. Coding Standards & Patterns
- **Normalized Schema:** Use exact snake_case PostgreSQL column names and generated `Database` enums from `src/types/database.types.ts`—never introduce Airtable field names or legacy aliases.
- **Write Encapsulation:** Views must enqueue sync operations through `useSync()` or `useTripProgression()`—never call `db.sync_queue.add(...)` directly inside a view.
- **Verification Gate:** Before completing any task, run and confirm zero errors for:
  - `npm run type-check`
  - `npm run lint`
  - `npm run test:unit`
  - `npm run build`
   
## 6. Background Sync & PWA Development (CRITICAL)

To prevent regressions where background sync fails to trigger or halts, follow these strict development and implementation rules:

### 6.1. Timer & Sync Initialization Sequence
- **Listeners Before Sync:** Always register `setInterval` timers, `visibilitychange` listeners, and Service Worker registrations **BEFORE** triggering the initial data sync. This ensures that even if the initial sync hangs or fails, the periodic timers are already active.
- **Non-Blocking SW Registration:** Never `await` the Service Worker registration or `navigator.serviceWorker.ready` in the main initialization path. Wrap these in un-awaited async functions to prevent SSL errors or slow SW boots from blocking the app's sync timers.
- **Boot Visibility:** Use `[DEBUG_LOG]` console logs alongside IndexedDB logs for the following lifecycle events:
    - `Periodic sync timer started. Next sync scheduled for approx. {TIME}`
    - `Starting periodic 10-minute sync. Next sync scheduled for approx. {TIME}`
    - `Running initial sync on startup`

### 6.2. State Persistence & Rehydration
- **No Persistence for Sync Flags:** Flags like `backgroundSyncStarted` must **NEVER** be persisted in `localStorage` (e.g., via `pinia-plugin-persistedstate`). 
- **Reason:** If a user reloads the app while a sync is "active," a persisted `true` flag will prevent the new session from registering its own `setInterval` timers, effectively killing the background sync for that session.
- **Manual Reset:** Always call `appStore.resetSyncStatus()` in `app.vue`'s `onMounted` to clear any non-persisted reactive state from previous sessions.

### 6.3. Development Environment SSL & PWA Testing
- **Service Worker Requirements:** Service Workers require a secure context (HTTPS or localhost).
- **SSL Bypass for Dev:** If `mkcert` or SSL certificates fail in development:
    1.  Switch `nuxt.config.ts` to `https: false`.
    2.  Enable the Chrome flag: `chrome://flags/#unsafely-treat-insecure-origin-as-secure`
    3.  Add `http://localhost:3000` and `http://localhost:5173` to the allowed origins.
- **Clean State Testing:** When debugging sync issues, always use "Clear site data" in the Application tab of DevTools to ensure no stale Service Workers or IndexedDB states are interfering.