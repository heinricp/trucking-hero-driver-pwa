# Architecture Overview: Trucking Hero Driver PWA

## 1. Introduction
The **Trucking Hero Driver PWA** is a high-performance, offline-first Progressive Web Application (PWA) built specifically for commercial freight drivers. It enables drivers to navigate dynamic multi-stop load orders, record fuel orders and ad-hoc driver expenses, capture and compress documents (load orders, weighbridge slips, proof of delivery, expense receipts), execute driver handovers, and export local diagnostics—all with zero latency and 100% offline operational resilience.

## 2. High-Level Design (HLD)

### 2.1 System Architecture
The application implements a **Supabase Clean Core** client-first architecture. The client interacts directly and exclusively with local IndexedDB (`TruckingHeroDriverDb` via Dexie.js) for all UI reads and writes. A background `SyncService` coordinates bi-directional synchronization directly with Supabase PostgreSQL and Supabase Storage without an intermediary server-side BFF.

```mermaid
graph TD
    subgraph ClientDevice ["Client Device (PWA)"]
        UI[Vue 3.5 Views & Components]
        Store[Pinia Ephemeral Store]
        Dexie[(Dexie.js IndexedDB - TruckingHeroDriverDb)]
        Sync[SyncService / useSync]
        Storage[StorageService / document_blobs]
        AuthStorage[dexieAuthStorage Adapter]
        SW[Service Worker - injectManifest]
    end

    subgraph SupabaseBackend ["Supabase Cloud Services"]
        Auth[Supabase Auth / GoTrue]
        Postgres[(PostgreSQL Database)]
        Buckets[Supabase Storage Buckets]
        RPC[Stored Procedures / RPCs]
    end

    UI <--> Store
    UI <--> Dexie
    Dexie <--> Sync
    Dexie <--> Storage
    AuthStorage <--> Dexie
    AuthStorage <--> Auth
    Sync <--> Postgres
    Sync <--> RPC
    Storage <--> Buckets
    SW <--> Dexie
```

### 2.2 Core Architectural Principles

#### 2.2.1 The "Offline-First" Mandate
* **Zero-Wait UI:** Once past initial authentication, the UI never blocks on network I/O. All reads are fulfilled from Dexie.js, and all user mutations commit immediately to local IndexedDB tables in atomic transactions.
* **Domain Sync Queue & Serialization:** User mutations generate atomic operational payloads committed to the `sync_queue` table in Dexie.js. The `SyncService` processes these items FIFO when online, protected by a single-flight promise mutex to guarantee push operations complete before pull sync snapshots run.
* **Persistent Document Cache & Remote Linkage:** Document blobs (slips, weighbridge tickets, delivery notes) are saved locally in the `document_blobs` table before asynchronous upload to Supabase Storage. Upon sync, storage paths are persisted directly to `load_order` (`load_doc_url`, `offload_doc_url`, `proof_of_delivery_doc_url`) to ensure complete synchronization with central dispatch.
* **Self-Healing Active Stop Resolution & Trip Event Logging:** `useTripProgression` resolves active operational stops deterministically by sorting stops by sequence and prioritizing uncompleted stops at the current sequence. Status changes, pickup summaries, and drop-off summaries are recorded locally in `db.load_events` for full visibility in the Recent History view.
* **Deterministic Next Load Succession:** Completing the final drop-off phase marks the current load as completed and immediately promotes the next active driver-assigned load in Dexie, ensuring seamless multi-load handover.

#### 2.2.2 Clean Core Architecture & Database Operations
* **Direct Database Connectivity:** Client queries use `@supabase/supabase-js` authorized via Row Level Security (RLS) and custom stored procedures (`save_expense_transaction`, `handover_load_order_driver`).
* **Multi-Tenant Isolation:** All data access is strictly segregated by `trucking_hero_client_id`.
* **Idempotent Transactions:** Expense creations and fuel order completions generate client-side UUIDs for headers and line items, guaranteeing idempotent execution on network retries.

