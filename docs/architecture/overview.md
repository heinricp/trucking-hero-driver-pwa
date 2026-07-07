# Architecture Overview: Trucking Hero PWA

## 1. Introduction
The Trucking Hero PWA is a modern, offline-first Progressive Web Application designed for truck drivers to manage their fuel expenses and view detailed load information. It replaces legacy manual processes with a robust, mobile-first solution that works reliably even in areas with poor or no internet connectivity.

## 2. High-Level Design (HLD)

### 2.1 System Architecture
The application follows a Backend-for-Frontend (BFF) pattern using Nuxt 4. The client-side interacts with a local IndexedDB for all operations, while a background process synchronizes data with the server-side BFF, which in turn communicates with the Airtable backend.

```mermaid
graph TD
    subgraph ClientDevice ["Client Device (PWA)"]
        UI[Vue 3 / Nuxt UI]
        Pinia[Pinia - UI State & Sync Suspension]
        Dexie[(Dexie.js / IndexedDB)]
        Sync[Sync Service / Composable]
        SW[Service Worker]
    end

    subgraph ServerBFF ["Server (Nuxt BFF)"]
        API[Server API Routes]
        Auth[Auth Middleware]
        AirtableClient[Airtable Proxy]
    end

    subgraph External ["External"]
        Airtable[(Airtable Base)]
    end

    UI <--> Pinia
    UI <--> Dexie
    Sync <--> Dexie
    Sync <--> API
    SW <--> Dexie
    SW <--> API
    UI <--> SW
    API <--> Auth
    Auth <--> AirtableClient
    AirtableClient <--> Airtable
```

### 2.2 Core Architectural Principles

#### 2.2.1 Offline-First Mandate
*   **Zero-Wait UI:** The UI never waits for the network. All reads are from Dexie.js, and all writes are committed to Dexie.js immediately.
*   **Sync Queue:** Writes are stored in a `sync_queue` table in IndexedDB and processed in the background.
*   **Aggressive Pre-fetching:** Essential documents (e.g., Supplier Order Docs) are downloaded to local storage as soon as they are assigned to the driver.

#### 2.2.2 Backend-for-Frontend (BFF)
*   **Security:** Airtable API keys never leave the server.
*   **Abstraction:** The client interacts with a clean API, while the server handles Airtable-specific logic, pagination, and file uploads.
*   **Filtering:** The BFF ensures that users only ever see data belonging to their respective "Trucking Hero Client" ID.

#### 2.2.3 Image Handling & Compression
*   **Client-side Compression:** Images (Odometer, Pump, Slip photos) are compressed client-side (max 1024px, 0.8 quality JPEG) before being stored.
*   **Dual Storage Strategy:**
    *   **Sync Queue:** Blobs are added to the `syncQueue` for immediate background upload.
    *   **Historical Record:** Blobs are also saved directly into the `orders` or `driverExpenses` table.
    *   **Remote URL Fallback:** During sync, all attachment URLs from Airtable are retrieved and stored.
*   **Local-First Priority:** The UI (e.g., `fuel-order.vue`) always prioritizes local blobs for instant viewing. Remote URLs are used as a fallback if blobs are missing.
*   **Multi-Photo Support:** All photo fields (Odometer, Pump, Slip) support multiple attachments. These are displayed in a horizontal scrolling gallery if more than one exists.
*   **Source Badging:** Photos are explicitly labeled as "Local" (📱) or "Central" (☁️) to inform the user of the data source.
*   **Secure Upload:** The PWA uploads images to the Nuxt BFF, which acts as a secure proxy to relay binary data to the Airtable Content API, protecting sensitive keys.

### 2.3 Data Flow & Synchronization

#### 2.3.1 Write Flow (e.g., Save Expense or Driver Note)
1. User submits the form (e.g., Expense form or Add Note form).
2. Data is validated. For expenses, blobs are generated from the photos.
3. The record is saved to the local `orders`, `driverExpenses`, or `loads` table in Dexie.
4. For new records (ad-hoc expenses), a 'create' task is added to `syncQueue`. For existing records (fuel or loads), an 'update' task is added.
5. Separate 'update' tasks for each photo are added to the `syncQueue`.
6. The `Sync Service` detects the new tasks.
7. Tasks are sent to the Nuxt BFF. If it was a 'create', the local record's ID is updated to the newly assigned Airtable ID, and subsequent image tasks in the queue are also updated with this ID.
8. The local record is marked as `synced`.

