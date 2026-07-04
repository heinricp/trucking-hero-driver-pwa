# Trucking Hero - PWA Specification

**Version: 3.7**

**Date: 2026-06-26**

## 1. Introduction

### 1.1. Project Overview
The "Trucking Hero" project is a Progressive Web Application (PWA) designed to replace a subset of functionality from a legacy Softr application. Its primary goal is to provide drivers with a modern, reliable, and "offline-first" mobile application for completing key tasks, starting with the Fuel Expense workflow.

### 1.2. Key Objectives
- **Offline-First:** The PWA must be fully functional offline. Data, including images and PDF documents, is stored locally and synced in the background.
- **Modern UI/UX:** The application features a modern, intuitive, and visually appealing user interface.
- **Performance:** The app is designed to be fast and responsive, even on devices with slow or intermittent internet connections.
- **Backend Reusability:** The existing Airtable base serves as the backend database.
- **Detailed Load Info:** Drivers have access to detailed pickup/drop-off info including GIS coordinates and alternative routes.
- **Authentication Independence:** The app uses a custom "Magic Link" (Passwordless) authentication flow, removing dependencies on third-party portals.

### 1.3. Out of Scope (for MVP)
- Editing existing expenses after submission
- Full load management (e.g. status updates beyond driver notes)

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

### 5.1. Unified History View
This feature provides drivers with a read-only view of their recently completed fuel and ad-hoc expenses, ensuring they can review past entries even when offline.

#### 5.1.1. User Flow & Navigation

```mermaid
graph TD
    A[History Page<br>/history] -->|User clicks "View"| B{Expense Type?};
    B -->|FUEL| C(Fuel View Page<br>/fuel-expense/fuel-order?id=...);
    B -->|EXPENSE| D(Ad-hoc View Page<br>/expenses/expense-view?id=...);
    C -->|User clicks "History"| A;
    D -->|User clicks "History"| A;
    C -->|User clicks "Home"| E(Home Page<br>/);
    D -->|User clicks "Home"| E;
```

#### 5.1.2. Requirements
- **Access:** The view is accessed via the "View History" button on the Home page.
- **Filtering:** 
    - Only records edited by the current user are shown.
    - Non-synced records are always shown.
    - Synced records are shown for **7 days**.
- **Display:**
    - Unified list showing both "FUEL" and "EXPENSE" types with distinct tags.
    - Sorted by `updatedAt` descending.
- **Navigation:**
    - Fuel entries link to `/fuel-expense/fuel-order.vue`.
    - Ad-hoc entries link to `/expenses/expense-view.vue`.
- **Read-Only:** All history views are strictly read-only.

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

### 5.3. Ad-hoc Expense Capture
Drivers can capture non-fuel expenses (e.g., road tolls, minor repairs) directly in the app.

#### 5.3.1. Requirements
- **Access:** Via "Add other expense" button on the Home page.
- **Fields:**
    - **Truck:** Dropdown (pre-filtered by active load if available).
    - **Expense Type:** Lookup from "List of Truck Expenses" table.
    - **Amount:** Must be > 0 and <= Max Allowed for selected type.
    - **Payment Option:** Single select (Fleet card, Cash, etc.).
    - **Slip Photo:** Captured via camera, compressed to 1024px.
- **Offline Support:** Saves immediately to `driverExpenses` table and syncs via `syncQueue`.
- **Sync Integration:** Uses "All driver expenses" table on Airtable.

### 5.4. Fuel Order Validation
To ensure data accuracy, the application enforces limits on odometer readings and liters pumped based on truck-specific configuration.

#### 5.4.1. Liters Validation
- **Constraint:** If a `Fuel tank capacity (L)` is defined for the truck, the captured liters must be less than or equal to this value.
- **Visual Feedback:** A "Max allowed" helper text is displayed below the input field when a limit is active.
- **Missing Data:** If no capacity is defined, validation is skipped.

