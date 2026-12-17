---
sessionId: session-261217-115717-gjh0
---

# Requirements

### Overview & Goals
In `trucking-hero-driver-pwa`, `HomeView.vue` currently lists Load Order 7 as the current active load when a driver has both Load Order 4 (current) and Load Order 7 (future) assigned. In `trucking-hero-cntrl`, Load Order 4 is correctly recognized as the current load and Load Order 7 as the future load.

The goal of this plan is to align how `trucking-hero-driver-pwa` determines and displays the current load with the logic in `trucking-hero-cntrl` and Supabase's `truck_current_load_view`, ensuring drivers always see their correct active trip both online and offline.

### Scope
- **In Scope (`trucking-hero-driver-pwa` only):**
  - Update `../../../src/services/syncService.ts` to fetch or compute `is_current_load` using `truck_current_load_view` / ranking logic instead of setting `!isDone` for all loads.
  - Update `../../../src/composables/useTripProgression.ts` to deterministically sort and rank candidate loads (by `is_current_load`, active status, and `load_order_number` ascending) instead of taking the first arbitrary record from Dexie.
  - Update `../../../src/views/load-status/SummaryView.vue` to follow the same deterministic load selection.
  - Add unit tests verifying load selection and offline progression.
- **Out of Scope:**
  - **Zero changes outside `trucking-hero-driver-pwa`**: No changes to `trucking-hero-cntrl`, Supabase database views, or backend schemas.

### User Stories
- **As a driver with multiple assigned loads**, I want the Home screen to display my active current load (the lowest load order number or trip in progress) so that I do not see future loads prematurely.
- **As an offline driver completing a trip**, I want the app to automatically promote my next active load on the same truck to become the current load.

