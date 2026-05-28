# Trucking Hero - PWA Specification

**Version: 3.3**

**Date: 2026-03-20**

## 1. Introduction

### 1.1. Project Overview
The "Trucking Hero" project is a Progressive Web Application (PWA) designed to replace a subset of functionality from a legacy Softr application. Its primary goal is to provide drivers with a modern, reliable, and "offline-first" mobile application for completing key tasks, starting with the Fuel Expense workflow.

### 1.2. Key Objectives
- **Offline-First:** The PWA must be fully functional offline. Data, including images and PDF documents, is stored locally and synced in the background.
- **Modern UI/UX:** The application features a modern, intuitive, and visually appealing user interface.
- **Performance:** The app is designed to be fast and responsive, even on devices with slow or intermittent internet connections.
- **Backend Reusability:** The existing Airtable base serves as the backend database.
- **Authentication Independence:** The app uses a custom "Magic Link" (Passwordless) authentication flow, removing dependencies on third-party portals.

### 1.3. Out of Scope (for MVP)
- Ad-hoc Expense Creation
- Non-fuel related expenses
- Load Management (beyond viewing assigned loads)

---

## 2. System Architecture

### 2.1. Technology Stack
- **Framework:** Nuxt 4 (Vue 3)
- **Architecture:** Backend-for-Frontend (BFF) using Nuxt Server Routes (`/server/api/...`).
- **Backend:** Airtable (Business Account)
- **Authentication:** Custom Magic Link (Passwordless) via Airtable Automation.
- **Local Storage:** IndexedDB (via Dexie.js) for offline data storage.
- **Deployment:** Docker Container.

---

## 3. Authentication & Session Management

### 3.1. Overview
The app uses a passwordless login system. The user enters their email, receives a time-sensitive link, and clicks it to authenticate and establish a long-lived session.

### 3.2. Schema Requirements (Airtable `Users` Table)
- `Magic auth token` (Single Line Text): Stores the temporary token.
- `Magic auth expiry` (Date & Time): Stores the expiration timestamp of the token.

### 3.3. The Login Flow

```mermaid
sequenceDiagram
    participant User
    participant PWA
    participant BFF
    participant Airtable

    User->>PWA: Enters email
    PWA->>BFF: POST /api/auth/request-link (email)
    BFF->>Airtable: Find user by email
    BFF->>Airtable: Update user with token & expiry
    Airtable-->>BFF: Success
    BFF-->>PWA: Success
    Note over Airtable: Automation triggers on token update
    Airtable->>User: Sends email with magic link
    User->>PWA: Clicks link (e.g., /auth/verify?token=XYZ)
    PWA->>BFF: POST /api/auth/verify (token)
    BFF->>Airtable: Find user by token, check expiry
    Airtable-->>BFF: User record
    BFF-->>PWA: Returns 90-day JWT
    PWA->>PWA: Stores JWT in localStorage & Dexie
```

### 3.4. Session Persistence & Refresh

#### 3.4.1. Proactive Token Refresh
To prevent session expiration and data loss, the PWA includes a proactive token refresh mechanism.

- **JWT Lifespan:** 90 days.
- **Refresh Trigger:** When the current token's age exceeds **80 days**.
- **Process:** During background synchronization, the `checkAndRefreshToken` function is called. If online and the threshold is met, it requests a new token from the BFF (`POST /api/auth/refresh`).
- **Storage:** The new token is saved to both `localStorage` and the `profile` table in IndexedDB to ensure the Service Worker has access.
- **Logging:** The process (initiation, success, failure) is logged to the local `logs` table in IndexedDB.

#### 3.4.2. Active Status Verification
A critical part of the refresh process is verifying the user's employment status.

