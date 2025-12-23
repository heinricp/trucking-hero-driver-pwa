# Project Guidelines: Trucking Hero PWA

These guidelines define the architectural patterns, coding standards, and best practices for the "Trucking Hero" Nuxt project.

## 1. Documentation

- Use markdown files for documentation.
- Use Mermaid to create any diagrams for documentation

## 2. Technology Stack 

- Framework: Nuxt `^4.2.2` (Vue 3 meta‑framework)
- UI Runtime: Vue `^3.5.25`
- Router: `vue-router` `^4.6.3` (file‑based routing via `pages/`)
- Language: TypeScript (configured via `tsconfig.json`)
- Build Tool/Bundler: Vite (Nuxt 4 default)
- PWA: `@vite-pwa/nuxt` `^1.1.0` (manifest, Workbox, dev options)
- Utilities: `@vueuse/core` and `@vueuse/nuxt` `^14.1.0`
- Client Storage: Dexie `^4.2.1` for IndexedDB
- Environment Variables: `dotenv` `^17.2.3` (loaded in `nuxt.config.ts`)
- Styling: CSS (`assets/css/main.css`)
- Types: `@types/node` `^25.0.1` (dev)

## 3. Core Architecture Rules

### 3.1. The "Offline-First" Mandate

**Critical:** The UI must **never** wait for a network request to display data or confirm an action once after a user has progressed past the login page.
- **Reads:** All data displayed in the UI excluding the login page must be queried from **Dexie.js** (IndexedDB), not the API.
- **Writes:** User actions (e.g., "Save Fuel Expense") must commit immediately to **Dexie.js** and return success to the user.
- **Sync:** Network synchronization happens in the background via a dedicated Sync Worker/Composable.

### 3.2. BFF Pattern (Backend-for-Frontend)

- **No Direct External Calls:** The client-side (Vue components) must **never** call Airtable APIs directly.
- **Proxy Logic:** All external interactions go through `server/api/...` endpoints.
    - *Client* -> `POST /api/expenses`
    - *Server* -> Validates Token -> Calls Airtable
- **Security:** API keys for Airtable must remain server-side in runtime configuration (`NUXT_AIRTABLE_PAT`).

### 3.3. Authentication Flow
- This app does not handle user registration. The user is authenticated using a magic link received after validating a user from an Airtable base
-  **Offline Session:** If the token expires while offline, allow the user to continue working. Do not block data entry.

## 4. Specific Implementation Instructions

### 4.1. Image Handling

- Images must be captured via standard HTML `<input type="file" capture>` or camera API.
- **Compression:** Compress images client-side (max 1024px width/height) before storing in IndexedDB.
- **Upload:** Convert to Base64 only when syncing to the Nuxt BFF.

### 4.2. Sync Logic

- Implement a **Sync Queue** in Dexie (table: `sync_queue`).
- Retry Logic: Failed requests should be retried up to 5 times.
- **Zombie Records:** If a remote record is deleted (404), mark the record status as 'Orphaned'.

### 4.3. Error Handling

- **UI:** Use toast notifications for non-blocking errors.
- **Logging:** Log sync failures to a local log table in Dexie for debugging.

### 4.4. Airtable use of filterByFormula in API calls

-  When using the Airtable Web API, you can generally use either column (field) names or column IDs as they are largely interchangeable in requests
- When using filterByFormula in your API calls, you must use field names (field IDs are not supported within the formula string) 
- In Airtable formulas, linked record fields evaluate to the display name of the linked record, not its ID

### 4.5. Airtable Formula Syntax & Escaping Guidelines

To ensure `filterByFormula` queries are reliable, follow these syntax rules:

- **Field Escaping:** Always wrap field names in curly braces `{}` if they contain spaces or special characters (e.g., `{Trucking hero client}`).
- **String Literals:** Use single quotes `'` for string values within formulas (e.g., `{Status} = 'Active'`).
- **Logical Operators:** Use uppercase `AND()`, `OR()`, and `NOT()` functions rather than `&&` or `||`.
    - *Example:* `AND({Truck} = 'T101', {Liters pumped} = BLANK())`
- **Link/Lookup Array Handling:** Airtable returns linked records and lookups as arrays, but formulas treat them as comma-separated strings. 
    - To check for a specific ID in a linked field, use `SEARCH()` or `FIND()`:
      `SEARCH('rec123456', {Driver Record ID} & "")` (Appending `& ""` ensures the value is treated as a string).
- **Empty Checks:** Use `BLANK()` or `{Field} = BLANK()` to check for empty values rather than `null`.
- **Case Sensitivity:** Field names in formulas are case-sensitive and must match the Airtable schema exactly.

## 6. Coding Standards & Patterns

### 6.1. Tailwind CSS

- Use standard utility classes.
- Avoid `@apply` in CSS files unless creating a highly reusable atomic component.
- **Responsive Design:** Use `md:` and `lg:` prefixes to ensure layouts work on both tablets and mobile phones.

### 6.2. Data Management (Pinia vs. Dexie)

- **Use Pinia for:** Transient UI state (e.g., `isSidebarOpen`, `currentSyncStatus`, `userSession`).
- **Use Dexie for:** Domain data (e.g., `Expenses`, `Trucks`, `Orders`).

## 7. Directory Structure Preference

```
root/
├─ app.vue
├─ nuxt.config.ts
├─ tsconfig.json
├─ assets/
├─ components/                 # Reusable UI components
├─ composables/                # Business logic (useSync, useAuth)
├─ pages/                      # File-based routing
├─ server/
│  └─ api/                     # API Routes (BFF)
│  ├─ utils/                   # Server-side helpers (Airtable client)
├─ utils/                      # Client-side helpers
├─ public/                     # Static assets
└─ docs/                       # Project documentation
   └─ architecture/            # Project architecture documentation
```