### Functional Requirements
- When pulling data from Supabase, `syncService.ts` must accurately assign `is_current_load: true` only to the load designated as current by `truck_current_load_view` (rank #1 active load on the truck).
- `useTripProgression.ts` must sort candidate loads from Dexie IndexedDB using deterministic ranking:
  1. `is_current_load === true` prioritized.
  2. Trips in progress (`trip_status_name !== 'Trip not started'`) prioritized over unstarted trips.
  3. Lowest `load_order_number` prioritized.
- In-progress trip completion must promote the next lowest uncompleted load on the truck as `is_current_load: true`.

# Technical Design

### Current Implementation & Root Cause
1. **Sync Service Hardcoded Flag (`../../../src/services/syncService.ts`):**
   When pulling `load_order` records from Supabase, `syncService.ts` sets `is_current_load: !isDone`. This marks **every** active and future load as `is_current_load: true` in Dexie.
2. **Unordered Dexie Lookup (`../../../src/composables/useTripProgression.ts`):**
   `useTripProgression.ts` executes `db.load_orders.where('id').anyOf(assignedLoadIds).toArray()` and runs `.find((l) => l.is_current_load && l.trip_status_name !== 'Done with trip')`. Because Dexie returns records in primary-key UUID order and both loads are marked `is_current_load = true`, Load Order 7 is picked because its UUID happens to be ordered first.
3. **Control App (`trucking-hero-cntrl`):**
   `trucking-hero-cntrl` queries `truck_current_load_view`, which ranks active loads per truck ordered by `(trip_status = 'Trip not started') ASC, load_order_number ASC`. Only rank #1 has `is_current_load = true`.

### Key Decisions
- **Decision 1: Query `truck_current_load_view` during sync with local ranking fallback.**
  In `syncService.ts`, fetch current load IDs from `truck_current_load_view` from Supabase to guarantee exact parity with `trucking-hero-cntrl`. Additionally, compute local ranking across assigned loads as a fallback to ensure offline synchronization integrity.
- **Decision 2: Deterministic sorting in `useTripProgression.ts`.**
  In `useTripProgression.ts`, sort candidate loads by `is_current_load` (descending), trip status in progress (ascending), and `load_order_number` (ascending). This guarantees the correct load is selected even if offline data is partially populated.
- **Decision 3: Strict boundary enforcement.**
  All modifications are confined strictly to `trucking-hero-driver-pwa`.

### Proposed Changes

#### 1. Data Synchronization (`../../../src/services/syncService.ts`)
- In Wave 2 of `pullFromSupabase()`, query `truck_current_load_view` for the tenant:
  ```typescript
  const { data: currentLoadRows } = await supabase
    .from('truck_current_load_view')
    .select('load_order_id')
    .eq('trucking_hero_client_id', profile.trucking_hero_client_id)
    .eq('is_current_load', true)
  const currentLoadIds = new Set((currentLoadRows || []).map((r) => r.load_order_id))
  ```
- Set `is_current_load: currentLoadIds.has(lo.id)` when constructing `loadRows`.

#### 2. Trip Progression Composable (`../../../src/composables/useTripProgression.ts`)
- In `loadData()`, sort `candidateLoads` before picking `activeLoad`:
  ```typescript
  const activeCandidates = candidateLoads.filter((l) => l.trip_status_name !== 'Done with trip')
  activeCandidates.sort((a, b) => {
    // 1. is_current_load flag
    if (a.is_current_load !== b.is_current_load) {
      return a.is_current_load ? -1 : 1
    }
    // 2. In-progress before unstarted
    const aUnstarted = a.trip_status_name === 'Trip not started' ? 1 : 0
    const bUnstarted = b.trip_status_name === 'Trip not started' ? 1 : 0
    if (aUnstarted !== bUnstarted) {
      return aUnstarted - bUnstarted
    }
    // 3. Ascending load order number
    return a.load_order_number - b.load_order_number
  })
  activeLoad = activeCandidates[0] || null
  ```

#### 3. Summary View (`../../../src/views/load-status/SummaryView.vue`)
- Update `load` resolution to use the same ranking helper or `useTripProgression().currentLoad`.

### Architecture Diagram
```mermaid
graph TD
    A[Supabase: truck_current_load_view] -->|Sync is_current_load| B[syncService.ts]
    B -->|bulkPut with accurate flags| C[(Dexie: load_orders)]
    C -->|liveQuery / loadData| D[useTripProgression.ts]
    D -->|Deterministic ranking sort| E[currentLoad Computed Ref]
    E --> F[HomeView.vue]
    E --> G[SummaryView.vue]
```

### Risks & Mitigations
- **Risk:** Driver creates or completes a load while offline without network connection to Supabase view.
- **Mitigation:** The deterministic local ranking in `useTripProgression.ts` and `completeDropoffPhase` applies the exact same ranking algorithm (`in-progress status` and `load_order_number ASC`) locally in Dexie.

# Testing

### Validation Approach
Verify current load determination and offline progression through automated Vitest unit tests in `trucking-hero-driver-pwa`.

### Key Scenarios
1. **Multiple Unstarted Loads:**
   - Input: Driver assigned Load Order 4 (`trip_status_name: 'Trip not started'`) and Load Order 7 (`trip_status_name: 'Trip not started'`).
   - Expected Output: `currentLoad` resolves to Load Order 4.
2. **In-Progress Load Over Lower-Numbered Unstarted Load:**
   - Input: Load Order 7 is in `Driving` status and Load Order 4 is in `Trip not started` status.
   - Expected Output: `currentLoad` resolves to Load Order 7.
3. **Offline Load Completion:**
   - Input: Driver completes Load Order 4 (`Done with trip`).
   - Expected Output: Load Order 7 is automatically marked `is_current_load: true` and becomes `currentLoad`.
4. **Sync Service Flag Mapping:**
   - Input: Supabase sync returns Load 4 in `truck_current_load_view` with `is_current_load: true` and Load 7 with `is_current_load: false`.
   - Expected Output: Dexie stores Load 4 with `is_current_load: true` and Load 7 with `is_current_load: false`.

### Test Changes
- Add `../../../src/__tests__/tripProgression.spec.ts` covering load selection ranking, multi-load assignment, and offline step progression.

# Delivery Steps

### ✓ Step 1: Align syncService with truck_current_load_view
Update the data synchronization logic in `../../../src/services/syncService.ts` to set `is_current_load` correctly in Dexie IndexedDB.

- Query `truck_current_load_view` from Supabase during the load orders sync wave to retrieve active current load IDs for the client tenant.
- Map `is_current_load: true` only for loads present in `truck_current_load_view` (and `is_current_load: false` for all other active/future loads), replacing the hardcoded `is_current_load: !isDone`.
- Include a fallback local ranking computation during sync so that if the view query returns empty or fails offline, active loads are partitioned by truck and ranked (`ts.name != 'Trip not started'` before `ts.name == 'Trip not started'`, sorted by `load_order_number` ascending).

### ✓ Step 2: Implement deterministic current load selection in useTripProgression and views
Ensure that reading from Dexie in `useTripProgression.ts` and `SummaryView.vue` deterministically selects the active load matching `trucking-hero-cntrl` rules.

- Update `loadData()` in `../../../src/composables/useTripProgression.ts` to filter assigned candidate loads where `trip_status_name !== 'Done with trip'` and sort them by:
  1. `is_current_load` descending (`true` first).
  2. Trip status in-progress (`trip_status_name !== 'Trip not started'`) before unstarted.
  3. `load_order_number` ascending.
- Select the top-ranked candidate as `activeLoad` instead of relying on unordered Dexie array lookups.
- Update `SummaryView.vue` to use the same deterministic sorting logic or derive the active load directly from `useTripProgression`.
- Verify the offline multi-load progression in `useTripProgression.ts` (`completeDropoffPhase`) to ensure the next candidate load is ranked and promoted using identical criteria.

### ✓ Step 3: Add unit tests for load determination and offline progression
Create automated Vitest unit tests verifying current load selection, sync mapping, and offline continuity.

- Create `../../../src/__tests__/tripProgression.spec.ts` to test:
  - Multiple assigned loads (e.g. Load 4 and Load 7) where Load 4 is selected as the current load.
  - Prioritizing an in-progress load (e.g. status "Driving") over an unstarted load with a lower number.
  - Offline trip completion of Load 4 promoting Load 7 to `is_current_load: true`.
- Run tests via `vitest` to verify that all test suites pass without regression.