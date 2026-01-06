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
- Acording to the Airtable API Docs (https://airtable.com/developers/web/api/upload-attachment) the endpoint requires the following:
    - **Header:** Content-Type: application/json (NOT image/jpeg or multipart/form-data)
    - **Body:** A JSON object with these specific fields:
      - "filename": The name of the file (string).
      - "contentType": The MIME type of the file (e.g., "image/jpeg").
      - "file": The Base64 encoded string of the file content.

### 4.2. Sync Logic

- The first (initial) sync for all offline tables should happen after the user has been verified and authenticated. 
- Implement a **Sync Queue** in Dexie (table: `sync_queue`).
- Retry Logic: Failed requests should be retried up to 5 times.
- **Zombie Records:** If a remote record is deleted (404), mark the record status as 'Orphaned'.

### 4.3. Error Handling

- **UI:** Use toast notifications for non-blocking errors.
- **Logging:** Log sync failures to a local log table in Dexie for debugging.

### 4.4. Airtable API & filterByFormula Syntax

When interacting with Airtable via the BFF, follow these rules to ensure query reliability:

1.  **Field Referencing:** While Field IDs are preferred for general API requests, **`filterByFormula` ONLY supports Field Names**.
2.  **Escaping & Case Sensitivity:** Always wrap field names in curly braces `{}` (e.g., `{Trucking hero client}`). Names are case-sensitive and must match the Airtable schema exactly.
3.  **String Literals:** Use single quotes `'` for values (e.g., `{Status} = 'Active'`).
4.  **Logical Operators:** Use uppercase functions `AND()`, `OR()`, and `NOT()`.
    - *Example:* `AND({Truck} = 'T101', {Liters pumped} = BLANK())`
5.  **Empty Checks:** Use `BLANK()` to check for empty values instead of `null`.

### 4.5. Linked Record Filtering Strategy (CRITICAL)

Airtable formulas treat linked record fields as a comma-separated string of **Display Names** (the primary field of the linked record), not technical Record IDs.

1.  **The Fetch-Before-Filter Pattern:** If you only have a Record ID (e.g., `recABC123`), you must:
    - First, fetch the record for that ID to retrieve its **Display Name**.
    - Then, use that Name in your `filterByFormula` (e.g., `{Client} = 'Trucking Hero'`).
2.  **Searching for IDs (The Exception):** If you must search by ID without a pre-fetch, you can use `SEARCH('rec123', {Field} & "")`. Note that this is less performant and only works if the ID is actually present in the formula's string representation of the field. **Prefer the Fetch-Before-Filter pattern for reliability.**
3.  **Data Integrity (Dexie):** Always store and reference technical Record IDs in IndexedDB and the Sync Queue. Display names are for "on-the-fly" filtering only.
4.  **Avoid `cellFormat: 'string'`:** When fetching data for the local database, ensure `cellFormat` is NOT set to `'string'`. This ensures you receive actual Record IDs for linked fields rather than just their display strings.

## 5. Coding Standards & Patterns