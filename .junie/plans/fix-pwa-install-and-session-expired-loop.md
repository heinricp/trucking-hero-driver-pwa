---
sessionId: session-261224-092538-1eoi
---

# Plan 1: PWA Install Option

### Overview & Root Cause
A driver navigated to **Settings** expecting to install the PWA on their device as in the previous app, but no **Install App** option was displayed.

**Root Cause Found in Codebase:**
1. **`beforeinstallprompt` is never captured:** `src/stores/app.ts` declares `deferredInstallPrompt` and `setDeferredInstallPrompt()`, and `src/views/SettingsView.vue` (line 56) gates the Install App row on `v-if="appStore.deferredInstallPrompt"`. However, no `beforeinstallprompt` (or `appinstalled`) event listener exists anywhere in `src/`, so `deferredInstallPrompt` is permanently `null`.
2. **No fallback for iOS or non-prompt browsers:** Even once `beforeinstallprompt` is captured, iOS Safari never fires `beforeinstallprompt`, and Chromium may withhold it if previously dismissed or before heuristics pass. Hiding the row completely leaves users with no install guidance or confirmation when already installed.
3. **Missing iOS standalone meta tags:** `index.html` links `apple-touch-icon.png` and `vite-plugin-pwa` generates a valid `manifest.webmanifest` (verified in `dist/manifest.webmanifest` and `nginx/default.conf.template`), but `index.html` omits `apple-mobile-web-app-capable` and related iOS PWA meta tags.

---

### Requirements
- **Capture Native Install Prompt Early:** Listen for `beforeinstallprompt` as early as app boot (`src/main.ts`) so events fired before `App.vue` mounts are never lost, call `event.preventDefault()`, and store the prompt in `appStore.deferredInstallPrompt`.
- **Track Installed State:** Listen for `appinstalled` and check `window.matchMedia('(display-mode: standalone)')` / `navigator.standalone` so the UI accurately reflects when the app is already installed.
- **Always-Clear Install UX in `SettingsView.vue`:**
  - **Chromium / Android with prompt available:** Show the **Install App** row with an active **📲 Install** button that invokes `prompt.prompt()`, awaits `prompt.userChoice`, and clears the prompt when accepted.
  - **Already installed (standalone):** Show an **App Installed** status row (no broken or missing button).
  - **iOS Safari (not standalone):** Show the **Install App** row with clear inline instructions ("Tap Share → Add to Home Screen").
  - **Other browsers / prompt not yet fired:** Show the **Install App** row with brief fallback guidance ("Use your browser menu → Install app / Add to Home Screen").
- **Out of Scope:** Changes to `vite.config.ts` manifest icons or `nginx/default.conf.template` (both were verified valid in `dist/`).

---

### Technical Design

#### Current Implementation
- `src/stores/app.ts` holds `deferredInstallPrompt = ref<unknown>(null)` and `setDeferredInstallPrompt(prompt: unknown)`.
- `src/views/SettingsView.vue` renders `<div v-if="appStore.deferredInstallPrompt" class="setting-item">` and calls `promptInstall()` on click.
- `vite.config.ts` configures `VitePWA` (`strategies: 'injectManifest'`, `src/workers/sw.ts`) and injects `<link rel="manifest" href="/manifest.webmanifest">`.

#### Key Decisions
- **Dedicated `usePwaInstall` composable with early module-level listener:** Registering `beforeinstallprompt` and `appinstalled` at boot (`src/main.ts` immediately after `app.use(pinia)`) prevents a race condition where Chromium fires `beforeinstallprompt` before `App.vue`'s `onMounted` executes.
- **Explicit 4-state UI (`prompt` | `ios` | `manual` | `installed`):** Guarantees drivers on both Android and iOS always see install feedback in `SettingsView.vue` rather than a silently missing row.

#### Data Models / Contracts
In `src/composables/usePwaInstall.ts`:
```ts
export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[]
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
  prompt(): Promise<void>
}

export type PwaInstallState = 'installed' | 'prompt' | 'ios' | 'manual'

export function initPwaInstallListeners(appStore: ReturnType<typeof useAppStore>): void
export function usePwaInstall(): {
  installState: ComputedRef<PwaInstallState>
  canPromptInstall: ComputedRef<boolean>
  isInstalled: ComputedRef<boolean>
  triggerInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>
}
```

#### Architecture Diagram
```mermaid
graph LR
  Browser[Browser beforeinstallprompt / appinstalled] --> Main[src/main.ts initPwaInstallListeners]
  Main --> Store[src/stores/app.ts deferredInstallPrompt & isInstalled]
  Store --> Composable[src/composables/usePwaInstall.ts]
  Composable --> Settings[src/views/SettingsView.vue]
  Settings -->|triggerInstall| Browser
```