- **BFF Logic:** During the refresh request, the BFF checks the user's `Active user status` field in Airtable.
- **Inactive Account Handling:** If the status is not "Active", the BFF returns a `403 Forbidden` error.
- **Final Sync:** Upon receiving a 403, the PWA attempts one final synchronization of any pending local data (using the existing, still-valid token) before suspending sync and redirecting the user.
- **Data Retention:** Crucially, the sync queue and other local data are **not** cleared when a 403 error occurs, ensuring no business data is lost even if an account is temporarily deactivated.

#### 3.4.3. Graceful 401/403 Handling (Session Expiration)
If the JWT expires or is invalidated, the app ensures data is not lost.

- **Detection:** A `401 Unauthorized` or `403 Forbidden` status code is caught during a sync attempt.
- **Suspension:** A global `isSyncSuspended` flag is set in the Pinia store, stopping all further background sync attempts.
- **User Notification:** The user is redirected to a dedicated `/session-expired` page, informing them of the issue.
- **Data Preservation:** Crucially, the local IndexedDB database is **not** cleared.
- **Re-authentication:** From the `/session-expired` page, the user can initiate the login flow again. Upon successful re-authentication, the `isSyncSuspended` flag is cleared, and synchronization resumes, processing any data that was pending.
- **Logging:** All authentication errors are logged to the local `logs` table in IndexedDB.

### 3.5. Security Filter
**Critical:** All data queries (GET, POST, PATCH) made through the BFF are filtered by the logged-in user's `Trucking hero clients ID`. A user must never see data from another client.

---

## 4. Data Model & Synchronization

### 4.1. Offline-First Strategy
The application is designed to be "offline-first," meaning the UI always interacts with the local IndexedDB, never waiting for a network response.

- **Reads:** All data displayed in the UI is read directly from Dexie.js.
- **Writes:** All data creations or updates are written to a `syncQueue` table in Dexie.js. In the case of fuel orders, photo blobs are also written directly to the `orders` table to ensure offline availability for historical viewing.

### 4.2. Background Synchronization
A robust background sync process handles data exchange with the server.

- **Shared Logic:** The core sync logic resides in `utils/sync-logic.ts`, making it accessible to both the main UI thread and the Service Worker.
- **Triggers:** Sync is initiated:
    - On application launch.
    - When the device's network status changes to online.
    - Periodically every 10 minutes while the app is in the foreground.
    - **Opportunistically:** On every page navigation or when the app becomes visible, if the last sync was more than 10 minutes ago.
    - Via a `periodicsync` event in the Service Worker (on supported browsers like Chrome for Android), allowing for background updates even when the app is closed.
- **Logging:** All significant sync events (start, success, failure, retries) are logged to the `logs` table in IndexedDB for easier debugging.

### 4.3. Error & Conflict Handling
- **Retry Logic:** A failed item in the `syncQueue` is retried up to 5 times. After 5 failures, it is marked as `failed`.
- **"Zombie" Records:** If a sync operation fails because the corresponding record was deleted in Airtable (resulting in a `404 Not Found`), the local record's status is updated to `orphaned`.
- **Deletion & Reconciliation:** To ensure the device strictly mirrors the authorized work in Airtable, the synchronization process handles two types of removals:
    - **Soft Deletions:** Records marked as `Deleted` (checkbox) in Airtable are included in the sync response and explicitly deleted from the local database.
    - **Hard Deletions/Reassignments:** Any local "Open" order (status: `pending`) that is no longer present in the remote sync response is automatically removed. This handles cases where a record was hard-deleted or moved to a different client.
    - **Housekeeping:** To prevent the IndexedDB from exceeding browser storage limits, a housekeeping routine is executed during each sync cycle:
    - **Order Records:** `synced` and `orphaned` records are automatically deleted from the local database after 15 days. This ensures that stored photo blobs do not cause indefinite storage growth.
    - **Logs:** The `logs` table is automatically capped at the **100 most recent entries**. Housekeeping prioritizes keeping any logs marked for sync (`sync: 1`) that have not yet been uploaded (`synced: 0`).
    - **Reliability:** Logging operations are wrapped in error handlers to ensure that local storage errors do not disrupt the application's core functionality.

