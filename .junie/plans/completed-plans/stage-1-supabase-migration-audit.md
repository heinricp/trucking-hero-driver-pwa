---
sessionId: session-261207-124353-2lit
---

# Requirements

### Overview & Goals
Deliver **Stage 1 (Audit, Mapping, and Specification)** of the 3-stage migration of `trucking-hero-driver-pwa` from Airtable to Supabase PostgreSQL by producing `.junie/plans/MIGRATION_PLAN.md`.

The specification establishes a complete, code-verified blueprint so Stages 2 and 3 can swap the backend to Supabase (matching the normalized schema in `trucking-hero-cntrl`) while keeping existing Vue UI pages, `liveQuery` bindings, and offline-first user workflows frozen wherever possible.

### Scope

#### In Scope
- Exhaustive inventory of every server utility, BFF endpoint, Pinia store, composable, Dexie table, Service Worker hook, and Vue page in `trucking-hero-driver-pwa` that reads from or writes to Airtable.
- Table-by-table and field-by-field mapping from `../../../docs/architecture/hero_airtable_schema.json` to `migration-context/public_schema.sql` and `migration-context/database.types.ts`.
- Explicit identification of missing tables/columns, enum/type mismatches, linked record (`rec...`) to UUID FK conversions, Airtable Content API attachments moving to Supabase Storage (`load-order-documents` and `expense-documents`), and RLS/RPC policy gaps for mobile `driver` users.
- Impact analysis on Dexie IndexedDB (`HeroDb`), `syncQueue`, Service Worker background sync, client-generated UUIDs, and Supabase Email OTP JWT lifecycle.
- Architecture and contract design for a **Client SDK UI-Frozen Adapter** (`@supabase/supabase-js` on the client, retiring `/api/sync/*` BFF routes), paired with **Scoped Driver RLS + Dedicated Handover RPC** and **Supabase Email OTP**.
- Enumeration of open product/database questions and an evidence-based confidence/difficulty assessment.

#### Out of Scope
- Modifying any application source code, tests, configuration, or existing docs in `trucking-hero-driver-pwa` (Stage 2 and Stage 3).
- Creating, modifying, or deleting any file in `trucking-hero-cntrl` (strictly read-only reference).
- Migrating legacy Airtable data or reusing Airtable `rec...` IDs in Supabase (clean-slate cutover).

### Functional Requirements
1. **Deliverable Location:** Create `.junie/plans/MIGRATION_PLAN.md` inside `trucking-hero-driver-pwa`.
2. **Required Sections:** Include all six mandated sections:
   1. *Airtable API Inventory*
   2. *Schema Mapping & Gaps*
   3. *Offline Storage & Sync Queue Impact*
   4. *UI-Frozen Adapter Design*
   5. *Open Questions*
   6. *Confidence in Success*
3. **Architectural Alignment:** Reflect the agreed target architecture:
   - **Client SDK Adapter:** Direct `@supabase/supabase-js` client integration inside the PWA's sync/adapter layer (matching `trucking-hero-cntrl` and retiring `/api/sync/*` BFF endpoints).
   - **Scoped Driver RLS + RPC:** Ownership/assignment-scoped RLS policies for `driver` on `load_order`, `expense_*`, and `expense-documents` Storage, plus a dedicated RPC for atomic driver handover (`load_order_driver`).
   - **Supabase Email OTP:** Reuse `check-and-send-magic-link` Edge Function (`signInWithOtp`) with Supabase Auth JWTs (`custom_access_token_hook`) and IndexedDB-mirrored refresh tokens for offline/Service Worker sync.
4. **Zero Code Mutation:** No application code in `trucking-hero-driver-pwa` and no files in `trucking-hero-cntrl` may be altered during Stage 1.

# Audit & Schema Mapping

### 1. Airtable API Inventory Summary

#### 1.1 Server Utilities & BFF Endpoints (`server/`)
All current external traffic proxies through Nitro server routes using `NUXT_AIRTABLE_PAT`, `NUXT_AIRTABLE_BASE_ID`, and `JWT_SECRET` (`nuxt.config.ts`):