#### 2.3.2 Read & Background Sync Flow

The following diagram illustrates the data synchronization and merging logic, highlighting the "Local-First" approach for photos.

```mermaid
sequenceDiagram
    participant UI as UI (fuel-order.vue)
    participant DB as IndexedDB (Dexie)
    participant BFF as Nuxt BFF
    participant AT as Airtable

    Note over UI, AT: Background Sync Cycle
    BFF->>AT: Fetch latest orders
    AT-->>BFF: Orders data + Photo URLs
    BFF->>UI: Sync update payload
    UI->>DB: Get local record
    DB-->>UI: Local record (with blobs)
    Note over UI: Merge: Remote URLs added,<br/>Local blobs preserved
    UI->>DB: Update enriched record
    
    Note over UI, AT: UI Rendering (Local-First)
    UI->>DB: Query order
    DB-->>UI: Record (blobs + remote URLs)
    alt Local Blobs exist
        UI->>UI: Show Local Blobs (Badge: Local)
    else Blobs missing AND Remote URLs exist
        UI->>UI: Show Remote URLs (Badge: Central)
    else No photos
        UI->>UI: Show "No photo available"
    end
```

1. The app performs an initial sync on launch to populate Dexie.
2. UI components use `liveQuery` from Dexie to reactively update when local data changes.
### 3.3. Airtable Rate Limiting & Backend Resilience
To ensure application stability in a distributed environment, the backend implements the following resilience mechanisms:
- **Observability:** Airtable API requests are instrumented to log rate-limit headers (`X-Airtable-Rate-Limit`) and detect 429 (Too Many Requests) errors immediately in Google Cloud Logging.
- **Exponential Backoff:** If a 429 response is received, the backend implements an exponential backoff strategy for retries to gracefully recover without overwhelming the Airtable API.
- **Centralized Throttling (Future):** Centralized rate-limiting using `rate-limiter-flexible` and Redis is planned to enforce the global 5 RPS limit across all horizontally scaled Cloud Run BFF instances.
3. Background sync runs every 10 minutes (while app is in foreground) to fetch updates via `useSync`.
4. **Data Merging:** When syncing orders, remote data is merged with local records. Crucially, local photo blobs are preserved during this process to ensure they remain available offline.
5. **Opportunistic Sync:** A sync is automatically triggered when the user navigates between pages or when the app becomes visible, provided the last successful sync occurred more than 10 minutes ago.
6. **App Audit & Sync Logging:** Critical system logs are selectively synchronized to Airtable based on per-user configuration (Sync Logs/Level).
7. **Proactive Token Refresh:** Within the `syncLoads` process, the application checks if the current JWT token is older than 80 days. If online, it proactively refreshes the token with the BFF (`POST /api/auth/refresh`) to prevent session expiration after 90 days.
   - **Active Status Check:** During refresh, the BFF verifies the user's `Active user status` in Airtable.
   - **Inactive Account Handling:** If the user is no longer "Active", the BFF returns a `403 Forbidden` error. The client will attempt one final sync of any pending local data (using the existing, still-valid token) before redirecting the user to the session expired page.
   - **Data Retention:** Local data (Dexie/IndexedDB) is **not** cleared when a session expires or an account is deactivated. The sync queue is preserved so that pending data can be synced once the user is re-authenticated or their access is restored.
6. **Service Worker Background Sync:** A custom Service Worker (`sw.ts`) handles synchronization when the app is minimized or closed:
   - **`periodicsync`:** Supported browsers (Android/Chrome) trigger this event, allowing the SW to run the sync logic in the background.
   - **`postMessage`:** The UI can communicate with the SW to trigger manual or immediate sync tasks.
6. The sync logic is decoupled into a shared module (`utils/sync-logic.ts`) used by both the UI thread and the Service Worker thread.

#### 2.3.3 Error & Conflict Handling
... (existing logic) ...

#### 2.3.4 Sync Triggers & Strategy
The following diagram illustrates the various events that can trigger a data synchronization:

```mermaid
graph TD
    subgraph AppForeground ["Main Thread (App Foreground)"]
        Init[App Initialization] --> Trigger
        Interval[10m Interval Timer] --> Trigger
        Visibility[Visibility Change: Visible] --> Condition{Last Sync more than 10m?}
        Navigation[Page Navigation] --> Condition
        Condition -- Yes --> Trigger
        Condition -- No --> Idle[Idle]
    end

    subgraph ServiceWorker ["Service Worker (Background)"]
        PeriodicSync[Periodic Sync Event] --> SWTrigger[Trigger Sync in SW]
        Online[Network Online Event] --> SWTrigger
    end

    Trigger[Initiate Sync] --> SyncProcess[syncLoads()]
    SWTrigger --> SyncProcess
```

