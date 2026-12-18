---
sessionId: session-261218-101959-19t3
---

# Requirements

### Root-Cause Analysis (Screenshots vs `trucking-hero-cntrl` & Old PWA)

Comparing the screenshots (`AIR_Screenshot_2026-12-18_12-51-59.png`, `AIR_Screenshot_2026-12-18_12-49-11.png`, and `AIR_Screenshot_2026-12-18_12-50-12.png`) against `LoadTripInfoModal.vue` in `trucking-hero-cntrl` and the old PWA (`trucking-hero-temp`) identifies two distinct issues:

1. **Trip Progression Phase Boundary vs Completion Flow (`useTripProgression.ts` & `LoadStatusPickupView.vue`):**
   - In `AIR_Screenshot_2026-12-18_12-51-59.png`, the button displays:
     `Change status from "Done with all pickups" to "En route to Drop off 1"` for Load #4.
   - In the system design matching `LoadTripInfoModal.vue` in `trucking-hero-cntrl`, `"Done with all pickups"` is the intermediate phase milestone marking that all pickup stops and weighbridge/load documents have been captured. It is **not** the completion of the entire trip.
   - The driver must proceed through the drop-off delivery phase (`"En route to Drop off 1"` $\rightarrow$ `"Waiting at Drop off 1"` $\rightarrow$ `"Busy offloading at Drop off 1"` $\rightarrow$ `Drop off Summary` / POD capture), which triggers `"Done with trip"` upon completion in `LoadStatusDropoffView.vue`.
   - **Load Promotion Gap on Completion:** In `completeDropoffPhase()` in `useTripProgression.ts`, promoting the next load (e.g., Load Order 7) queried only `remainingLoads` matching `load.truck_id`. If Load #7 was assigned to the driver without an identical `truck_id` filter match in local Dexie, or if local candidate selection lagged behind, the app did not cleanly promote Load #7 as `is_current_load: true`.
   - We will harden `completeDropoffPhase()` and `loadData()` to promote the next candidate across all driver-assigned loads (`assignedLoadIds`) where `load_order_status_name === 'Accepted'` and `trip_status_name !== 'Done with trip'`, ensuring instant and deterministic handover to the next load order.