| File | Airtable Table (`tbl...`) | Operation & Filter / Target | Request Payload | Expected Response Shape |
| :--- | :--- | :--- | :--- | :--- |
| `server/utils/airtable.ts` | Dynamic | `fetchTable` (`GET /v0/{baseId}/{table}` with `offset` loop & 429 retry), `updateRecord` (`PATCH`), `createRecords` (`POST`) | Query params / `{ fields }` / `{ records: [{ fields }] }` | `{ records: AirtableRecord[] }` or single record |
| `server/utils/jwt.ts` | None | Signs/verifies 90-day `HS256` JWT | `{ userId, clientId, clientName }` | JWT string / payload |
| `server/utils/auth.ts` | `Users` (`tbltnveTU5hycZO4G`) | `RECORD_ID() = '${payload.userId}'`, `fields: ['Active user status']` | `Authorization: Bearer <jwt>` | `{ userId, clientId, clientName }` (throws 401/403) |
| `POST /api/auth/login` | `Users` | `GET` `LOWER({Email}) = '${email}'`; `PATCH` `{ magicauthtoken, magicauthexpiry }` (+8h) | `{ email: string }` | `{ success: true }` |
| `GET /api/auth/verify` | `Users`, `Trucking hero clients` (`tbldJyJ70KeJDKCU7`) | `GET` `{magicauthtoken} = '${token}'`; `GET` client `RECORD_ID()`; `PATCH` clear token | `?token=<6-digit>` | `{ token, timestamp, user: { id, username, name, email, truckingHeroClientId, truckingHeroClientName } }` |
| `POST /api/auth/refresh` | `Users` (via `useAuth`) | Re-checks `'Active user status' === 'Active'`, signs new 90d JWT | `Authorization: Bearer <jwt>` | `{ token, timestamp }` |
| `GET /api/sync/profile` | `Users` | `RECORD_ID() = '${userId}'` | Auth header | `{ profile: ProfileRow }` (`id: 'me'`, `airtableId`, `syncLogs`, `minSyncLogLevel`, etc.) |
| `GET /api/sync/trucks` | `Trucks` (`tbltSgcn2BtdTMQnb`) | `AND({Trucking Hero Client} = '${clientName}', {Active status} = 'Active')` | Auth header | `{ trucks: TruckRow[] }` |
| `GET /api/sync/users` | `Users` | `AND({Trucking hero clients} = '${clientName}', {Active user status} = 'Active')` | Auth header | `{ users: UserRow[] }` |
| `GET /api/sync/orders` | `All driver expenses` (`tblP4whXpHjyIaZyU`) | `AND(SEARCH('${clientName}', {Trucking hero clients} & ""), {Fuel expense} = 'Fuel', OR({Liters pumped} = BLANK(), {Liters pumped} < 0, IS_AFTER({Date and time}, '${15dAgo}')))` | Auth header | `{ orders: OrderRow[] }` |
| `GET /api/sync/refueling-locations` | `Refueling locations` (`tblFkGbTQ9eCyUOjb`) | `SEARCH('${clientName}', {Trucking hero client} & "")` | Auth header | `{ refuelingLocations: RefuelingLocationRow[], truckingHeroClients: TruckingHeroClientRow[] }` |
| `GET /api/sync/locations` | `Locations` (`tblj4Ouj4QF7k79dz`) | `SEARCH('${clientName}', {Trucking hero clients} & "")` | Auth header | `{ locations: LocationRow[] }` |
| `GET /api/sync/clients` | `Clients` (`tbl2azDR8PkToxBHW`) | `SEARCH('${clientName}', {Trucking hero clients} & "")` | Auth header | `{ clients: ClientRow[] }` |
| `GET /api/sync/loads` | `Users`, `LoadsOrders` (`tblU3sm7RfScVnlP9`) | Pre-fetches `Username`; then `AND(OR({Driver} = '${username}', {Driver taking over} = '${username}'), {Multiple loads driver update} != 'Done with loads trip', SEARCH('${clientName}', ...))` (51 fields) | Auth header | `{ loads: LoadRow[] }` |
| `GET /api/sync/truck-expenses` | `List of Truck Expenses` (`tblwTDHj6AeCIVd5g`) | `AND({Active status} = 'Active', {Expense type} = 'Ad-hoc Driver', SEARCH('${clientName}', ...))` | Auth header | `{ truckExpenses: TruckExpenseRow[] }` |
| `POST /api/sync/loads` | `LoadsOrders` | `PATCH /LoadsOrders/{recordId}` | `{ recordId, fields }` | `{ success: true, response }` |
| `POST /api/sync/expenses` | `All driver expenses` | `PATCH` if `recordId`, else `POST` `[{ fields }]` | `{ recordId?, fields }` | `{ success: true, response }` |
| `POST /api/sync/upload-image` | Content API (`LoadsOrders` / `All driver expenses`) | `POST https://content.airtable.com/v0/{baseId}/{recordId}/{fieldId}/uploadAttachment` (requires `recordId.startsWith('rec')`, <=5MB) | `{ recordId, fieldId, filename, contentType, file (base64) }` | `{ success: true, result }` |
| `POST /api/sync/logs` | `App Logs` (`tblhNXAukMzED2rGm`) | `POST` up to 20 records | `{ logs: LogRow[] }` | `{ success: true, count }` |