#### File Structure
- **Add:** `src/composables/usePwaInstall.ts` — typed event handling, early listener init, standalone/iOS detection, and `triggerInstall()`.
- **Add:** `src/__tests__/pwaInstall.spec.ts` — unit tests for listener capture, state transitions, and Settings rendering.
- **Modify:** `src/stores/app.ts` — type `deferredInstallPrompt` (`BeforeInstallPromptEvent | null`), add `isInstalled` ref and `setIsInstalled()`.
- **Modify:** `src/main.ts` — call `initPwaInstallListeners(useAppStore(pinia))` right after `app.use(pinia)`.
- **Modify:** `src/views/SettingsView.vue` — replace raw `v-if="appStore.deferredInstallPrompt"` with `usePwaInstall()` 4-state UI.
- **Modify:** `index.html` — add `apple-mobile-web-app-capable`, `mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, and `apple-mobile-web-app-title` meta tags.

---

### Testing & Validation
- **Unit Tests (`src/__tests__/pwaInstall.spec.ts`):**
  - Dispatching `beforeinstallprompt` calls `preventDefault()`, stores the event in `appStore`, and sets `installState` to `'prompt'`.
  - Calling `triggerInstall()` invokes `prompt()`, awaits `userChoice`, clears `deferredInstallPrompt` on `'accepted'`, and retains it on `'dismissed'`.
  - Dispatching `appinstalled` clears `deferredInstallPrompt` and transitions `installState` to `'installed'`.
  - Standalone media query (`(display-mode: standalone)`) reports `'installed'`.
  - iOS Safari user-agent without prompt reports `'ios'` and renders Add-to-Home-Screen instructions in `SettingsView.vue`.
- **Verification Gate:** `npm run type-check`, `npm run lint`, `npm run test:unit`, `npm run build`.

# Plan 2: Session Expired Loop

### Overview & Root Cause
After logging in and browsing to Settings, a user was redirected to the **Session Expired** screen (`SessionExpiredView.vue`) and became permanently stuck—neither clicking **Log In** nor re-opening the app URL allowed them to log back in.

**Root Causes Found in Codebase:**
1. **Inescapable Redirect Loop (`src/router/index.ts` lines 135–167):**
   - When an online navigation to a protected route (`requiresAuth`) encounters a `400`/`401` from `supabase.auth.getSession()` or `supabase.auth.refreshSession()`, the guard redirects to `/session-expired` **while leaving `db.user_profile` (`key: 'current'`) populated**.
   - Clicking **Log In** on `SessionExpiredView.vue` calls `router.push('/login')`.
   - `/login` has `meta: { guestOnly: true }`. Line 136 checks `if (to.meta.guestOnly && profile) return '/'` **without checking whether the Supabase session is actually valid**.
   - Navigating to `/` triggers `requiresAuth` again, hits the same `400`/`401` session error, and redirects right back to `/session-expired`. Opening the app URL (`/`) repeats the same loop.
2. **Stale Local Auth Tokens Not Cleared on Re-Auth (`src/views/SessionExpiredView.vue`):**
   - `handleLogin()` only calls `appStore.resetSyncStatus()` and `router.push('/login')`. Any corrupt/revoked refresh token remains in `db.auth_sessions`.
3. **Service Worker Refresh Token Race (`src/lib/supabase.ts` line 11):**
   - `src/lib/supabase.ts` is imported by both the main UI thread and `src/workers/sw.ts` (via `syncService.ts`), sharing `dexieAuthStorage` (`db.auth_sessions`).
   - `autoRefreshToken: true` is unconditionally enabled in both contexts. Because Supabase rotates single-use refresh tokens, concurrent refresh attempts from the Service Worker and main thread can invalidate the refresh token (`400 Invalid Refresh Token: Already Used`), prematurely triggering `/session-expired`.

---

### Requirements
- **Break the Redirect Loop:** Clicking **Log In** on `/session-expired` or navigating directly to `/login` when the online Supabase session is expired/missing must always load `LoginView.vue`.
- **Preserve Offline-First & Multi-User Safety (Guideline 3.3):**
  - When `!navigator.onLine` and `db.user_profile` exists, protected routes must continue to allow offline access and never redirect to `/session-expired`.
  - Clearing the expired auth session on `/session-expired` must **not** delete `db.user_profile`, domain tables, or pending `db.sync_queue` items, so:
    - Same-user re-login preserves all offline data and queued operations.
    - Cross-user re-login still triggers `authService.hydrateProfile()`'s `existingProfile.user_id !== userId` check to wipe the previous user's data.
- **Prevent SW / Main-Thread Token Refresh Races:** Disable `autoRefreshToken` inside the Service Worker context (`typeof window === 'undefined'`) while keeping it enabled in the main UI thread.

---

### Technical Design

#### Current Implementation
- `src/router/index.ts`: `beforeEach` checks `if (to.meta.guestOnly && profile) return '/'` before validating whether the session is actually active.
- `src/views/SessionExpiredView.vue`: `handleLogin()` calls `appStore.resetSyncStatus()` and `router.push('/login')`.
- `src/services/authService.ts`: `logout()` calls `supabase.auth.signOut()` and deletes `db.user_profile('current')`; there is no helper to clear only the broken local auth tokens while preserving `db.user_profile`.
- `src/lib/supabase.ts`: sets `autoRefreshToken: true` unconditionally, even in the Service Worker.

#### Key Decisions
- **Validate online session on `guestOnly` routes instead of trusting `db.user_profile` alone:** When `to.meta.guestOnly` is true and `profile` exists:
  - If `to.query.reauth === '1'`, always allow `/login`.
  - If `!isOnline`, redirect to `/` (driver cannot request a magic link offline and retains offline app access; preserves existing `routerGuard.spec.ts` behavior).
  - If `isOnline`, call `supabase.auth.getSession()`: redirect to `/` **only** if `!error && sessionData?.session` is truthy; otherwise allow `/login`.
- **Scope-local session cleanup in `SessionExpiredView`:** Add `authService.clearLocalAuthSession()` calling `supabase.auth.signOut({ scope: 'local' })` (with a fallback `db.auth_sessions.clear()` on error) while keeping `db.user_profile` and `db.sync_queue` intact. Navigate via `router.replace({ path: '/login', query: { reauth: '1' } })`.
- **Disable `autoRefreshToken` in Service Worker:** Set `autoRefreshToken: typeof window !== 'undefined'` in `src/lib/supabase.ts` (matching the existing `detectSessionInUrl: typeof window !== 'undefined'` pattern) so only the main thread rotates refresh tokens.

#### Data Models / Contracts
In `src/services/authService.ts`:
```ts
async clearLocalAuthSession(): Promise<void> {
  try {
    await supabase.auth.signOut({ scope: 'local' })
  } catch {
    // Fallback if Supabase client signOut throws on corrupted storage
  }
  await db.auth_sessions.clear()
  await db.logEvent('info', 'auth', 'Cleared local auth session for re-authentication')
}
```

In `src/router/index.ts` (`guestOnly` branch):
```ts
if (to.meta.guestOnly && profile) {
  if (to.query.reauth === '1') {
    return true
  }
  if (!isOnline) {
    return '/'
  }
  try {
    const { data: sessionData, error } = await supabase.auth.getSession()
    if (!error && sessionData?.session) {
      return '/'
    }
  } catch {
    // Treat unreadable session while online as needing re-login
  }
  return true
}
```

#### Architecture Diagram
```mermaid
graph LR
  Expired[/session-expired] -->|Click Log In| Clear[authService.clearLocalAuthSession]
  Clear -->|Clears db.auth_sessions only| Nav[router.replace /login?reauth=1]
  Nav --> Guard{router.beforeEach guestOnly}
  Guard -->|reauth=1 OR no valid online session| Login[/login]
  Guard -->|Valid online session OR offline with profile| Home[/]
  Login -->|Magic Link| Verify[/auth/verify hydrateProfile]
  Verify -->|Same user: keep queue / Diff user: clear domain| Home
