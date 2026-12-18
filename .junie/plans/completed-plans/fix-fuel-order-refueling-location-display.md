---
sessionId: session-261217-154059-11q3
---

# Requirements

### Overview & Goals
When a fuel order is created in the central application (e.g., Fuel Order #11 linked to location "Astron Durbanville" for truck AT001), the driver PWA displays `"N/A"` for the refueling location in `TruckOrdersView.vue`, `FuelOrderView.vue`, `FuelOrderHistView.vue`, and related views.

The goal is to fix the data sync pipeline between Supabase and local IndexedDB (`db.expenses`) so that the refueling location ID and associated fuel details are preserved when pulling expense records, allowing the UI to display the location name and enable map navigation.

### Scope
- **In Scope:**
  - Fix relational data extraction in `../../../src/services/syncService.ts` (`pullAllTables`) where `expense_fuel_detail` and `expense_detail` are unpacked from Supabase query results.
  - Add unit tests in `../../../src/__tests__/syncQueue.spec.ts` covering both single-object and array serialization of `expense_fuel_detail`.
  - Verify that `TruckOrdersView.vue`, `FuelOrderView.vue`, `FuelOrderHistView.vue`, `CompleteOrderView.vue`, and `HistoryView.vue` render the correct location name reactively from IndexedDB.
- **Out of Scope:**
  - Modifying Supabase RPCs or remote database schemas (the Postgres schema and RPCs already correctly store and link `expense_fuel_detail.location_id`).
  - Altering UI templates in views (they already query `db.locations` using `order.location_id`).

### User Stories
- **As a driver**, when I select a truck to complete a fuel order, I want to see the authorized refueling location (e.g. "Astron Durbanville") and be able to tap the map pin icon to navigate there, so that I refuel at the designated station.
- **As a driver**, when viewing fuel order details or history, I want to see the station where the fuel was ordered or completed instead of `"N/A"`.

### Functional Requirements
- When `syncService.pullAllTables()` fetches `expense_header` with embedded `expense_fuel_detail(*)`, it must extract `location_id`, `litres_pumped`, `price_per_litre`, `odometer_km`, and photo URLs regardless of whether PostgREST returns `expense_fuel_detail` as a single JSON object or an array.
- The local IndexedDB `db.expenses` table must store the valid `location_id` UUID for all fuel orders.
- `TruckOrdersView.vue`, `FuelOrderView.vue`, `FuelOrderHistView.vue`, `CompleteOrderView.vue`, and `HistoryView.vue` must resolve the location name via `db.locations.get(order.location_id)` and display the station name.

### Non-Functional Requirements
- **Offline-First:** All location names must resolve directly from the local Dexie `db.locations` table without making remote network calls at view rendering time.
- **Type Safety & Code Quality:** Zero warnings or errors on `npm run type-check`, `npm run lint`, `npm run test:unit`, and `npm run build`.

# Technical Design

### Current Implementation & Root Cause Analysis

1. **Database Schema & Foreign Key Constraints:**
   - In Supabase PostgreSQL, `expense_fuel_detail.expense_header_id` is the primary key and has a foreign key to `expense_header.id` (`foreignKeyName: "expense_fuel_detail_expense_header_id_fkey"` with `isOneToOne: true`).
   - In the central app (e.g., `save_fuel_order`), when creating or updating a fuel order, it writes the location into `expense_fuel_detail (expense_header_id, location_id, ...)`.

2. **Supabase Query & PostgREST Behavior:**
   - In `../../../src/services/syncService.ts` (`pullAllTables`):
     ```ts
     const { data: expensesData } = await supabase
       .from('expense_header')
       .select(`
         *,
         expense_type:expense_type_id!inner(is_driver_expense),
         expense_detail(*),
         expense_fuel_detail(*)
       `)
     ```
   - Because `expense_fuel_detail` has a one-to-one foreign key relationship on `expense_header_id`, PostgREST returns `expense_fuel_detail` as a **single JSON object** (e.g., `{"location_id": "...", "expense_header_id": "...", ...}`) or `null`, **not an array**.

3. **The Root Cause:**
   - In `../../../src/services/syncService.ts` lines 471-474:
     ```ts
     const fuelDetail =
       Array.isArray(eh.expense_fuel_detail) && eh.expense_fuel_detail.length > 0
         ? eh.expense_fuel_detail[0]
         : null
     ```
   - Because `eh.expense_fuel_detail` is a single object `{ ... }`, `Array.isArray(eh.expense_fuel_detail)` evaluates to **`false`**.
   - As a result:
     - `fuelDetail` is set to `null`.
     - `location_id: fuelDetail?.location_id || null` saves `null` into Dexie `db.expenses`.
     - `litres_pumped`, `price_per_litre`, `odometer_km`, and photo URLs are also lost.
     - In `TruckOrdersView.vue`, `order.location_id` is `null`, so `getLocationName(order.location_id)` receives `null` and returns `'N/A'`.

### Key Decisions
- **Defensive Unpacking:** Handle both object and array shapes for both `expense_fuel_detail` and `expense_detail` in `syncService.ts`. This ensures resilience across different PostgREST configurations, mock test environments, and Supabase client versions.

### Proposed Changes
- In `../../../src/services/syncService.ts`:
  Unpack `rawFuelDetail` and `rawDetail` by checking if the value is an array or a non-null object:
  ```ts
  const rawDetail = eh.expense_detail
  const detail = Array.isArray(rawDetail)
    ? (rawDetail.length > 0 ? rawDetail[0] : null)
    : (rawDetail && typeof rawDetail === 'object' ? rawDetail : null)

  const rawFuelDetail = eh.expense_fuel_detail
  const fuelDetail = Array.isArray(rawFuelDetail)
    ? (rawFuelDetail.length > 0 ? rawFuelDetail[0] : null)
    : (rawFuelDetail && typeof rawFuelDetail === 'object' ? rawFuelDetail : null)
  ```

### Architecture Diagram

```mermaid
graph TD
    A[Supabase expense_header & expense_fuel_detail] -->|PostgREST Query / Sync| B[syncService.ts pullAllTables]
    B -->|Defensive Unpack: Object or Array| C[LocalExpenseRow with location_id]
    C -->|Store| D[(Dexie db.expenses)]
    E[Supabase location table] -->|Sync| F[(Dexie db.locations)]
    D -->|liveQuery / get| G[TruckOrdersView / FuelOrderView / FuelOrderHistView]
    F -->|locationsMap.get order.location_id| G
    G -->|Render| H[Station Name: Astron Durbanville + Map Pin URL]
```

### Risks & Mitigations
- **Risk:** Existing cached records in IndexedDB might have `location_id: null` from previous syncs.
- **Mitigation:** The next sync cycle (`pullAllTables`) will re-fetch open fuel orders and the last 15 days of expenses, updating the local Dexie rows with the correct `location_id`.

# Testing

### Validation Approach
Verification will be performed through unit tests using Vitest and `fake-indexeddb`, testing the sync pipeline and view resolution logic.

### Key Scenarios
1. **Pull Sync with One-to-One Object Payload:**
   - Mock Supabase returning an `expense_header` record where `expense_fuel_detail` is a single object: `{ location_id: 'loc-astron-123', litres_pumped: 250, ... }`.
   - Execute `syncService.pullAllTables()`.
   - Assert `db.expenses.get(orderId)` contains `location_id: 'loc-astron-123'`.
2. **Pull Sync with Array Payload:**
   - Mock Supabase returning `expense_fuel_detail` as `[{ location_id: 'loc-astron-123', ... }]`.
   - Assert `db.expenses.get(orderId)` contains `location_id: 'loc-astron-123'`.
3. **UI Location Resolution:**
   - Populate `db.locations` with `id: 'loc-astron-123', name: 'Astron Durbanville'`.
   - Verify that resolving `location_id` against `db.locations` yields `"Astron Durbanville"`.

### Test Changes
- Update `../../../src/__tests__/syncQueue.spec.ts` with test cases for `pullAllTables()` validating the extraction of `expense_fuel_detail` as both an object and an array.
- Run full suite: `npm run type-check`, `npm run lint`, `npm run test:unit`, `npm run build`.

# Delivery Steps

### ✓ Step 1: Update expense sync relation mapping in syncService.ts
The sync service accurately parses one-to-one and one-to-many relationship payloads from Supabase PostgREST, persisting `location_id` and fuel metrics to local storage.

- In `../../../src/services/syncService.ts` within `pullAllTables()`, update the extraction of `expense_fuel_detail` from `eh.expense_fuel_detail` to support both single object and array response formats:
  ```ts
  const rawFuelDetail = eh.expense_fuel_detail
  const fuelDetail = Array.isArray(rawFuelDetail)
    ? (rawFuelDetail.length > 0 ? rawFuelDetail[0] : null)
    : (rawFuelDetail && typeof rawFuelDetail === 'object' ? rawFuelDetail : null)
  ```
- Apply the same defensive unpacking pattern to `eh.expense_detail` to guarantee consistency across relational query responses:
  ```ts
  const rawDetail = eh.expense_detail
  const detail = Array.isArray(rawDetail)
    ? (rawDetail.length > 0 ? rawDetail[0] : null)
    : (rawDetail && typeof rawDetail === 'object' ? rawDetail : null)
  ```
- Ensure `isFuel` flag calculation and local record assignment (`location_id`, `litres_pumped`, `price_per_litre`, `odometer_km`, etc.) correctly utilize the unpacked `fuelDetail`.

### ✓ Step 2: Add unit tests and run verification suite
Unit test suite validates fuel order pull sync with single-object and array relation payloads and verifies all views resolve location names properly.

- Add unit test cases in `../../../src/__tests__/syncQueue.spec.ts` verifying that `pullAllTables()` parses `expense_fuel_detail` when supplied as a single object `{ location_id: '...', litres_pumped: 250, ... }` as well as when supplied as an array `[{ ... }]`.
- Validate that the saved `db.expenses` record has `location_id` populated and that Dexie lookup matches `db.locations` to resolve the human-readable location name (e.g., "Astron Durbanville").
- Run `npm run type-check`, `npm run lint`, `npm run test:unit`, and `npm run build` to confirm zero regressions.