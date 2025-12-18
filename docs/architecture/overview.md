# Architecture Overview: Trucking Hero PWA

## 1. Introduction
The Trucking Hero PWA is a modern, offline-first Progressive Web Application designed for truck drivers to manage their fuel expenses and view load information. It replaces legacy manual processes with a robust, mobile-first solution that works reliably even in areas with poor or no internet connectivity.

## 2. High-Level Design (HLD)

### 2.1 System Architecture
The application follows a Backend-for-Frontend (BFF) pattern using Nuxt 4. The client-side interacts with a local IndexedDB for all operations, while a background process synchronizes data with the server-side BFF, which in turn communicates with the Airtable backend.

```mermaid
graph TD
    subgraph "Client Device (PWA)"
        UI[Vue 3 / Nuxt UI]
        Pinia[Pinia - UI State]
        Dexie[(Dexie.js / IndexedDB)]
        Sync[Sync Service]
    end

    subgraph "Server (Nuxt BFF)"
        API[Server API Routes]
        Auth[Auth Middleware]
        AirtableClient[Airtable Proxy]
    end

    subgraph "External"
        Airtable[(Airtable Base)]
    end

    UI <--> Pinia
    UI <--> Dexie
    Sync <--> Dexie
    Sync <--> API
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
*   **Abstraction:** The client interacts with a clean API, while the server handles Airtable-specific logic, pagination, and file uploads to the Content API.
*   **Filtering:** The BFF ensures that users only ever see data belonging to their respective "Trucking Hero Client" ID.

### 2.3 Data Flow & Synchronization

#### 2.3.1 Write Flow (e.g., Save Fuel Expense)
1. User submits the form.
2. Data is validated and saved to the local `fuel_expenses` table in Dexie.
3. A task is added to the `sync_queue`.
4. The `Sync Service` detects the new task (or waits for connectivity).
5. The task is sent to the Nuxt BFF.
6. The BFF updates Airtable and returns success.
7. The local record is marked as `Synced`.

#### 2.3.2 Read Flow
1. The app performs an initial sync on launch to populate Dexie.
2. UI components use `liveQuery` from Dexie to reactively update when local data changes (either from user action or background sync).

### 2.4 Authentication Flow (Magic Link)
1. **Request:** User enters email -> BFF validates -> Airtable generates token.
2. **Delivery:** Airtable Automation sends email with link: `https://domain/auth/verify?token=XYZ`.
3. **Verification:** User clicks link -> PWA sends token to BFF -> BFF validates and returns a long-lived JWT.
4. **Session:** The JWT is stored locally to allow offline access.

## 3. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Nuxt 4 (Vue 3) |
| **Styling** | Tailwind CSS |
| **State Management** | Pinia |
| **Local Storage** | Dexie.js (IndexedDB) |
| **PWA Support** | @vite-pwa/nuxt |
| **Runtime** | Node.js / Docker |
| **Database** | Airtable |

## 4. Directory Structure
*   `assets/`: Global styles and static assets.
*   `components/`: Reusable Vue components.
*   `composables/`: Shared logic (e.g., `useSync`, `useAuth`, `useDexie`).
*   `pages/`: Application routes and views.
*   `server/`: BFF logic (API routes and server utilities).
*   `utils/`: Client-side helper functions.
*   `docs/`: Project documentation (Architecture, Specifications).