#### 1.2 Client Stores, Composables, Workers & Pages Enqueuing Airtable Payloads
- **`utils/sync-logic.ts`:** Orchestrates `processSyncQueue`, `syncLoads`, `syncAppLogs`, `syncTruckExpenses`, and `checkAndRefreshToken`. Hardcodes `recordId.startsWith('rec')` guard on image uploads (line 68) and rewrites `db.driverExpenses` PK + queued image `recordId` to `newAirtableId` after `action === 'create'` (lines 118–142).
- **`composables/useSync.ts`:** `addToSyncQueue` maps `'Load Doc'` -> `fldy0IMgwUSrKkA8b`, `'Offload Doc'` -> `fldzGQSK3OgSYM6Br`, `'POD Doc'` -> `fldGIuJ7j4XQvCrTP`. (**Important:** Several pages bypass `addToSyncQueue` and call `db.syncQueue.add(...)` directly!)
- **`composables/useLoadStatus.ts`:** Hardcodes 27 `LOAD_STATES` (including 4 Airtable double-space typos) and queues `'Multiple loads driver update'`, `'Current load': 'Not current'`, `'Number in queue (Pickup)'`, and `'Number in queue (Drop off)'`.
- **`pages/add-note.vue`:** Direct `db.syncQueue.add` (`table: 'loads'`, payload `{ 'Note Driver to Manager': note }`).
- **`pages/driver-change/initiate-driver-change.vue` & `driver-change-sync.vue`:** Direct `db.syncQueue.add` (`table: 'loads'`, payload `{ 'Initial driver': [initialDriver], 'Driver': [newDriver] }`) followed by a 3-second wait for an Airtable backend automation.
- **`pages/load-status/load-status-pickup.vue`:** Calls `addToSyncQueue('loads', id, 'update', { 'Multiple loads driver update': 'Done with all pickups', 'Load Doc': { filename, blob }, 'Pickup TON Empty weight'?, 'Pickup TON Full weight'? })`; checks `loadTypeFromGoods === 'Weighted goods'`.
- **`pages/load-status/load-status-dropoff.vue`:** Calls `addToSyncQueue('loads', id, 'update', { 'Multiple loads driver update': 'Done with loads trip', 'Current load': 'Not current', 'Offload Doc': { filename, blob }, 'POD Doc': { filename, blob }, 'POD #', 'Drop off TON Full weight'?, 'Drop off TON Empty weight'? })`.
- **`pages/fuel-expense/complete-order.vue`:** Direct `db.syncQueue.add` (`table: 'All driver expenses'`, `action: 'update'`, payload `{ 'Odometer', 'Liters pumped', 'Date and time', 'Payment option': 'Account', 'Added by', 'Last edited by', 'Amount (Rand)'?, 'Driver': [airtableId] }`) + `_isImage` items for `fldb7Ylixn8PqXgCy` (Odometer), `fldyG3GJWbzgPukGg` (Pump 1 & Pump 2), and `fldUOTLe6dqv9ovHf` (Slip).
- **`pages/expenses/expense-add.vue`:** Direct `db.syncQueue.add` (`table: 'driverExpenses'`, `action: 'create'`, `recordId: crypto.randomUUID()`, payload `{ 'Truck': [truckId], 'Expense': [expenseId], 'Amount (Rand)', 'Payment option', 'Date and time', 'Trucking hero clients': [clientId], 'Added by', 'Last edited by', 'Driver': [airtableId] }`) + `_isImage` item for `fldUOTLe6dqv9ovHf` (Slip).
- **UI Active-Load Predicate (6 pages):** `index.vue`, `load-details.vue`, `add-note.vue`, `initiate-driver-change.vue`, `load-status-pickup.vue`, `load-status-dropoff.vue`, `expense-add.vue`, `select-truck.vue` match `l.driverId === profile.value.airtableId && l.currentLoad !== 'Not current'`.

---

### 2. Schema Mapping & Gaps Summary

#### 2.1 High-Level Table Normalization Map
| Airtable Table (`hero_airtable_schema.json`) | Supabase PostgreSQL Target (`public_schema.sql`) | Structural Change |
| :--- | :--- | :--- |
| `Trucking hero clients` (`tbldJyJ70KeJDKCU7`) | `public.trucking_hero_client` | 1:1 tenant table (`id` UUID, `name`, `status` `client_status_enum`, `fuel_order_usage`). |
| `Users` (`tbltnveTU5hycZO4G`) | `auth.users` + `public.trucking_hero_user` + `public.trucking_hero_user_role` | Split `Name` -> `first_name` + `last_name`; roles moved to `trucking_hero_user_role` (`app_role_enum`); magic link columns (`magicauthtoken`, `magicauthexpiry`) replaced by Supabase Auth. |
| `Trucks` (`tbltSgcn2BtdTMQnb`) | `public.truck` + RPC `get_truck_prior_max_odometer` | 1:1 entity; `Max Odometer Current month` rollup replaced by `get_truck_prior_max_odometer(p_truck_id, p_expense_date)`. |
| `Clients` (`tbl2azDR8PkToxBHW`) & `Clients Master` | `public.master_client` + `public.trucking_hero_client_client` | Many-to-many tenant link table with `status = 'active'`. |
| `Goods` (`tblarptc1kISFPilP`) | `public.commodity` | `Load type` (`'Weighted goods'`) -> `is_weighted_commodity` (`boolean`). |
| `Locations` (`tblj4Ouj4QF7k79dz`) & `Refueling locations` (`tblFkGbTQ9eCyUOjb`) | `public.location` + `public.location_type` + `public.location_fuel_price` | **Unified** into `location`: `'Pick Up / Drop Off'` vs `'Fuel - Commercial'` / `'Fuel - Negotiated'`. `coordinates` is PostGIS `geography(Point,4326)` (Hex EWKB). Negotiated rates live in date-ranged `location_fuel_price`. |
| `LoadsOrders` (`tblU3sm7RfScVnlP9`) | `public.load_order` + `load_order_stop` + `load_order_driver` + `load_order_message` + `trip_status` + `trip_stop_type` + `truck_current_load_view` | **Normalized across 7 relations:** Stops 1..3/1..5 & `Alt scale/sample` become sequenced `load_order_stop` rows (`PICKUP`, `DROPOFF`, `SCALE`); drivers become `load_order_driver` (`is_takeover_driver`); notes become `load_order_message`; `Current load` becomes `truck_current_load_view.is_current_load`. |
| `List of Truck Expenses` (`tblwTDHj6AeCIVd5g`) | `public.expense_type` + `public.expense_scope` + `public.expense_type_truck` | `Expense type = 'Ad-hoc Driver'` -> `expense_type.is_driver_expense = true` AND `status = 'active'` (with optional truck restrictions in `expense_type_truck`). |
| `All driver expenses` (`tblP4whXpHjyIaZyU`) | `public.expense_header` + `public.expense_detail` + `public.expense_fuel_detail` (via RPC `save_expense_transaction`) | **Normalized across 3 tables:** Fuel orders (`status = 'Open Order'`, `system_code = 'FUEL'`) and ad-hoc expenses share `expense_header` + `expense_detail` (per-truck amount/VAT), while fuel-specific columns live in `expense_fuel_detail`. |
| `App Logs` (`tblhNXAukMzED2rGm`) | **MISSING** in `public_schema.sql` | No `app_logs` table exists in Supabase (`syncLogs` / `minSyncLogLevel` also absent from `trucking_hero_user`). |