#### 2.2.3 Client-Side Image Handling & Optimization
* **Client-Side Compression:** Images captured via `<input type="file" capture>` or camera APIs are compressed client-side (max 1024px width/height, 0.8 quality JPEG) before persisting to IndexedDB.
* **Local-First Rendering:** Views prioritize local Blob URLs stored in IndexedDB. Remote Supabase Storage URLs serve as fallback references when records sync across devices.

---

## 3. Data Flow & Synchronization

### 3.1 Write Flow (Mutations & Sync Queue)
```mermaid
sequenceDiagram
    autonumber
    participant UI as Vue 3.5 UI Component
    participant DB as IndexedDB (Dexie)
    participant Sync as SyncService
    participant Storage as Supabase Storage
    participant DBServer as Supabase Postgres

    UI->>DB: Save local domain record (status: pending)
    UI->>DB: Save document blob in document_blobs
    UI->>DB: Enqueue operation in sync_queue
    UI-->>UI: Instantly confirm action to driver
    
    rect rgb(240, 248, 255)
        Note over Sync, DBServer: Asynchronous Background Sync
        Sync->>DB: Read pending queue items (FIFO)
        Sync->>Storage: Upload pending document blobs
        Storage-->>Sync: Return public / signed storage paths
        Sync->>DBServer: Execute RPC (e.g., save_expense_transaction)
        DBServer-->>Sync: Transaction success
        Sync->>DB: Mark local record as 'synced'
        Sync->>DB: Delete processed sync_queue item
    end
```

### 3.2 Read & Reference Pull Flow
The synchronization cycle operates in two distinct waves:
1. **Wave 1 (Reference Lookups):** Fetches global and tenant reference tables (`trip_status`, `trip_stop_type`, `vat_rate`, `truck`, `drivers`, `location`, `location_fuel_price`, `master_client`, `commodity`, `expense_type`, `expense_type_truck`).
2. **Wave 2 (Operational Records):** Fetches assigned loads and recent expenses for the current driver and reconciles them atomically inside a single Dexie transaction:
   - **Load Orders:** All active trips (regardless of age) plus completed trips (`Done with trip`) updated within the last 30 days. Stale local synced loads no longer returned are pruned along with their child records.
   - **Load Stops, Drivers & Messages:** Atomically purges replaced/obsolete local `load_order_stop`, `load_order_driver` (preserving takeover drivers), and `load_order_message` rows for synced loads before writing fresh server rows, eliminating duplicate sequences after dispatcher edits.
   - **Expenses:** Open fuel orders plus recent 15-day driver expenses, automatically pruning stale non-driver records while preserving local in-progress fuel order drafts (`is_draft: true`) and queued mutations.

---

## 4. Trip Progression & Queue Gate

### 4.1 Multi-Stop State Machine
The `useTripProgression` composable manages dynamic multi-stop loads with arbitrary combinations of `PICKUP`, `DROPOFF`, and interleaved `SCALE` waypoints.

```mermaid
stateDiagram-v2
    [*] --> TripNotStarted: Assigned Load
    TripNotStarted --> DrivingPickup: Start Trip
    DrivingPickup --> WaitingPickup: Arrive at Stop
    
    state "Queue Gate Check" as QueueGate
    WaitingPickup --> QueueGate
    QueueGate --> WaitingPickup: queue_order_number !== 1 (QueueUpdateModal)
    QueueGate --> BusyLoading: queue_order_number === 1 (Unlocked)
    
    BusyLoading --> DrivingNextPickup: More Pickups (advanceStep)
    DrivingNextPickup --> WaitingPickup: Next Pickup Stop
    
    BusyLoading --> DoneWithPickups: Final Pickup Complete (completePickupPhase)
    DoneWithPickups --> DrivingDropoff: Proceed to Dropoffs
    
    DrivingDropoff --> WaitingDropoff: Arrive at Dropoff
    WaitingDropoff --> BusyOffloading: queue_order_number === 1
    BusyOffloading --> DrivingNextDropoff: More Dropoffs
    DrivingNextDropoff --> WaitingDropoff: Next Dropoff Stop
    
    BusyOffloading --> DoneWithTrip: Final Dropoff Complete (completeDropoffPhase)
    DoneWithTrip --> [*]
```