#### 2.3.5 Housekeeping, Deletion & Reconciliation
To prevent the local database from growing indefinitely and to ensure data consistency with the Airtable source of truth, a multi-step process runs during each sync cycle:

- **Explicit Deletions:** The sync API now includes records marked as `Deleted` in Airtable. If an incoming record has `deleted: true`, it is immediately removed from the local Dexie table.
- **Reconciliation for Open Orders:** The application identifies local orders with `status: 'pending'` (Open orders) that are absent from the remote sync response. Since the API always returns all relevant Open orders, their absence indicates they were hard-deleted, reassigned, or filled elsewhere. These "ghost" records are automatically removed locally.
- **Log Cleanup:** The `logs` table is capped at the **100 most recent entries**. Housekeeping prioritizes keeping any logs marked for sync (`sync: 1`) that have not yet been uploaded (`synced: 0`), even if they fall outside the 100-limit.
- **Old Record Cleanup:** Synced or orphaned `orders` records older than **15 days** (based on `updatedAt`) are removed.

```mermaid
graph TD
    A[Sync Logic Started] --> B{Process Remote Orders}
    B -- order.deleted == true --> C[Delete Local Record]
    B -- order.deleted == false --> D[Upsert Local Record]
    D --> E{Reconciliation}
    E --> F[Identify Local 'pending' Orders]
    F --> G{Is Order in Remote Response?}
    G -- No --> H[Delete Local Record]
    G -- Yes --> I[Keep Record]
    H --> J[Housekeeping]
    I --> J
    C --> E
    J --> K[Cleanup Logs > 100]
    K --> L[Cleanup Orders > 15 days]
    L --> M[Sync Finished]
```

#### 2.3.6 Proactive Token Refresh & Graceful Exit
The "Security Guard" mechanism ensures that users are not locked out while working offline and that business data is preserved if an account is deactivated.

```mermaid
sequenceDiagram
    participant PWA as PWA (Dexie/Sync Service)
    participant BFF as Nuxt BFF
    participant AT as Airtable
    
    PWA->>PWA: syncLoads() triggered
    PWA->>PWA: check syncQueue for pending data
    alt Has Pending Data
        PWA->>BFF: POST /api/sync/expenses (with current token)
        BFF-->>PWA: 200 OK (Data Synced)
    end
    
    PWA->>PWA: Check token age (is more than 80 days?)
    alt Token Age more than 80 Days
        PWA->>BFF: POST /api/auth/refresh (with current token)
        BFF->>AT: Check "Active user status"
        alt Status is "Active"
            AT-->>BFF: User is Active
            BFF-->>PWA: 200 OK (New 90-day Token)
            PWA->>PWA: Update token in LocalStorage & Dexie
        else Status is NOT "Active"
            AT-->>BFF: User is Inactive
            BFF-->>PWA: 403 Forbidden (Account Inactive)
            PWA->>PWA: Suspend Sync & Redirect to /session-expired
            Note over PWA: syncQueue is preserved for future restoration
        end
    end

#### 2.3.7 Truck Selection Logic (Context-Aware UI)
The truck selection process (`select-truck.vue`) is optimized to reduce friction by presenting only the most relevant vehicle based on the driver's current workload.

```mermaid
graph TD
    Start[Driver opens Select Truck] --> CheckLoad{Active Load assigned?}
    CheckLoad -- Yes --> ShowAssigned[Show ONLY 'Your Current Load’s Truck']
    ShowAssigned --> FilterAssigned{Search matches assigned?}
    FilterAssigned -- Yes --> DisplayAssigned[Display Truck Card]
    FilterAssigned -- No --> NoFound[Display 'No trucks found']
    
    CheckLoad -- No --> ShowAll[Show ONLY 'All Trucks' block]
    ShowAll --> FilterAll[Filter all available trucks by search query]
    FilterAll --> Results{Any matches?}
    Results -- Yes --> DisplayList[Display matching trucks]
    Results -- No --> NoFound