#### 2.2 Critical Enum, Type & Column Gaps
1. **Load Status State Machine (27 strings -> 7 `trip_status` rows + `current_stop_sequence`):**
   - Airtable `LOAD_STATES` encodes both action and stop index (including double-space strings `'Busy loading  at Pickup 2'`, `'Waiting at  Drop off 1'`, `'Busy offloading at  Drop off 1'`, `'En route to  Drop off 2'`, `'Done with all pickups'`, `'Done with loads trip'`).
   - PostgreSQL `public.trip_status` has 7 rows: `'Trip not started'` (1), `'Driving'` (2), `'Waiting'` (3), `'Busy loading'` (4), `'Done with pickups'` (5), `'Busy offloading'` (6), `'Done with trip'` (7), paired with `load_order.current_stop_sequence` and `load_order_stop.is_completed`.
2. **Payment Method Enum (`payment_method_enum`):**
   - PWA UI (`expense-add.vue`) uses `['Fleet card', 'Account', 'Credit/Debit card', 'EFT', 'Cash']`.
   - PostgreSQL `payment_method_enum` requires `['Account', 'Fleet Card', 'Cash', 'EFT', 'Bank Card']` (`'Fleet card'` -> `'Fleet Card'`, `'Credit/Debit card'` -> `'Bank Card'`).
3. **Expense Lifecycle Status (`expense_status_enum`):**
   - Pre-authorized fuel orders have `status = 'Open Order'`. Driver-submitted fuel orders and ad-hoc expenses must submit `target_status = 'Incomplete'` in `save_expense_transaction` because `'Complete'` enforces `financial_reference_number IS NOT NULL` (back-office sign-off).
4. **Data Type & Missing Column Mismatches:**
   - `POD #` (`LoadRow.podNumber: number`) -> `load_order.proof_of_delivery_number` (`varchar(50)`).
   - `Number in queue` (`string` in Dexie) -> `load_order_stop.queue_order_number` (`integer`).
   - `GIS Coordinate` / `GIS link` (URL array/string) -> `location.coordinates` (`geography(Point,4326)` EWKB hex, requiring conversion to `https://www.google.com/maps/search/?api=1&query={lat},{lng}`).
   - `Initial driver` on `LoadsOrders` has **no column** on `load_order_driver` (only `driver_id` + `is_takeover_driver`).
   - `Current load` (`'Current'` / `'Not current'`) is **read-only** via `truck_current_load_view.is_current_load` (`boolean`).
   - `Added by` / `Last edited by` (`username` strings) -> `created_by` / `updated_by` (`uuid` FKs populated automatically by audit triggers / `auth.uid()`).

#### 2.3 Attachments -> Supabase Storage Mapping
| Airtable Field (`fld...`) | Supabase Bucket (Private, 5MB limit) | Storage Path Convention (`trucking-hero-cntrl`) | Target DB Column (stores relative path) |
| :--- | :--- | :--- | :--- |
| `Truckstop order document` | `load-order-documents` | `{tenantId}/general/{ts}_{file}` | `load_order.truck_stop_order_doc_url` (Read-only for driver) |
| `Load Doc` (`fldy0IMgwUSrKkA8b`) | `load-order-documents` | `{tenantId}/weighbridge_slips/{ts}_{file}` | `load_order.load_doc_url` |
| `Offload Doc` (`fldzGQSK3OgSYM6Br`) | `load-order-documents` | `{tenantId}/weighbridge_slips/{ts}_{file}` | `load_order.offload_doc_url` |
| `POD Doc` (`fldGIuJ7j4XQvCrTP`) | `load-order-documents` | `{tenantId}/pod_docs/{ts}_{file}` | `load_order.proof_of_delivery_doc_url` |
| `Supplier order doc` | `expense-documents` | `{tenantId}/supplier-orders/{ts}_{file}` | `expense_header.supplier_order_doc_url` (Read-only for driver) |
| `Odometer photo` (`fldb7Ylixn8PqXgCy`) | `expense-documents` | `{tenantId}/odometers/{ts}_{file}` | `expense_fuel_detail.odometer_photo_url` |
| `Pump photo` #1 (`fldyG3GJWbzgPukGg`) | `expense-documents` | `{tenantId}/pumps/{ts}_{file}` | `expense_fuel_detail.pump_photo_1_url` |
| `Pump photo` #2 (`fldyG3GJWbzgPukGg`) | `expense-documents` | `{tenantId}/pumps/{ts}_{file}` | `expense_fuel_detail.pump_photo_2_url` |
| `Slip photo` (`fldUOTLe6dqv9ovHf`) | `expense-documents` | `{tenantId}/slips/{ts}_{file}` | `expense_header.slip_doc_url` |