### 4.4. App Audit & Sync Logging
To improve remote support and diagnostics, the PWA includes a selective log synchronization mechanism.

- **Selective Syncing:** Logs are only synced if enabled for the user and if they meet the minimum severity level.
- **Airtable Fields (Users Table):**
    - `Sync Logs` (Single Select: `Yes`, `No`)
    - `Sync Log Level` (Single Select: `Debug`, `Info`, `Warning`, `Error`)
- **Process:**
    1. Local `log()` checks profile settings.
    2. Logs meeting criteria are marked for sync (`sync: 1`).
    3. Background sync uploads marked logs in batches of 50 to the `App Logs` table via `POST /api/sync/logs`.
- **Data Preservation:** Housekeeping ensures that logs marked for sync are not deleted until they are successfully uploaded.

---
## 5. Functional Requirements (MVP)

### 5.1. Fuel Order History View
This feature provides drivers with a read-only view of their recently completed fuel orders, ensuring they can review past entries and associated photos even when offline.

#### 5.1.1. User Flow & Navigation

```mermaid
graph TD
    A[Order History Page<br>/fuel-expense/fuel-order-hist] -->|User clicks "View"| B(Order View Page<br>/fuel-expense/fuel-order?id=...);
    B -->|User clicks "History"| A;
    B -->|User clicks "Home"| C(Home Page<br>/);
```

#### 5.1.2. Requirements
- **Access:** The view is accessed via a "View" button on each order card in the "Recent Fuel Order History" page (`/fuel-expense/fuel-order-hist`).
- **Page Layout:**
    - The page is located at `/fuel-expense/fuel-order.vue`.
    - The layout and styling must be consistent with the `complete-order.vue` page.
    - The header includes navigation buttons for "Home" and "History".
- **Data Display:**
    - The page is **view-only**. No fields can be edited.
    - All fields from the completed order are displayed, including Odometer, Liters Pumped, and photos.
    - If a field is empty (e.g., `pumpPhoto2` was not provided), the label is still displayed with a placeholder like "No photo available" to maintain a consistent layout.
- **Sync Status:**
    - The record's sync status (`Synced`, `Failed`, `Orphaned`, `Pending Sync`) is prominently displayed.
    - A clear warning message is shown if the status is `Failed` or `Orphaned`.
- **Image Viewing:**
    - All captured photos (Odometer, Pump, Slip) are displayed as thumbnails.
    - **Local-First Display:** The page prioritizes local blobs for instant viewing. Remote URLs synced from Airtable are used as a fallback if local blobs are missing (e.g., on a different device).
    - **Multi-Photo Support:** All photo fields support multiple attachments. If multiple photos exist, they are displayed in a horizontal scrolling gallery.
    - **Source Badging:** Each photo thumbnail features a badge indicating its source: "Local" (📱) for IndexedDB blobs or "Central" (☁️) for Airtable URLs.
    - Clicking a thumbnail opens a full-screen modal overlay to display the image at a larger size.

### 5.2. Truck Selection (Smart Filtering)
This feature ensures drivers select the correct vehicle for their fuel expenses by dynamically filtering the available options based on their current active load.

#### 5.2.1. Scenario: Active Load Assigned
- **Constraint:** If the driver has an active load assigned in the system, only the truck associated with that load is displayed.
- **Display:** A single block titled "Your Current Load’s Truck" is shown.
- **Search Behavior:** Searching within this view will filter the assigned truck (showing it if the name or registration matches, or showing "No trucks found" if it doesn't).
- **Navigation:** Clicking the truck card proceeds to the fuel order selection for that vehicle.

#### 5.2.2. Scenario: No Active Load
- **Availability:** If no active load is found for the driver, the app displays a full list of all trucks belonging to the driver's client.
- **Display:** A single block titled "All Trucks" is shown.
- **Search Behavior:** Searching will dynamically filter the list of all available trucks.
- **Empty State:** If the search query results in no matches, a "No trucks found" message is displayed.

---