2. **Missing Progression Steps in "View History" (`HistoryView.vue` & `db/index.ts`):**
   - In `AIR_Screenshot_2026-12-18_12-49-11.png` (current driver PWA), "Recent History" only lists fuel orders, expenses, and notes — with zero load status transitions or summary events.
   - In `AIR_Screenshot_2026-12-18_12-50-12.png` (old PWA), "Recent History" listed every trip step:
     - `LOAD STATUS: En route to Pickup 1` (Load Ref: #4)
     - `LOAD STATUS: Waiting at Pickup 1` (Load Ref: #4)
     - `LOAD STATUS: Busy loading at Pickup 1` (Load Ref: #4)
     - `LOAD SUMMARY: Pickup Completed` (Load Ref: #4) with a **View** button
     - `LOAD STATUS: En route to Drop off 1` (Load Ref: #4)
     - `LOAD STATUS: Waiting at Drop off 1` (Load Ref: #4)
     - `LOAD STATUS: Busy offloading at Drop off 1` (Load Ref: #4)
     - `LOAD SUMMARY: Dropoff Completed` (Load Ref: #4) with a **View** button
   - **Root Cause:** In the migration to `trucking-hero-driver-pwa`, the local `load_events` table and event recording from `trucking-hero-temp` (`loadEvents`) were omitted. `HistoryView.vue` was only querying `db.load_orders` where `trip_status_name === 'Done with trip'`.
   - We will restore local `load_events` logging in Dexie, record status changes and pickup/dropoff summary completions in `useTripProgression.ts`, and display them in `HistoryView.vue` with full parity to the old PWA, linking summary events to `SummaryView.vue`.

---

### Overview & Goals
1. Provide complete visibility into trip progression history in the "Recent History" screen (`HistoryView.vue`) matching the old PWA, displaying `LOAD STATUS` transitions and `LOAD SUMMARY` completions with clickable "View" buttons.
2. Harden trip completion and multi-load succession in `useTripProgression.ts` so that completing a trip immediately activates the next assigned load (e.g. Load #7) for the driver without requiring a manual refresh or network sync.

### Scope

#### In Scope
- Add `load_events` table to Dexie (`TruckingHeroDriverDb`) in `../../../src/db/index.ts` and define `LoadEventRow` domain type in `src/types/domain.ts`.
- Record `STATUS_CHANGE`, `PICKUP_SUMMARY`, and `DROPOFF_SUMMARY` events in `useTripProgression.ts` during `advanceStep()`, `completePickupPhase()`, and `completeDropoffPhase()`.
- Update `HistoryView.vue` to query `db.load_events` reactively via `liveQuery`, displaying `LOAD STATUS` and `LOAD SUMMARY` cards with status change descriptions, date/time, sync badges, and "View" buttons linking to `/load-status/summary-view`.
- Harden `completeDropoffPhase()` in `useTripProgression.ts` to promote the next active load by driver assignment (`assignedLoadIds`) and verify `loadData()` immediately binds to the promoted next load.
- Unit and regression tests in Vitest covering `load_events` creation, history list composition, and load succession.

#### Out of Scope
- Modifying `trucking-hero-cntrl` or `trucking-hero-pwa` (strictly read-only).
- Modifying remote PostgreSQL schema or Supabase RPCs (load events are local offline-first history logs).

### User Stories
- **As a driver**, when I advance trip statuses or complete pickup/dropoff summaries, I want to see those steps logged in "View History" so I can track my trip progress and review past summaries and document details.
- **As a driver**, when I complete the drop-off phase of my active trip, I want the app to immediately transition to my next assigned load (e.g., Load #7) on the Home screen.

### Functional Requirements
1. **Load Event Recording:**
   - Every status transition performed in `advanceStep()` must insert a `STATUS_CHANGE` record into `db.load_events` with `load_order_id`, `load_order_number`, `driver_id`, `prev_status`, `new_status`, `created_at`, and `sync_state`.
   - Completing `/load-status/load-status-pickup` must insert a `PICKUP_SUMMARY` record into `db.load_events`.
   - Completing `/load-status/load-status-dropoff` must insert a `DROPOFF_SUMMARY` record into `db.load_events`.
2. **History Screen Parity:**
   - `HistoryView.vue` must render `LOAD STATUS` items showing `#<load_order_number>` and `<prev_status> → <new_status>`.
   - `HistoryView.vue` must render `LOAD SUMMARY` items showing `#<load_order_number>` and `Pickup Completed` or `Dropoff Completed`, with a **View** button navigating to `/load-status/summary-view?id=<load_order_id>&type=<PICKUP_SUMMARY|DROPOFF_SUMMARY>`.
3. **Next Load Succession:**
   - When a load is marked `Done with trip` in `completeDropoffPhase()`, the system must query all remaining loads assigned to the driver, find the next candidate with `load_order_status_name === 'Accepted'` and `trip_status_name !== 'Done with trip'` (sorted unstarted first, then by ascending load number), and set `is_current_load: true` atomically in Dexie.
   - Returning to `/` (`HomeView`) must immediately display the newly promoted load.

# Technical Design

### Current Implementation
- `../../../src/db/index.ts`: `TruckingHeroDriverDb` defines tables for `load_orders`, `load_order_stops`, `load_order_drivers`, `load_order_messages`, `expenses`, `user_profile`, etc., but has no `load_events` table.
- `../../../src/composables/useTripProgression.ts`: `advanceStep()`, `completePickupPhase()`, and `completeDropoffPhase()` update load status and enqueue sync operations, but do not write to any event log.
- `../../../src/views/history/HistoryView.vue`: Combines `db.expenses`, `db.load_orders` (only where `trip_status_name === 'Done with trip'`), and `db.load_order_messages`. Because it does not query individual progression events, intermediate status changes and pickup summaries never appear.
- `../../../src/views/load-status/SummaryView.vue`: Already accepts `?id=<loadOrderId>&type=<PICKUP_SUMMARY|DROPOFF_SUMMARY>` and renders captured weights and document links.

### Key Decisions
1. **Local IndexedDB `load_events` Table:** Add `load_events` to `TruckingHeroDriverDb` version schema with index `++id, load_order_id, driver_id, event_type, created_at, sync_state`. This matches the proven architecture from `trucking-hero-temp` without requiring backend schema alterations.
2. **Deterministic Driver-Scoped Load Promotion:** In `completeDropoffPhase()`, query remaining loads across all `assignedLoadIds` for the current user profile (rather than only matching `load.truck_id`), guaranteeing that multi-load queues always transition to the next assigned load even if truck records differ or are null.

### Proposed Changes

#### 1. Schema & Domain Types (`../../../src/db/index.ts`, `src/types/domain.ts`)
- Add `LoadEventRow` interface to `../../../src/types/domain.ts`:
  ```ts
  export interface LoadEventRow {
    id?: number
    load_order_id: string
    load_order_number: number
    driver_id: string
    event_type: 'STATUS_CHANGE' | 'PICKUP_SUMMARY' | 'DROPOFF_SUMMARY'
    prev_status?: string
    new_status?: string
    sync_state: 'pending' | 'synced' | 'failed' | 'orphaned'
    created_at: string
  }
  ```
- Add `load_events!: Table<LoadEventRow, number>` to `TruckingHeroDriverDb` in `../../../src/db/index.ts` with stores index `'++id, load_order_id, driver_id, event_type, created_at, sync_state'`.

#### 2. Event Logging & Next Load Promotion (`../../../src/composables/useTripProgression.ts`)
- In `advanceStep()`:
  - Capture `prevStatus = currentDisplayLabel.value` and `newStatus = nextDisplayLabel.value`.
  - Inside the Dexie transaction, insert a `STATUS_CHANGE` record into `db.load_events`.
- In `completePickupPhase()`:
  - Inside the Dexie transaction, insert a `PICKUP_SUMMARY` record into `db.load_events`.
- In `completeDropoffPhase()`:
  - Inside the Dexie transaction, insert a `DROPOFF_SUMMARY` record into `db.load_events`.
  - Promote next load by querying all loads where `assignedLoadIds.includes(id)` with `trip_status_name !== 'Done with trip'`, updating the top candidate to `is_current_load = true`.

#### 3. History View Integration (`../../../src/views/history/HistoryView.vue`)
- Query `db.load_events` in `HistoryView.vue` (filtered by current driver and within 30 days).
- Map `STATUS_CHANGE` events to history items with tag `LOAD STATUS` and body `#<load_order_number>: <prev_status> → <new_status>`.
- Map `PICKUP_SUMMARY` and `DROPOFF_SUMMARY` events to history items with tag `LOAD SUMMARY` and body `#<load_order_number>: Pickup Completed` / `Dropoff Completed`, with `viewRoute: { path: '/load-status/summary-view', query: { id: ev.load_order_id, type: ev.event_type } }`.

### Architecture Diagram
```mermaid
graph TD
    UI[HomeView / Summary Views] -->|advanceStep / completePhase| TP[useTripProgression]
    TP -->|Writes progression & status| DexieLoads[db.load_orders & db.load_order_stops]
    TP -->|Logs event| DexieEvents[db.load_events]
    TP -->|Promotes next assigned load| DexieLoads
    DexieEvents -->|liveQuery / toArray| HistView[HistoryView]
    HistView -->|Click View| SumView[SummaryView]
    TP -->|Enqueues mutation| SyncQ[db.sync_queue]
    SyncQ -->|Pushes update| Supabase[(Supabase Backend)]
```

### Risks
- **Schema versioning in Dexie:** Adding `load_events` to Dexie's stores table map preserves existing tables while introducing the new table cleanly.
- **Cross-user data cleanup:** Ensure `db.load_events` is included in `clearDomainData()` during user logout/switch to maintain privacy.

# Testing

### Validation Approach
Verify all event logging, history rendering, and next-load promotion flows using Vitest + `fake-indexeddb`, followed by the full verification gate (`npm run type-check`, `npm run lint`, `npm run test:unit`, `npm run build`).

### Key Scenarios
1. **Trip Progression Status Logging:**
   - Advance through `"En route to Pickup 1"` $\rightarrow$ `"Waiting at Pickup 1"` $\rightarrow$ `"Busy loading at Pickup 1"` and verify 3 `STATUS_CHANGE` entries are written to `db.load_events`.
2. **Pickup & Dropoff Summary Event Logging:**
   - Submit `completePickupPhase()` and verify a `PICKUP_SUMMARY` event is recorded.
   - Submit `completeDropoffPhase()` and verify a `DROPOFF_SUMMARY` event is recorded.
3. **History View Display & Navigation:**
   - Mount `HistoryView.vue` with recorded events and verify tags (`LOAD STATUS`, `LOAD SUMMARY`), load numbers, transition text, and "View" links render accurately.
4. **Next Load Succession on Trip Completion:**
   - Seed driver with Load #4 (`is_current_load: true`) and Load #7 (`is_current_load: false`, `Trip not started`).
   - Complete drop-off for Load #4 and verify Load #7 becomes `is_current_load: true` and is immediately selected by `useTripProgression()`.

# Delivery Steps

### ✓ Step 1: Add load_events table and event logging in useTripProgression
Dexie database schema includes `load_events` table and `useTripProgression` records all status transitions and summary completions.

- Define `LoadEventRow` in `../../../src/types/domain.ts` and add `load_events` table definition to `TruckingHeroDriverDb` in `src/db/index.ts`.
- Update `advanceStep()`, `completePickupPhase()`, and `completeDropoffPhase()` in `../../../src/composables/useTripProgression.ts` to log `STATUS_CHANGE`, `PICKUP_SUMMARY`, and `DROPOFF_SUMMARY` records into `db.load_events`.
- Harden next-load promotion in `completeDropoffPhase()` to select from all driver-assigned load IDs.
- Ensure `load_events` table is cleared in `authService.ts` on cross-user logout/reset.

### ✓ Step 2: Update HistoryView to render load status and summary events
`HistoryView.vue` displays all trip progression steps and summary milestones with clickable "View" buttons.

- Update `../../../src/views/history/HistoryView.vue` to fetch and display `db.load_events` items.
- Style `LOAD STATUS` and `LOAD SUMMARY` type tags and detail rows to match the old PWA layout.
- Connect the "View" action button for `PICKUP_SUMMARY` and `DROPOFF_SUMMARY` to `/load-status/summary-view`.
- Add unit/regression tests in `../../../src/__tests__/historyView.spec.ts` and `src/__tests__/tripProgression.spec.ts` validating event recording and history rendering.
- Run `npm run type-check`, `npm run lint`, `npm run test:unit`, and `npm run build` to confirm zero errors.