#### 2.4 RLS Policy & RPC Gaps in `trucking-hero-cntrl` for `driver` Role
Audit of `../../../migration-context/public_schema.sql` (lines 4325–5025) and Storage migrations reveals **5 blocking permission gaps** for mobile drivers:
1. **`public.load_order` (`load_order_update`):** Currently restricts `UPDATE` to `['controller', 'fin_admin', 'sys_admin']`. Drivers cannot update `trip_status_id`, `current_stop_sequence`, weights, `load_doc_url`, `offload_doc_url`, `proof_of_delivery_number`, or `proof_of_delivery_doc_url`. **Fix:** Add scoped `UPDATE` policy for `driver` where `EXISTS (SELECT 1 FROM public.load_order_driver lod WHERE lod.load_order_id = load_order.id AND lod.driver_id = (SELECT auth.uid()) AND lod.is_takeover_driver = false)`.
2. **`public.load_order_driver` (Driver Handover):** `INSERT`/`UPDATE`/`DELETE` restricted to `['controller', 'sys_admin']`. Furthermore, direct RLS `UPDATE` by the outgoing driver would fail `WITH CHECK` once `driver_id` changes away from `auth.uid()`. **Fix:** Create a dedicated `public.handover_load_order_driver(p_load_order_id uuid)` `SECURITY DEFINER` RPC (`SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC`, `GRANT EXECUTE TO authenticated`) that verifies `auth.uid()` is the active primary driver and atomically promotes the `is_takeover_driver = true` row to primary (`is_takeover_driver = false`).
3. **`public.expense_header`, `public.expense_detail`, `public.expense_fuel_detail`:** `INSERT` and `UPDATE` exclude `'driver'`, causing `SECURITY INVOKER` RPC `save_expense_transaction` to fail for drivers. **Fix:** Add scoped `driver` `INSERT`/`UPDATE` policies (contractor tenant check + `driver` role + `status IN ('Open Order', 'Incomplete')` / `driver_id = (SELECT auth.uid())`).
4. **`storage.objects` (`expense-documents` bucket):** `INSERT` and `UPDATE` exclude `'driver'` (only `SELECT` allows `driver`). Note that Supabase Storage `{ upsert: true }` requires `INSERT` + `SELECT` + `UPDATE`. **Fix:** Add `'driver'` to `Expense Documents Storage Authenticated INSERT` and `UPDATE` policies scoped to `(storage.foldername(name))[1] = public.get_jwt_user_trucking_hero_client_id()::text`.
5. *(Already Working)*: `load_order_stop_update`, `load_order_message_insert`, `load-order-documents` Storage, and all tenant `SELECT` policies already permit `driver`.

---

### 5 & 6. Preview of Open Questions & Confidence Assessment
- **Open Questions:**
  1. **Remote App Logs:** Should `syncAppLogs` be retired (local IndexedDB logs only), or should a new `public.app_log` table + tenant parameter (`SYNC_DRIVER_LOGS`) be added in Supabase?
  2. **Client-Generated UUID Idempotency in `save_expense_transaction`:** Should `save_expense_transaction` be updated to accept a client-generated `id` on `INSERT ... ON CONFLICT (id)` (preventing duplicate expenses on flaky mobile retries), or should `sync-logic.ts` keep swapping `localId` with the returned server UUID?
  3. **Historical `Initial driver` Audit:** Does management still need to see who handed over a load (e.g., by inserting a system `load_order_message` during `handover_load_order_driver` or adding `previous_driver_id`), or is promoting takeover -> primary sufficient?
  4. **Expense Type Truck Filtering (`expense_type_truck`):** In `trucking-hero-cntrl`, ad-hoc expense types can optionally restrict allowed trucks via `expense_type_truck`; should `expense-add.vue` filter `truckExpenses` by selected `truckId` in the adapter?
  5. **Login UI Copy (`login.vue` & `/auth/verify`):** Confirm the 1-line UI text change on `login.vue` from *"link sent to you via WhatsApp"* to *"magic link sent to your email"* for Supabase Email OTP.
- **Confidence in Success:** **High (8.5 / 10) — Moderate Backend/Sync Complexity, Minimal UI Impact.** Because 100% of post-login UI screens read exclusively from Dexie (`liveQuery`) and only 2 auth screens (`login.vue`, `verify.vue`) call endpoints directly, freezing the Dexie row interfaces via a Client SDK Adapter insulates almost every Vue template and style rule from PostgreSQL's normalization. Compared against a clean-slate redevelopment (~2.5x–3.5x effort and high PWA/offline regression risk across 18 screens), the UI-Frozen Adapter ("95% UI freeze + clean domain queue" for the 4 direct `db.syncQueue.add` pages) is strongly preferred unless Day-1 operations require >3 pickups, >5 drop-offs, or interleaved stop sequences.

