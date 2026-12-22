---
sessionId: session-261218-153328-1p0k
---

# Requirements

### Overview & Goals
Align the **Add Fuel Expense** user journey and related history viewing in `trucking-hero-driver-pwa` with the legacy `trucking-hero-pwa` application so that drivers experience a seamless, visually identical UI transition between the old and new PWAs.

Specifically:
1. Remove `FuelOrderView.vue` ("Fuel Order Details") from the active fuel-expense completion flow so `TruckOrdersView.vue` routes directly to `CompleteOrderView.vue`.
2. Convert `FuelOrderView.vue` into a strictly read-only **Order History View** accessed from History (`/history/history-view`).
3. Restore missing legacy UI behaviors in the fuel-expense flow (local **Save Progress** drafts, `Draft` / `Missing Remote` badges, `maxLiters` enforcement, card layouts/styling, and immediate post-submit navigation).
4. Clearly document every area where the user journey **cannot** be aligned 1:1 due to architectural/backend differences (Supabase PostgreSQL + private Storage vs. Airtable).

---

### Scope
#### In Scope
- `../../../src/views/fuel-expense/SelectTruckView.vue`
- `../../../src/views/fuel-expense/TruckOrdersView.vue`
- `../../../src/views/fuel-expense/CompleteOrderView.vue`
- `../../../src/views/fuel-expense/FuelOrderView.vue`
- Supporting local draft state & pull-sync protection in `../../../src/types/domain.ts`, `src/services/syncService.ts`, and `src/composables/useSync.ts`
- Unit tests and documentation updates (`../../../docs/architecture/overview.md`, `docs/specification/Trucking Hero Driver PWA Specification.md`)