```

- **Load-Dependent Blocks:** If a driver has an active load (synced to the `loads` table), they are restricted to selecting the truck associated with that load. This prevents accidental data entry against incorrect vehicles.
- **Fallback to Full Fleet:** If no load is active, the driver can search and select from all trucks available in the `trucks` table.
- **Reactive Filtering:** Both scenarios support real-time searching by truck name or registration number.
- **Source Badging:** Photos are explicitly labeled as "Local" (📱) or "Central" (☁️) to inform the user of the data source.

#### 2.3.8 Driver Change Sync Process
The driver change process uses a dedicated status interceptor page to manage the two-phase synchronization required for Airtable backend automations to complete.

```mermaid
sequenceDiagram
    participant Driver as Driver (PWA)
    participant SyncStatus as Sync Status Page
    participant DB as IndexedDB (Dexie)
    participant BFF as Nuxt BFF
    participant AT as Airtable
    
    Driver->>Driver: Initiate Driver Change
    Driver->>DB: Atomic Transaction: Swap IDs & Set 'pending'
    Driver->>SyncStatus: Route to /driver-change/driver-change-sync
    
    Note over SyncStatus: Phase 1: Push Changes
    SyncStatus->>BFF: processSyncQueue()
    BFF->>AT: Update LoadsOrders (PATCH)
    AT-->>BFF: 200 OK
    
    Note over SyncStatus: Phase 2: Fetch Results
    SyncStatus->>SyncStatus: Wait for AT automation (3s)
    SyncStatus->>BFF: syncLoads(force)
    BFF->>AT: Get LoadsOrders (GET)
    AT-->>BFF: Loads data (mutated by automation)
    BFF->>DB: Update local loads
    
    SyncStatus->>Driver: Redirect to Home (/)
```

### 2.4 Authentication Flow (Magic Link)
1. **Request:** User enters email -> BFF validates user existence -> BFF generates token/expiry -> Airtable stores token.
2. **Delivery:** Airtable Automation sends email with link: `https://domain/auth/verify?token=XYZ`.
3. **Verification:** User clicks link -> PWA sends token to BFF -> BFF validates (token matches & not expired) -> BFF returns long-lived JWT (90 days).
4. **Session:** The JWT is stored locally to allow offline access. If the token expires while offline, the user can continue working.
5. **Re-authentication:** If the token expires while online (401 error) or the account is deactivated (403 error during refresh), the user is redirected to a session expiration page. Upon successful re-authentication (once access is restored), the user's session is resumed, and all pending local data in the sync queue is pushed to the server.
6. **Standard Logout:** A manual logout clears all local data (`db.clear()`), resets the JWT, and redirects to `/login`.

### 2.5 Local Database Schema (IndexedDB)

The application uses **Dexie.js** to manage IndexedDB. All data displayed in the UI is queried from these local tables to ensure offline-first functionality.

#### 2.5.1 Tables and Indexes

| Table | Primary Key | Indexes | Description |
| :--- | :--- | :--- | :--- |
| `profile` | `id` | - | Stores current user profile and session metadata. |
| `orders` | `id` | `updatedAt`, `status`, `truckId` | Fuel expense orders. |
| `driverExpenses` | `id` | `updatedAt`, `status`, `truckId`, `expenseId` | Ad-hoc expenses captured by the driver. |
| `loads` | `id` | `truckId`, `updatedAt`, `status` | Current and historical load information. |
| `clients` | `id` | `name`, `updatedAt` | Lookup table for clients. |
| `locations` | `id` | `name`, `updatedAt` | Lookup table for location names. |
| `trucks` | `id` | `reg`, `name`, `updatedAt` | List of available trucks. |
| `users` | `id` | `name`, `updatedAt` | Lookup table for drivers/users. |
| `truckExpenses` | `id` | `expenseType`, `activeStatus`, `updatedAt` | Lookup for available ad-hoc expense types. |
| `refuelingLocations` | `id` | `shortName`, `updatedAt` | List of authorized refueling stations. |
| `truckingHeroClients` | `id` | `name`, `updatedAt` | Organization/Client details. |
| `syncQueue` | `++id` | `status`, `table`, `ts` | Background synchronization tasks. |
| `logs` | `++id` | `ts, sync, synced` | Local system and sync logs. |

#### 2.5.2 Data Models (Key Entities)