# Technical Design

### Current Implementation
- **Offline-First Read/Write Path:** All post-login Vue pages read reactively from `HeroDb` (`utils/db.ts`, Dexie v20) via `@vueuse/rxjs` + `liveQuery`. Writes mutate Dexie immediately and append Airtable-shaped field dictionaries (plus `_isImage` tasks referencing Airtable `fld...` IDs) to `db.syncQueue`.
- **Dual-Thread Sync:** `utils/sync-logic.ts` is shared by `composables/useSync.ts` (main thread) and `service-worker/sw.ts` (`periodicsync` / `TRIGGER_SYNC`). Note: `sw.ts` currently passes native `fetch` into `syncLoads(fetch)` while `syncLoads` expects Nuxt `$fetch` semantics—switching to `@supabase/supabase-js` eliminates this bug completely across both threads.

### Key Decisions
1. **Client SDK Adapter (Retiring `/api/sync/*` & `/api/auth/*` BFF Routes):**
   - Replace Nuxt BFF Airtable proxy routes with `@supabase/supabase-js` (`Database` types from `../../../migration-context/database.types.ts`) encapsulated inside a client-side adapter layer (`utils/supabase/`).
   - Update Project Guideline 3.2 / `../../../docs/architecture/overview.md` during Stage 3 cutover to reflect that publishable anon keys + RLS + Edge Functions replace server-held `NUXT_AIRTABLE_PAT`.
2. **IndexedDB-Backed Supabase Auth `SupportedStorage`:**
   - Standard `@supabase/supabase-js` defaults to `window.localStorage`, which crashes or returns `null` inside `ServiceWorkerGlobalScope` (`service-worker/sw.ts`).
   - Configure `createClient<Database>(url, anonKey, { auth: { storage: dexieAuthStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: true } })` backed by a Dexie table so UI and Service Worker share `access_token` and `refresh_token` seamlessly.
   - **Offline Session Rule:** When `!navigator.onLine`, never redirect to `/session-expired` even if the 1-hour JWT `exp` has elapsed; allow local Dexie reads/writes and refresh via `refresh_token` once online.
3. **Dexie Schema Preservation (`ProfileRow.airtableId` Alias & Cutover Reset):**
   - Keep `ProfileRow`, `LoadRow`, `OrderRow`, `DriverExpenseRow`, `TruckRow`, `TruckExpenseRow` field names intact (populating `profile.airtableId = session.user.id` UUID) so all 18 Vue pages continue working without template or computed-property rewrites.
   - Bump Dexie to `version(21)` to clear legacy `rec...` caches once on cutover and add internal sync metadata fields on `LoadRow` / `OrderRow` (`_stopsMeta`, `_locationId`, `_expenseTypeId`, `_detailId`) needed to translate flat UI writes back into normalized PostgreSQL rows.
4. **Scoped RLS + Atomic `handover_load_order_driver` RPC:**
   - Enforce least-privilege `TO authenticated` RLS policies using `app_metadata` claims (`get_jwt_user_trucking_hero_client_id()`, `has_any_role`) and ownership checks, paired with a `SECURITY DEFINER` RPC for driver handover.

### Architecture Diagram
```mermaid
graph TD
    subgraph PWA ["Client Device (PWA & Service Worker)"]
        UI[Vue Pages - Frozen UI]
        Dexie[(Dexie v21 IndexedDB)]
        Queue[(syncQueue Domain Ops)]
        Adapter[Client SDK UI-Frozen Adapter]
        AuthStore[Dexie Auth Storage]
        SW[service-worker/sw.ts]
    end

    subgraph Supabase ["Supabase Backend"]
        Edge[Edge Fn: check-and-send-magic-link]
        GoTrue[Supabase Auth + JWT Hook]
        PG[(PostgreSQL + Scoped Driver RLS)]
        RPC[RPCs: save_expense_transaction & handover_driver]
        Storage[(Private Buckets: load-order-documents & expense-documents)]
    end

    UI <-->|liveQuery & Local Writes| Dexie
    UI -->|Enqueue Mutations| Queue
    SW -->|Periodic Sync| Adapter
    Queue <--> Adapter
    Dexie <--> Adapter
    AuthStore <--> Adapter
    UI -->|Email Login| Edge
    Edge --> GoTrue
    GoTrue --> AuthStore
    Adapter <-->|PostgREST Joins & Updates| PG
    Adapter <-->|Transactional Writes| RPC
    Adapter <-->|Upload & Signed URLs| Storage
```

### Data Models / Contracts (to be specified in Section 4 of `MIGRATION_PLAN.md`)

