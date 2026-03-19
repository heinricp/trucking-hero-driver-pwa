# Trucking Hero - PWA Specification

**Version: 3.1**

**Date: 2026-03-15**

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
- **Writes:** All data creations or updates are written to a `syncQueue` table in Dexie.js.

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
- **Housekeeping:** To prevent the IndexedDB from exceeding browser storage limits, a housekeeping routine is executed during each sync cycle:
    - **Order Records:** `synced` and `orphaned` records are automatically deleted from the local database after 15 days.
    - **Logs:** The `logs` table is automatically capped at the **100 most recent entries**. Older logs are purged during housekeeping to manage storage space and improve performance.
    - **Reliability:** Logging operations are wrapped in error handlers to ensure that local storage errors do not disrupt the application's core functionality.

---
## 5. Functional Requirements (MVP)
... (Sections 5, 6, and 7 remain unchanged) ...