```

#### Risks & Mitigations
- **Risk:** If a driver is offline on `/session-expired` and clicks **Log In**, they reach `/login?reauth=1` where sending a magic link requires connectivity.
  - **Mitigation:** `LoginView.vue` already catches and displays errors cleanly when offline, and once connectivity returns they can immediately request a magic link without being trapped.
- **Risk:** Existing unit tests (`src/__tests__/routerGuard.spec.ts` and `src/__tests__/offlineAuthSyncResilience.spec.ts`) rely on offline `profile` redirecting `/login` -> `/`.
  - **Mitigation:** Preserving the `!isOnline` -> `'/'` branch (when `reauth !== '1'`) keeps all existing offline guard tests passing unchanged.

---

### Testing & Validation
- **Unit & Regression Tests (`src/__tests__/routerGuard.spec.ts`):**
  - Keep existing tests green (unauthenticated redirect, offline protected navigation, offline authenticated `/login` -> `/`).
  - Add test: online with cached `db.user_profile` + `getSession()` returning `null` or `401` allows navigation to `/login` (no redirect loop).
  - Add test: online with cached `db.user_profile` + valid `session` still redirects `/login` -> `/`.
  - Add test: `SessionExpiredView` **Log In** button clears `db.auth_sessions`, preserves `db.user_profile` and `db.sync_queue`, and lands on `/login`.
- **Verification Gate:** `npm run type-check`, `npm run lint`, `npm run test:unit`, `npm run build`.

# Delivery Steps

### ✓ Step 1: [Plan 1] Capture PWA install lifecycle and add usePwaInstall composable
Early PWA install event capture and platform detection are available across the app via `usePwaInstall` and `appStore`.

- Create `src/composables/usePwaInstall.ts` with typed `BeforeInstallPromptEvent`, module-level `beforeinstallprompt` and `appinstalled` listeners (calling `preventDefault()` and buffering early events), standalone detection (`display-mode: standalone` / `navigator.standalone`), iOS Safari detection, and a `triggerInstall()` helper.
- Register/bind the early install capture in `src/main.ts` immediately after `app.use(pinia)` so `beforeinstallprompt` events fired before `App.vue` mounts are never missed, and sync state into `src/stores/app.ts` (`deferredInstallPrompt`, `isInstalled`).
- Add iOS/mobile standalone meta tags (`apple-mobile-web-app-capable`, `mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `apple-mobile-web-app-title`) to `index.html`.