#### 1. Bi-Directional Trip Status & Stop Sequence Mapper
Maps normalized `(trip_status.name, current_stop_sequence, load_order_stop[])` <-> legacy 27 `LOAD_STATES` expected by `useLoadStatus.ts`:
```ts
export interface StopMeta {
  id: string
  stopTypeCode: 'PICKUP' | 'DROPOFF' | 'SCALE'
  sequenceNumber: number // DB location_sequence_number
  ordinalIndex: number   // 1..3 for PICKUP, 1..5 for DROPOFF
  locationId: string
  isCompleted: boolean
}

// Inbound (Supabase -> Dexie LoadRow.multipleLoadsDriverUpdate):
// ('Driving', stop=PICKUP #1)       -> 'En route to Pickup 1'
// ('Busy loading', stop=PICKUP #2)  -> 'Busy loading  at Pickup 2' (preserves double space for UI freeze!)
// ('Done with pickups', *)          -> 'Done with all pickups'
// ('Waiting', stop=DROPOFF #1)      -> 'Waiting at  Drop off 1'
// ('Done with trip', *)             -> 'Done with loads trip'

// Outbound (Dexie LoadStatus -> Supabase load_order + load_order_stop):
// Parses target LoadStatus -> resolves trip_status_id, next current_stop_sequence,
// and marks completed PICKUP/DROPOFF load_order_stop rows is_completed = true.
```

#### 2. Normalized Sync Queue Action Contract
Replaces raw Airtable field names and `fld...` IDs in `SyncQueueRow.payload` while keeping UI forms unchanged:
```ts
export type DomainSyncOperation =
  | { op: 'LOAD_STATUS_UPDATE'; loadId: string; status: LoadStatus; weights?: Record<string, number>; podNumber?: string; docs?: { kind: 'load' | 'offload' | 'pod'; fileName: string; blob: Blob }[] }
  | { op: 'LOAD_QUEUE_UPDATE'; loadId: string; stopType: 'PICKUP' | 'DROPOFF'; queueNumber: number | null }
  | { op: 'LOAD_ADD_NOTE'; loadId: string; messageText: string }
  | { op: 'LOAD_DRIVER_HANDOVER'; loadId: string }
  | { op: 'FUEL_ORDER_COMPLETE'; orderId: string; odometerKm: number; litresPumped: number; amountInclVat?: number; expenseDate: string; photos: { odometer?: Blob; pump1?: Blob; pump2?: Blob; slip: Blob } }
  | { op: 'DRIVER_EXPENSE_CREATE'; localId: string; truckId: string; expenseTypeId: string; amountInclVat: number; paymentOption: string; expenseDate: string; slipBlob: Blob }
```

#### 3. Client SDK Adapter Interface (`SupabaseDriverAdapter`)
```ts
export interface DriverDataAdapter {
  // Auth
  requestMagicLink(email: string, redirectTo: string): Promise<void>
  verifyAuthCallback(): Promise<ProfileRow>

  // Pull Sync (Supabase -> Frozen Dexie Row Shapes)
  fetchProfile(): Promise<ProfileRow>
  fetchActiveTrucks(tenantId: string): Promise<TruckRow[]>
  fetchActiveDrivers(tenantId: string): Promise<UserRow[]>
  fetchLocationsAndFuelStations(tenantId: string): Promise<{ locations: LocationRow[]; refuelingLocations: RefuelingLocationRow[]; truckingHeroClients: TruckingHeroClientRow[] }>
  fetchMasterClients(tenantId: string): Promise<ClientRow[]>
  fetchDriverExpenseTypes(tenantId: string): Promise<TruckExpenseRow[]>
  fetchFuelOrders(tenantId: string): Promise<OrderRow[]>
  fetchAssignedLoads(tenantId: string, driverId: string): Promise<LoadRow[]>

  // Push Sync (SyncQueue -> Supabase Storage + RPCs / PostgREST)
  processOperation(item: SyncQueueRow): Promise<void>
}
```

### File Structure
- **Added in Stage 1:**
  - `.junie/plans/MIGRATION_PLAN.md` — Complete 6-section audit, mapping, RLS/Storage analysis, offline sync design, UI-frozen adapter specification, open questions, and confidence report.
- **Unchanged in Stage 1:**
  - All files in `trucking-hero-driver-pwa` outside `.junie/plans/MIGRATION_PLAN.md`.
  - All files in `trucking-hero-cntrl` (strictly read-only).

### Risks & Mitigations
- **Signed URL Expiry Offline:** Supabase Storage private buckets (`load-order-documents`, `expense-documents`) issue time-limited signed URLs (`createSignedUrl(path, 3600)`), which expire if a driver goes offline. *Mitigation:* Continue eager binary `Blob` pre-fetching during `syncLoads` for `truck_stop_order_doc_url` and `supplier_order_doc_url`, and store relative storage paths alongside cached blobs so fresh signed URLs can be generated whenever online.
- **Direct `db.syncQueue.add` Calls in 4 Vue Pages:** `add-note.vue`, `initiate-driver-change.vue`, `complete-order.vue`, and `expense-add.vue` currently write Airtable field names directly to `db.syncQueue.add` instead of calling a service method. *Mitigation:* Flag these 4 script blocks explicitly in Section 1 & Section 4 so Stage 2 either routes them through `useSync().enqueue(...)` or translates legacy payload keys inside `SupabaseDriverAdapter.processOperation` for 100% zero-touch Vue files.
- **VAT Rate & Odometer Lookups Offline:** `save_expense_transaction` requires `vat_rate_perc` and validates `get_truck_prior_max_odometer`. *Mitigation:* Sync active `vat_rate` (or compute at push time from `expense_type.vat_rate_type`) and populate `TruckRow.maxOdometerCurrentMonth` via `get_truck_prior_max_odometer` during `fetchActiveTrucks`.