#### Out of Scope
- Modifying any files in `trucking-hero-pwa` (`trucking-hero-temp`) or `trucking-hero-cntrl` (strictly read-only references).
- Backend PostgreSQL schema migrations or new Supabase RPCs (e.g. adding a `maxOdometerCurrentMonth` column to `trucks`).
- Ad-hoc driver expenses (`/expenses/expense-add`, `/expenses/expense-view`) and non-fuel flows.
- Removing the `/fuel-expense/fuel-order-hist` route (kept intact for route safety, though `FuelOrderView.vue`'s History button will navigate to `/history/history-view` matching legacy).

---

### User Stories
- **As a driver**, when I tap **Add Fuel Expense** → select my truck → tap an open fuel order (or **Update Order**), I want to go straight to the **Complete Order** form without an extra intermediate screen, just like in the old app.
- **As a driver**, if I only have my odometer reading and photo before pumping fuel, I want to tap **Save Progress** to store a local draft (marked with a `Draft` badge on the orders list) and finish submitting once I have the pump and slip photos.
- **As a driver**, when I view a past fuel order from **History**, I want to see a read-only **Order History View** showing its sync status and captured photos (`📱 Local` or `☁️ Central`) with a **History** button that returns me to the main History list.

---

### Functional Requirements
1. **Direct 3-Step Fuel Completion Flow:**
   - `HomeView.vue` (`/`) → `SelectTruckView.vue` (`/fuel-expense/select-truck`) → `TruckOrdersView.vue` (`/fuel-expense/truck-orders?truckId=...`) → `CompleteOrderView.vue` (`/fuel-expense/complete-order?orderId=...`) → Submit → `HomeView.vue` (`/`).
2. **`SelectTruckView.vue` Alignment:**
   - Display `truck.name` as primary (`.truck-name`) and `truck.registration_number` as secondary (`.truck-reg`) in both **Your Current Load’s Truck** and **All Trucks**.
   - Match legacy rounded blue truck card styling (`#dbeafe` light / `#1e3a8a` dark) and assigned truck border highlight.
   - Reactively reflect truck updates via Dexie `liveQuery`.
3. **`TruckOrdersView.vue` Alignment:**
   - Tapping an order card or **Update Order** navigates directly to `/fuel-expense/complete-order?orderId={order.id}`.
   - Match legacy card layout: vertically stacked label/value `.info-row`s, vertically stacked `📄` / `📍` action buttons, and a centered compact **Update Order** button.
   - Display `Draft` badge when `order.is_draft` is true and `Missing Remote` badge when `order.sync_state === 'orphaned'`.
   - Open pre-fetched supplier order documents offline using the `${order.id}:supplier_doc` blob key (with signed URL fallback online).
4. **`CompleteOrderView.vue` Alignment:**
   - Pre-fill existing draft fields and photo previews on mount.
   - Show **Save Progress** when required fields are incomplete (`!isFormComplete`) and switch automatically to **Submit Order** once all required fields are present.
   - Enforce `> 0` and `<= maxLiters` (`truck.fuel_tank_capacity_litre`) validation on both **Save Progress** and **Submit Order**, plus the 5MB post-compression image size check.
   - On **Submit Order**, commit offline, enqueue `FUEL_ORDER_COMPLETE`, show `'Saved Offline!'` toast, and navigate to `'/'` immediately (no 1-second delay).
5. **`FuelOrderView.vue` (Read-Only `Order History View`) Alignment:**
   - Title is `Order History View`; **Complete Fuel Order** action button is removed.
   - Header **History** button navigates to `/history/history-view`.
   - Displays **Sync Status** (`Synced`, `Pending Sync`, `Failed`, `Orphaned`) with legacy badge styling and support warning banner on `Failed` / `Orphaned`.
   - Displays Odometer, Odometer Photo, Liters Pumped, Pump Photos, Amount (Rand) (when present), and Slip Photo with `📱 Local` / `☁️ Central` source badges and `"No photo available"` fallback.

---

### Where the User Journey Cannot Be Aligned (Differences in `trucking-hero-driver-pwa`)

| Area | Legacy `trucking-hero-pwa` (Airtable) | New `trucking-hero-driver-pwa` (Supabase) | User-Facing Difference |
| :--- | :--- | :--- | :--- |
| **1. Max Odometer Hint & Cap (`maxOdometer`)** | Airtable `Trucks` exposed a rollup `maxOdometerCurrentMonth` + `maxRangePerTankKm`, displaying `Max allowed: X` and blocking higher odometer inputs. | PostgreSQL `truck` has `max_range_per_tank_km`, but **no** `maxOdometerCurrentMonth` rollup column (`prior_max_odometer_km` is `null` in `syncService.ts`). | The `Max allowed` odometer helper text and upper-bound odometer check will **not** appear until a backend rollup/column supplies `prior_max_odometer_km`. (Tank capacity `maxLiters` *is* available and will be enforced.) |
| **2. Conditional `Amount (Rand)` Field** | Driven by an Airtable per-order flag `order.hasPredefinedRate`. | Driven by normalized `locations.location_type_name === 'Fuel - Commercial'` (vs. `'Fuel - Negotiated'`). | Visually identical when locations are properly categorized, but driven by location master data rather than an order-level override. |
| **3. Viewing `☁️ Central` Photos Offline in History** | Airtable returned direct attachment URLs stored on the order row. | Supabase Storage bucket `expense-documents` is **private** and requires an online `createSignedUrl(...)` call. | Photos captured on the driver's device (`📱 Local` in `db.document_blobs`) work 100% offline. Photos synced from central storage (`☁️ Central`) can only be loaded while **online**; offline they display `"No photo available"`. |
| **4. Supplier Order Document Offline Fallback** | Fell back to Airtable's external attachment URL if not cached. | Pre-fetched into `db.document_blobs` (`${order.id}:supplier_doc`) during sync; online fallback uses private signed URL. | Works identically when pre-fetched or online; if offline and never pre-fetched, no external URL fallback is possible. |
| **5. Strict Offline-First Submit Feedback** | Included dead/fallback `✅ Order saved online!` markup alongside local save. | Enforces the **Offline-First Mandate** — UI never awaits network requests; always commits to Dexie, shows `'Saved Offline!'` toast, and navigates home immediately while syncing in background. | Drivers always get instant `'Saved Offline!'` confirmation and never wait on network latency. |

# Technical Design

### Current Implementation
The five fuel-expense views live in `../../../src/views/fuel-expense`:
- `SelectTruckView.vue`: loads active trucks once in `onMounted`, swaps `registration_number` and `name` in the All Trucks list, and uses generic card styling.
- `TruckOrdersView.vue`: loads open fuel orders (`is_fuel_order && status === 'Open Order'`) once in `onMounted`, looks up supplier docs by raw `order.supplier_order_doc_url` (missing the `${order.id}:supplier_doc` prefetch key), and routes to `/fuel-expense/fuel-order`.
- `FuelOrderView.vue`: acts as an interactive "Fuel Order Details" screen with a **Complete Fuel Order** button, displays `order.status` instead of sync status, only checks local `db.document_blobs` (no remote signed-URL fallback), and routes its **History** button to `/fuel-expense/fuel-order-hist`.
- `CompleteOrderView.vue`: has no local draft (**Save Progress**) workflow, does not enforce `maxLiters` on submit, looks up supplier docs by raw URL, and waits 1000ms before navigating home.
- `HistoryView.vue` (`../../../src/views/history/HistoryView.vue`): already links completed fuel orders to `/fuel-expense/fuel-order?orderId=...`.

---

### Key Decisions
1. **Local Draft Persistence without Schema Bump:** Add an optional `is_draft?: boolean` property to `LocalExpenseRow` in `../../../src/types/domain.ts` and store draft photos in `db.document_blobs` under deterministic keys (`draft_{field}_${orderId}` with `sync_state: 'cached'`). Because Dexie stores unindexed properties natively, no IndexedDB version migration is needed.
2. **Pull-Sync Draft Protection:** Update `syncService.ts` (`sync()`) to collect local `db.expenses` IDs with `is_draft === true` and skip overwriting them during pull sync (mirroring `pendingEntityIds`), ensuring 10-minute background syncs never erase partial driver progress.
3. **Sync Status Derivation in `FuelOrderView.vue`:** Derive the legacy sync badge (`Synced`, `Pending Sync`, `Failed`, `Orphaned`) by combining `order.sync_state` (`'synced' | 'pending' | 'orphaned'`) with any `status === 'failed'` entry in `db.sync_queue` for `entity_id === order.id`.
4. **Fix Prefetch Cache Key Mismatch:** Use `${order.id}:supplier_doc` in both `TruckOrdersView.vue` and `CompleteOrderView.vue` when calling `storageService.getBlobUrl(...)` so pre-fetched supplier order PDFs/images open instantaneously offline.

---

### Proposed Changes
- **`SelectTruckView.vue`**: Replace `onMounted` fetch with `useObservable(liveQuery(...))`, display `truck.name` above `truck.registration_number` consistently, and apply legacy card CSS.
- **`TruckOrdersView.vue`**: Replace `onMounted` fetch with `watchEffect` + `liveQuery` subscriptions for truck, open orders, and locations; route `selectOrder()` directly to `/fuel-expense/complete-order?orderId=${order.id}`; add `Draft` and `Missing Remote` badges; align card layout/CSS; fix document blob key to `${order.id}:supplier_doc`.
- **`CompleteOrderView.vue`**: Add `isFormComplete` computed property and `saveProgress()` handler; pre-fill form values and draft photo blobs on mount; enforce `maxLiters` and `> 0` checks in both `saveProgress()` and `submitOrder()`; add 5MB compressed-image guard; fix supplier doc blob key; clear draft blobs on submit, show `'Saved Offline!'` toast, and call `router.push('/')` immediately; revoke `ObjectURL`s in `onUnmounted`.
- **`FuelOrderView.vue`**: Convert to read-only `Order History View`; remove `goToComplete()` and **Complete Fuel Order** button; remove Refueling Location and Supplier Order Document blocks; route `goHistory()` to `/history/history-view`; map sync status badges & warning message; load local blobs (`📱 Local`) first and fall back to `storageService.getBlobUrl(...)` for `odometer_photo_url`, `pump_photo_1_url`, `pump_photo_2_url`, and `slip_photo_url` (`☁️ Central`) when online; revoke `ObjectURL`s in `onUnmounted`.
- **`syncService.ts` & `useSync.ts`**: Protect `is_draft === true` rows during pull sync in `syncService.ts`, and clear `is_draft: false` in `useSync.ts` (`enqueueFuelOrderComplete`).

---

### Data Models / Contracts
- **`../../../src/types/domain.ts` (`LocalExpenseRow`)**:
  ```ts
  export interface LocalExpenseRow {
    // ...existing normalized PostgreSQL columns...
    sync_state: 'synced' | 'pending' | 'orphaned'
    is_draft?: boolean
    updated_on: string
  }
  ```
- **Deterministic Draft Blob Keys (`db.document_blobs`)**:
  - `draft_odometer_${orderId}`
  - `draft_pump1_${orderId}`
  - `draft_pump2_${orderId}`
  - `draft_slip_${orderId}`
  Stored with `entity_id: orderId`, `bucket: 'expense-documents'`, `sync_state: 'cached'`; deleted via `db.document_blobs.bulkDelete(...)` once `submitOrder()` writes the final `pending_upload` blobs and enqueues `FUEL_ORDER_COMPLETE`.
- **Supplier Order Document Cache Key**:
  - `${order.id}:supplier_doc` (already written by `syncService.ts` line 591; now read consistently by `TruckOrdersView.vue` and `CompleteOrderView.vue`).

---

### File Structure
Modified files (all inside `trucking-hero-driver-pwa`):
- `../../../src/types/domain.ts` — add optional `is_draft?: boolean` to `LocalExpenseRow`
- `../../../src/services/syncService.ts` — skip overwriting local `is_draft` expenses during pull sync
- `../../../src/composables/useSync.ts` — reset `is_draft: false` in `enqueueFuelOrderComplete`
- `../../../src/views/fuel-expense/SelectTruckView.vue` — fix label order, reactive `liveQuery`, legacy card CSS
- `../../../src/views/fuel-expense/TruckOrdersView.vue` — direct routing to `complete-order`, badges, reactive `liveQuery`, doc key fix, legacy card CSS
- `../../../src/views/fuel-expense/CompleteOrderView.vue` — `Save Progress` draft workflow, `maxLiters` enforcement, 5MB check, doc key fix, immediate navigation, legacy CSS
- `../../../src/views/fuel-expense/FuelOrderView.vue` — read-only `Order History View`, Sync Status, `Local`/`Central` photo badges & signed URL fallback, `/history/history-view` back link
- `../../../src/__tests__/fuelExpenseFlow.spec.ts` (added) — unit tests for the aligned fuel expense journey, drafts, and read-only history view
- `../../../docs/architecture/overview.md` & `docs/specification/Trucking Hero Driver PWA Specification.md` — update documented fuel expense flow

---

### Architecture Diagram
```mermaid
graph LR
    Home[HomeView] --> SelectTruck[SelectTruckView]
    SelectTruck --> TruckOrders[TruckOrdersView]
    TruckOrders -->|Update Order| CompleteOrder[CompleteOrderView]
    CompleteOrder -->|Save Progress| DraftDB[(Dexie expenses is_draft + draft blobs)]
    DraftDB -.->|Draft badge & prefill| TruckOrders
    DraftDB -.->|Prefill on mount| CompleteOrder
    CompleteOrder -->|Submit Order| SyncQueue[(useSync -> Dexie + sync_queue)]
    SyncQueue --> Home

    Home --> History[HistoryView]
    History -->|View Fuel Order| FuelOrder[FuelOrderView Read-Only]
    FuelOrder -->|History| History
    FuelOrder -->|Local blobs| DraftDB
    FuelOrder -->|Online signed URLs| Storage[storageService]
```

---

### Risks
- **Draft vs. Server Deletion Conflict:** If a dispatcher deletes or cancels an `Open Order` on the server while a driver has a local draft (`is_draft: true`), pull sync will preserve the draft locally until submission, at which point `syncService.ts` orphan detection marks it `orphaned` and notifies the driver via toast without blocking the queue.
- **Object URL Memory Leaks:** Repeatedly changing photos in `CompleteOrderView.vue` or viewing history items in `FuelOrderView.vue` can leak blob URLs unless revoked on replacement and in `onUnmounted`. Both views must explicitly call `URL.revokeObjectURL`.
- **Blob Filtering in `FuelOrderView.vue`:** Querying `db.document_blobs.where('entity_id').equals(order.id)` could return both `draft_*` and final `odometer_*` blobs if a previous draft wasn't cleaned up; `submitOrder()` will bulk-delete draft keys and `FuelOrderView.vue` will ignore keys prefixed with `draft_`.

# Testing

### Validation Approach
Validate all functional requirements and regressions using Vitest (`@vue/test-utils` + `fake-indexeddb`) alongside the mandatory project verification gate:
- `npm run type-check`
- `npm run lint`
- `npm run test:unit`
- `npm run build`

---

### Key Scenarios
1. **Direct Navigation Flow:** Clicking an order card or **Update Order** in `TruckOrdersView.vue` pushes `/fuel-expense/complete-order` with `query: { orderId }` (never `/fuel-expense/fuel-order`).
2. **Truck Label & Reactivity:** `SelectTruckView.vue` renders `truck.name` as `.truck-name` and `truck.registration_number` as `.truck-reg` in both Assigned and All Trucks sections.
3. **Save Progress & Resume Draft:**
   - Opening `CompleteOrderView.vue` with incomplete fields displays **Save Progress**.
   - Saving partial odometer/liters + photo persists `is_draft: true` on `db.expenses` and draft blobs in `db.document_blobs`.
   - Returning to `TruckOrdersView.vue` displays the `Draft` badge on that order.
   - Re-opening `CompleteOrderView.vue` pre-fills saved inputs and photo previews.
   - Filling all required fields switches the button to **Submit Order**.
4. **Pull-Sync Draft Protection:** Running `syncService.sync()` while a local expense has `is_draft: true` does not overwrite the draft's fields or reset `is_draft`.
5. **Submit Order & Immediate Navigation:** Submitting clears `is_draft`, deletes draft blobs, enqueues `FUEL_ORDER_COMPLETE`, displays `'Saved Offline!'` toast, and immediately routes to `'/'`.
6. **Read-Only `Order History View` (`FuelOrderView.vue`):**
   - Renders `Order History View` heading and does **not** render a **Complete Fuel Order** button (even if an `Open Order` ID is passed).
   - Clicking **History** routes to `/history/history-view`.
   - Displays `Synced`, `Pending Sync`, `Failed`, or `Orphaned` badge accurately.
   - Displays `📱 Local` badge for local `db.document_blobs` and `☁️ Central` badge when resolved via `storageService.getBlobUrl` from remote photo URLs.

---

### Edge Cases
- **Exceeding `maxLiters`:** Entering `litersPumped > truck.fuel_tank_capacity_litre` blocks both `saveProgress()` and `submitOrder()` with an explicit error message.
- **Commercial vs. Negotiated Locations:** `Amount (Rand)` input and validation are required only when `location.location_type_name === 'Fuel - Commercial'`.
- **Orphaned Order Badge:** Orders with `sync_state === 'orphaned'` show the `Missing Remote` badge on `TruckOrdersView.vue` and the support warning banner on `FuelOrderView.vue`.
- **Offline Supplier Doc Lookup:** `TruckOrdersView.vue` and `CompleteOrderView.vue` resolve pre-fetched blobs using `${order.id}:supplier_doc` when offline.

---

### Test Changes
- **Add `../../../src/__tests__/fuelExpenseFlow.spec.ts`**: Component and integration tests covering `SelectTruckView.vue`, `TruckOrdersView.vue`, `CompleteOrderView.vue`, `FuelOrderView.vue`, and pull-sync draft preservation.
- **Verify existing suites**: Ensure `../../../src/__tests__/historyView.spec.ts` and `src/__tests__/idempotentExpensesAndTruckScope.spec.ts` continue to pass unchanged.

# Delivery Steps

### ✓ Step 1: Add local draft support and pull-sync protection for fuel orders
Local fuel-order drafts can be persisted in Dexie without being overwritten by background pull sync, and submitting an order clears its draft state.

- Add optional `is_draft?: boolean` to `LocalExpenseRow` in `../../../src/types/domain.ts`.
- Update `syncService.ts` (`sync()`) to query local expenses with `is_draft === true` and exclude their IDs from pull-sync overwrites alongside `pendingEntityIds`.
- Update `useSync.ts` (`enqueueFuelOrderComplete`) to set `is_draft: false` when committing a completed fuel order to `db.expenses`.
- Add unit tests in `../../../src/__tests__/idempotentExpensesAndTruckScope.spec.ts` (or a new `src/__tests__/fuelExpenseFlow.spec.ts`) verifying pull sync preserves local drafts and submission clears `is_draft`.

### ✓ Step 2: Align SelectTruckView and TruckOrdersView UI and direct routing
Drivers select a truck and open fuel order with legacy-matching UI and navigate directly to `CompleteOrderView`, bypassing `FuelOrderView`.

- Update `../../../src/views/fuel-expense/SelectTruckView.vue` to fix swapped truck name/registration labels in the All Trucks list, adopt reactive Dexie `liveQuery` via `useObservable`, and match legacy card styling (`#dbeafe` / `#1e3a8a` rounded cards and assigned border).
- Update `../../../src/views/fuel-expense/TruckOrdersView.vue` so clicking an order card or **Update Order** navigates directly to `/fuel-expense/complete-order?orderId=...`.
- Align `TruckOrdersView.vue` layout and CSS with legacy `truck-orders.vue` (stacked `.info-row`, vertical `.order-action` buttons, centered `.btn-update-order`), restore `Draft` (`order.is_draft`) and `Missing Remote` (`order.sync_state === 'orphaned'`) badges, switch queries to reactive `liveQuery`, and fix the supplier doc lookup key to `${order.id}:supplier_doc`.
- Add unit tests verifying `SelectTruckView` label rendering and `TruckOrdersView` direct routing to `/fuel-expense/complete-order`, badge rendering, and offline doc key lookup.

### ✓ Step 3: Align CompleteOrderView with Save Progress drafts and validation
Drivers can save partial fuel-order progress locally, resume drafts with pre-filled values and photos, and submit with enforced tank-capacity validation and immediate home navigation.

- Add `isFormComplete` computed logic and `saveProgress()` in `../../../src/views/fuel-expense/CompleteOrderView.vue`, toggling the primary action button between **Save Progress** and **Submit Order**.
- Persist draft photo blobs to `db.document_blobs` under deterministic draft keys (`draft_odometer_${orderId}`, `draft_pump1_${orderId}`, `draft_pump2_${orderId}`, `draft_slip_${orderId}`) and pre-fill form fields + previews on mount (with `URL.revokeObjectURL` cleanup in `onUnmounted`).
- Enforce `maxLiters` (`truck.fuel_tank_capacity_litre`) and positive-number validation in both `saveProgress()` and `submitOrder()`, add the 5MB post-compression image size guard, and fix supplier doc lookup key to `${order.id}:supplier_doc`.
- On submit, clean up draft blobs, show `'Saved Offline!'` toast, navigate immediately to `'/'` (removing the 1000ms `setTimeout`), and align form/button CSS with legacy `complete-order.vue`.
- Add unit tests covering draft save/reload, button label switching, `maxLiters` rejection, and immediate post-submit navigation.

### ✓ Step 4: Convert FuelOrderView to read-only Order History View and update docs
`FuelOrderView` is strictly a read-only `Order History View` accessible from History, and documentation + verification gates pass with zero errors.

- Update `../../../src/views/fuel-expense/FuelOrderView.vue`: rename title to `Order History View`, remove the **Complete Fuel Order** button and `goToComplete()`, remove `Refueling Location` and `Supplier Order Document` blocks, and point `goHistory()` to `/history/history-view`.
- Replace order status with `Sync Status` (`Synced`, `Pending Sync`, `Failed`, `Orphaned`) derived from `order.sync_state` and `db.sync_queue`, with legacy badge styling and sync-issue warning banner.
- Add `📱 Local` / `☁️ Central` source badges on photo thumbnails, resolve remote Supabase Storage signed URLs via `storageService.getBlobUrl` when online and local blobs are absent, show `No photo available` fallback, and revoke object URLs in `onUnmounted`.
- Add unit tests for read-only `FuelOrderView.vue` (no Complete button, History button routes to `/history/history-view`, Sync Status mapping, Local vs Central photo rendering).
- Update `../../../docs/architecture/overview.md` and `docs/specification/Trucking Hero Driver PWA Specification.md` to reflect the aligned fuel expense user journey, and run `npm run type-check`, `npm run lint`, `npm run test:unit`, and `npm run build`.