**Profile (`ProfileRow`)**
Stores the logged-in user's context. `id` is always set to `'me'`.
- `airtableId`: Technical Record ID for the user from the Users Airtable.
- `truckingHeroClientId`: Used for data filtering.
- `lastSync`: Timestamp of the last successful full synchronization.
- `authToken`: Mirror of the JWT for Service Worker access.
- `syncLogs`: Per-user control for log synchronization ('Yes'/'No').
- `minSyncLogLevel`: Minimum level required for remote logging ('Debug'/'Info'/'Warning'/'Error').

**System Log (`LogRow`)**
Represents a local event or error.
- `level`: debug, info, warn, error.
- `message`: The log description.
- `ts`: Unix timestamp (ms).
- `sync`: Flag (1/0) indicating if this log should be sent to Airtable.
- `synced`: Flag (1/0) indicating if the log has been successfully uploaded.
- `context`: Optional JSON string containing additional metadata.

**Fuel Order (`OrderRow`)**
Represents a fuel expense record. 
- `status`: Tracks the lifecycle of the record (`pending`, `busy`, `completed`, `synced`, `failed`, `orphaned`).
- `deleted`: Boolean flag indicating if the record has been marked as deleted in Airtable.
- `supplierOrderDocBlob`: Stores the PDF document as a binary blob for offline access.
- `odometerPhotoBlob`, `pumpPhoto1Blob`, `pumpPhoto2Blob`, `slipPhotoBlob`: Stores captured photos as binary blobs for offline viewing.
- `odometerPhotoUrls`, `pumpPhotoUrls`, `slipPhotoUrls`: Array of remote URLs synced from Airtable for each photo field.
- `truckId` & `truckName`: Technical and display identifiers for the vehicle.
- `hasPredefinedRate`: Boolean indicating if the refueling location has a fixed price, affecting whether `amountRand` is required.

**Load (`LoadRow`)**
Stores information about assigned loads.
- `pickupLocation1` & `dropOffLocation1`: These fields store the technical ID from Airtable, but are enriched with display names from the `locations` table during sync.
- `noteDriverToManager`: A field for the driver to capture notes for management, synced back to Airtable.
- `driverId`, `driverTakingOverId`, `initialDriverId`: Technical IDs for driver handover.
- `driverName`, `driverTakingOverName`, `initialDriverName`: Enriched display names for drivers.
- `status`: Local synchronization state (`pending`, `synced`, `failed`).
- **Detailed Information:** Includes alternative routes, multiple pickup/drop-off locations, dates, times, and GIS coordinates for map integration.

**Truck (`TruckRow`)**
Stores vehicle details and validation parameters.
- `maxRangePerTankKm`: The maximum distance (in Km) a truck can typically travel on a full tank.
- `fuelTankCapacityL`: The capacity of the fuel tank in liters.
- `maxOdometerCurrentMonth`: The highest recorded odometer reading for the current month.
- **Validation Usage:** These fields are used in `complete-order.vue` to prevent erroneous data entry.

**Sync Queue (`SyncQueueRow`)**
The backbone of the offline-first write strategy.
- `payload`: Contains the changed fields to be sent to the BFF. For images, this includes the blob, filename, and target field ID.
- `retries`: Number of failed sync attempts (max 5).

## 3. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Nuxt `^4.2.2` (Vue `^3.5.25`) |
| **Styling** | Tailwind CSS |
| **State Management** | Pinia |
| **Local Storage** | Dexie `^4.2.1` (IndexedDB) |
| **PWA Support** | @vite-pwa/nuxt `^1.1.0` (Strategy: `injectManifest`) |
| **Utilities** | @vueuse/nuxt `^14.1.0` |
| **Runtime** | Node.js / Docker |
| **Database** | Airtable (Web API & Content API) |

## 4. Directory Structure
```
root/
├─ app.vue
├─ nuxt.config.ts
├─ tsconfig.json
├─ assets/                     # Global styles and static assets
├─ components/                 # Reusable UI components
├─ composables/                # Vue-specific business logic (useAuth, useDb wrapper)
├─ pages/                      # File-based routing (Application views)
├─ server/
│  ├─ api/                     # BFF API Routes
│  └─ utils/                   # Server-side helpers (Airtable client)
├─ service-worker/             # Custom Service Worker source (`sw.ts`)
├─ stores/                     # Pinia state stores
├─ utils/                      # Shared business logic (Sync logic, Dexie db definition)
├─ public/                     # Static assets (icons, manifest)
└─ docs/                       # Project documentation
   └─ architecture/            # Project architecture documentation
```