# Delivery Steps

###   Step 1: Author Airtable API Inventory and Schema/RLS Mapping in MIGRATION_PLAN.md
`.junie/plans/MIGRATION_PLAN.md` is created with complete, code-verified **Section 1 (Airtable API Inventory)** and **Section 2 (Schema Mapping & Gaps)** without modifying any application files or `trucking-hero-cntrl`.

- Create `.junie/plans/MIGRATION_PLAN.md` and write **Section 1: Airtable API Inventory** covering `nuxt.config.ts`, `server/utils/{airtable,auth,jwt}.ts`, all 3 `/api/auth/*` routes, all 11 `/api/sync/*` routes, `stores/app.ts`, `utils/{db,sync-logic}.ts`, `composables/{useDb,useSync,useBootstrap,useLoadStatus}.ts`, `service-worker/sw.ts`, `middleware/auth.global.ts`, and all write/read Vue pages with exact request payloads, filter formulas, and response shapes.
- Write **Section 2: Schema Mapping & Gaps** mapping all 10 Airtable tables (`tbl...` / `fld...` from `../../../docs/architecture/hero_airtable_schema.json`) to normalized PostgreSQL tables, views, and RPCs in `migration-context/public_schema.sql` and `migration-context/database.types.ts`.
- Explicitly document missing tables/columns (`App Logs`, `Initial driver`, `Users` sync-log flags, static `Current load`), enum/type mismatches (27-state `LOAD_STATES` vs 7-state `trip_status` + `current_stop_sequence`, `payment_method_enum`, `expense_status_enum`, PostGIS `geography(Point,4326)` EWKB coordinates, `proof_of_delivery_number` varchar), `rec...` linked-array to UUID FK conversions, Airtable attachments to `load-order-documents` / `expense-documents` Storage buckets, and exact RLS/RPC gaps for the `driver` role.

###   Step 2: Document Offline Storage, Sync Queue, and Auth Impact in MIGRATION_PLAN.md
`.junie/plans/MIGRATION_PLAN.md` includes **Section 3 (Offline Storage & Sync Queue Impact)** detailing Dexie v21 migration, client-generated UUID handling, Storage blob queuing, and Supabase Auth JWT lifecycle across UI and Service Worker threads.

- Document local IndexedDB (`HeroDb`) schema evolution from v20 to v21, including clearing legacy `rec...`-keyed cache on cutover, preserving `profile.airtableId` compatibility alias mapped to `auth.users.id` (`uuid`) so UI active-load predicates remain untouched, and reconciling `driverExpenses` client-generated UUIDs with `save_expense_transaction`.
- Specify `syncQueue` refactoring from Airtable field names and `fld...` attachment IDs (`recordId.startsWith('rec')` and post-create PK rewriting) to structured domain operations (`UPDATE_TRIP_STATUS`, `UPDATE_QUEUE`, `ADD_LOAD_NOTE`, `HANDOVER_DRIVER`, `COMPLETE_FUEL_ORDER`, `CREATE_DRIVER_EXPENSE`, `UPLOAD_DOCUMENT`) backed by Supabase Storage paths (`{tenantId}/{folder}/{ts}_{name}`) and signed URL caching.
- Detail the transition from custom 90-day HS256 JWTs (`hero_token`) to `check-and-send-magic-link` Supabase Email OTP sessions using an IndexedDB-backed `SupportedStorage` adapter so both the main thread and `service-worker/sw.ts` share `access_token` / `refresh_token` rotation while preserving offline entry if tokens expire offline.

###   Step 3: Specify UI-Frozen Adapter Design, Open Questions, and Confidence Assessment
`.junie/plans/MIGRATION_PLAN.md` is finalized with **Section 4 (UI-Frozen Adapter Design)**, **Section 5 (Open Questions)**, and **Section 6 (Confidence in Success)**, and verified against all Stage 1 constraints.

- Write **Section 4: UI-Frozen Adapter Design** specifying the Client SDK Adapter architecture (`@supabase/supabase-js` inside client adapter modules invoked by `utils/sync-logic.ts`, retiring `/api/sync/*` BFF endpoints), Mermaid data-flow diagrams, TypeScript adapter interfaces, bi-directional state mappers (`(trip_status, current_stop_sequence, stops)` <-> 27 `LOAD_STATES`), PostGIS coordinate-to-Google-Maps mappers, and scoped RLS + `handover_load_order_driver` RPC specifications.
- Write **Section 5: Open Questions** capturing remaining product/schema decisions (remote telemetry replacement for `App Logs`, `save_expense_transaction` client-UUID idempotency vs server UUID return, historical `Initial driver` audit tracking, driver handover second-truck side effects, and `login.vue` / `verify.vue` minimal auth copy updates).
- Write **Section 6: Confidence in Success** providing a grounded difficulty breakdown, risk matrix, architectural trade-off comparison (UI-Frozen Adapter vs. Clean-Slate Redevelopment, noting the >3 pickup / >5 drop-off topology boundary and the 4-page domain queue cleanup), and high-confidence assessment for keeping UI components frozen, then verify via `git status` that only `.junie/plans/MIGRATION_PLAN.md` was created and zero files in `trucking-hero-cntrl` or application code were touched.