### 4.2 Interleaved SCALE Waypoints
* Stops with `stop_type_code = 'SCALE'` are rendered as reminder banners on `HomeView` whenever they lie between the last completed operational stop and the current operational destination.
* `LoadDetailsView` renders all stops in exact sequence number order (`location_sequence_number`), displaying sequence badges, maps links, and completion checkmarks.

### 4.3 Fuel Expense Completion & Read-Only History Flow
The **Add Fuel Expense** journey bypasses truck selection when the driver's active load already has an assigned `truck_id`, routing `HomeView` directly to `TruckOrdersView` (`/fuel-expense/truck-orders?truckId=...`). When no active load truck is assigned (or when the driver taps the **Truck** button in `TruckOrdersView`), the flow uses `SelectTruckView` (`/fuel-expense/select-truck`). From `TruckOrdersView`, drivers route directly to `CompleteOrderView`, matching the legacy PWA flow. `FuelOrderView` (`/fuel-expense/fuel-order`) is strictly a read-only **Order History View** accessed from `HistoryView` (`/history/history-view`).

```mermaid
flowchart LR
    Home[HomeView] -->|Active load has truck_id| TruckOrders[TruckOrdersView]
    Home -->|No active load truck| SelectTruck[SelectTruckView]
    SelectTruck --> TruckOrders
    TruckOrders -.->|Truck button| SelectTruck
    TruckOrders -->|Update Order| CompleteOrder[CompleteOrderView]
    CompleteOrder -->|Save Progress| DraftDB[(Dexie Drafts & Blobs)]
    DraftDB -.->|Draft Badge & Prefill| TruckOrders
    DraftDB -.->|Prefill on Mount| CompleteOrder
    CompleteOrder -->|Submit Order| SyncQueue[(useSync -> Dexie + sync_queue)]
    SyncQueue --> Home

    Home --> History[HistoryView]
    History -->|View Fuel Order| FuelOrder[FuelOrderView - Read-Only]
    FuelOrder -->|History| History
```

---

## 5. Security & Offline Diagnostics

### 5.1 Offline Authentication & Session Resilience
* **Dexie-Backed Session Storage & Single-Thread Token Refresh:** Supabase auth tokens are persisted in `db.auth_sessions` via `dexieAuthStorage` so both the main UI thread and Service Worker can read active tokens. `autoRefreshToken` is enabled only in the main UI context (`typeof window !== 'undefined'`) to prevent concurrent single-use refresh token rotation races with `src/workers/sw.ts`.
* **Offline Token Expiry Bypass:** When `navigator.onLine === false`, expired JWTs do not redirect to login or `/session-expired`, allowing drivers to continue entering data without interruption.
* **Session-Expired Recovery Without Redirect Loops:** When an online navigation hits a terminal `400`/`401` auth error and routes to `/session-expired`, clicking **Log In** invokes `authService.clearLocalAuthSession()` (clearing `db.auth_sessions` via local sign-out while preserving `db.user_profile` and pending `db.sync_queue` items) and replaces the route with `/login?reauth=1`. The router's `guestOnly` guard also validates active online sessions via `supabase.auth.getSession()` before redirecting `/login` -> `/`, preventing expired sessions from looping back to `/session-expired`.
* **Cross-User Device Handover:** When a new driver logs into a shared device, all local operational domain tables (`load_orders`, `load_order_stops`, `load_order_drivers`, `load_order_messages`, `load_events`, `expenses`, `document_blobs`, `sync_queue`) are cleared automatically to maintain strict tenant and driver data isolation.

### 5.2 Diagnostics & Log Export
* The `diagnosticsService` collects app state, sync queue summaries, recent failure details, and the last 1,000 application log records from `db.app_logs`.
* **Zero-Leak Guarantee:** All exported diagnostics bundles pass through regex redaction, stripping JWT access tokens, refresh tokens, passwords, and sensitive keys prior to sharing or download.