### ✓ Step 2: [Plan 1] Update SettingsView PWA install UI and add unit tests
The Settings screen reliably shows an Install App option (or Installed status / platform guidance) on both Android/Chromium and iOS, backed by unit tests.

- Update `src/views/SettingsView.vue` to consume `usePwaInstall()` and render the Application -> Install App row in all non-standalone states: native one-tap **Install** button when `deferredInstallPrompt` is available, iOS Safari "Share -> Add to Home Screen" instructions when on iOS, generic browser-menu fallback instructions when `beforeinstallprompt` is unavailable, and an **Installed** indicator when running in standalone mode.
- Add unit tests in `src/__tests__/pwaInstall.spec.ts` covering early `beforeinstallprompt` capture, `triggerInstall()` accepted/dismissed outcomes, `appinstalled` state transition, iOS instructions, and standalone detection.
- Review and update `docs/specification/Trucking Hero Driver PWA Specification.md` if needed to document the PWA install UX.

### ✓ Step 3: [Plan 2] Fix router guestOnly redirect loop and SW token refresh race
The router guard no longer traps users with expired sessions in a `/session-expired` <-> `/login` <-> `/` loop, and the Service Worker no longer races with the main thread on token refresh.

- Update `src/lib/supabase.ts` to set `autoRefreshToken: typeof window !== 'undefined'` so only the main UI thread runs background token refresh timers and never races with `src/workers/sw.ts` on single-use refresh token rotation.
- Add `clearLocalAuthSession()` (using `supabase.auth.signOut({ scope: 'local' })` with `db.auth_sessions` fallback, preserving `db.user_profile` and `db.sync_queue` for same-user re-login and cross-user handover detection) to `src/services/authService.ts`.
- Update `router.beforeEach` in `src/router/index.ts` so `to.meta.guestOnly` (`/login`) allows navigation when `to.query.reauth === '1'` or when online without a valid Supabase session, while still redirecting truly authenticated (or offline with cached profile) users to `/`.

### ✓ Step 4: [Plan 2] Update SessionExpiredView recovery flow, tests, and docs
`SessionExpiredView` cleanly recovers to `/login`, regression tests verify all auth/offline guard paths, and the full verification gate passes.

- Update `handleLogin()` in `src/views/SessionExpiredView.vue` to call `appStore.resetSyncStatus()`, `await authService.clearLocalAuthSession()`, and `await router.replace({ path: '/login', query: { reauth: '1' } })`.
- Update `src/__tests__/routerGuard.spec.ts` to keep existing offline/authenticated guard tests green and add regression tests for: clicking "Log In" from `/session-expired` with a stale `db.user_profile`, navigating directly to `/login` while online with an expired/missing Supabase session, and verifying cross-user handover still works after re-login.
- Review `docs/architecture/overview.md` (Section 5.1) for accuracy and run `npm run type-check`, `npm run lint`, `npm run test:unit`, and `npm run build`.