#### 5.4.2. Odometer Validation
- **Constraint:** If both `Max Odometer Current month` and `Max range per tank (Km)` are defined for the truck, the captured odometer must be less than or equal to their sum.
- **Visual Feedback:** A "Max allowed" helper text is displayed below the input field when both parameters are available.
    - **Missing Data:** If either parameter is missing, validation is skipped.

---

### 5.6. Driver Notes
Drivers can send short text notes to their managers regarding their current load.

#### 5.6.1. Requirements
- **Access:** Via "Add a Note" button on the Home page.
- **Content:** A single large text field for entering messages.
- **Validation:** 
    - The note cannot be empty.
    - Maximum character limit: 500 characters.
    - Real-time character count display.
- **Offline Support:** 
    - Saves immediately to the local `loads` table.
    - Adds an update task to the `syncQueue`.
    - Triggers an immediate background synchronization attempt.
- **Feedback:** 
    - "Submit Note" button disabled if invalid.
    - Toast notification upon successful local save.

---

### 5.7. Driver Change (Handover)
Allows a driver to initiate a truck change process directly from the app, handing over the current vehicle to another designated driver.

#### 5.7.1. Requirements
- **Access:** Via "Change Driver" button on the Home page.
- **Availability:** The button is only enabled if:
    - A `Driver taking over` is assigned to the current load.
    - The `Driver taking over` is not the current driver.
- **Process:**
    1. Clicking the button navigates to a confirmation page.
    2. The driver is presented with a dynamic message explaining the handover.
    3. **Context-Aware Logic:** If the current driver is assigned to take over another truck for the same client, the message extends to inform them of their next assignment.
    4. Two-step confirmation process to prevent accidental handovers.
- **Offline Mutation:**
    - Updates local `loads` record immediately.
    - Sequential field copy: `Initial driver` = `Driver`, then `Driver` = `Driver taking over`.
    - Record status set to `pending`.
- **Sync Integration:** Adds an update task to `syncQueue` targeting the `LoadsOrders` table.
- **Audit Trail:** Key stages (initiation, confirmation, success/failure) are logged to the local `logs` table.

---

### 5.8. Load Status Updates
Allows drivers to track the progress of their loads through various statuses (e.g., En route, Waiting, Busy, Done).

#### 5.8.1. Requirements
- **Status Transitions:** Drivers can advance their load through a predefined sequence of states.
- **Queue Update Flow:** When transitioning to a "Waiting at..." status, if the queue position is currently empty, the driver is immediately presented with a modal to enter their position. This ensures accurate queue tracking without requiring manual button clicks on the home page.
- **Confirmation:** Critical status changes require user confirmation via a modal.
- **Automated Actions:** Transitioning to "Busy" statuses automatically clears the corresponding queue position fields.
- **Summary Pages:** Certain transitions (e.g., "Done with all pickups") lead to summary confirmation pages.

#### 5.8.2. Status Transition Flow
The following diagram illustrates the logic for status updates, including the automatic queue modal trigger.

```mermaid
flowchart TD
    Start[User clicks Status Button] --> Summary{Is Summary Transition?}
    Summary -- Yes --> Nav[Navigate to Summary Page]
    Summary -- No --> Conf{Needs Confirmation?}
    Conf -- Yes --> ShowConf[Show Confirmation Modal]
    ShowConf -->|User Confirms| Update[Update Status in Dexie/Airtable]
    Conf -- No --> Update
    Update --> CheckWaiting{New Status starts with 'Waiting at'?}
    CheckWaiting -- Yes --> CheckQueue{Queue Value Empty?}
    CheckQueue -- Yes --> ShowQueue[Show Queue Update Modal]
    CheckQueue -- No --> End[Stay on Home Page]
    CheckWaiting -- No --> End
    ShowQueue -->|User Saves| SaveQueue[Update Queue in Dexie/Airtable]
    SaveQueue --> End
```
