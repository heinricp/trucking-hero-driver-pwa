# Trucking Hero PWA

A Progressive Web App (PWA) built with Nuxt for Trucking Hero.

## Project Structure

```
root/
├─ app.vue
├─ nuxt.config.ts
├─ tailwind.config.ts
├─ tsconfig.json
├─ assets/                     # CSS, images, and other static assets
├─ components/                 # Reusable Vue components
├─ composables/                # Business logic, state, and database access
├─ middleware/                 # Navigation guards and auth checks
├─ pages/                      # File-based routing (the app's views)
├─ plugins/                    # Nuxt plugins (e.g., Lucide icons)
├─ public/                     # PWA icons and manifest
├─ server/                     # Backend-for-Frontend (BFF)
│  ├─ api/                     # Server API routes
│  └─ utils/                   # Server-side helpers (Airtable client)
├─ stores/                     # Pinia state stores
├─ utils/                      # Shared client-side utility functions
└─ docs/                       # Project documentation
   ├─ architecture/            # HLD, schema, and overview
   └─ specification/           # Product specifications
```

## Technology Stack

- Nuxt `^4.2.2` (Vue 3 framework)
- Vue `^3.5.25`
- Tailwind CSS `^6.14.0` (via `@nuxtjs/tailwindcss`)
- Pinia `^3.0.4` (State management)
- TypeScript (via Nuxt + `tsconfig.json`)
- Vite (Nuxt bundler)
- PWA: `@vite-pwa/nuxt` `^1.1.0`
- VueUse: `@vueuse/core` and `@vueuse/nuxt` `^14.1.0`
- Dexie `^4.2.1` for IndexedDB storage
- dotenv `^17.2.3` for environment variables

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

## Docker

To containerize the application, you can use the provided `Dockerfile` and `docker-compose.yml`.

### Build and Run with Docker Compose

1. Create a `.env` file (if you haven't already) based on your environment variables.
2. Build and start the container:

```bash
docker-compose up --build -d
```

The application will be available at `http://localhost:3001`.

## Development vs. Production Environments

To ensure a stable development experience and avoid browser caching conflicts, the project distinguishes between local development and containerized production:

### 1. Port Separation
- **Local Development (`npm run dev`)**: Runs on `http://localhost:3000`.
- **Docker Production**: Runs on `http://localhost:3001`.

### 2. PWA & Service Worker Behavior
- **Development Mode**: Service Workers are **disabled** (`devOptions: { enabled: false }`). This allows you to develop features without the browser "shielding" you with cached versions of your code. Offline **data** (Dexie/IndexedDB) still works because it's handled by the application logic, but offline **assets** (loading the site with no internet) are not cached.
- **Production/Docker**: Service Workers are **enabled**. This is where you should test the full PWA experience, including offline startup, installation, and asset caching.

### 3. Log Management (Housekeeping)

To prevent the local IndexedDB from growing indefinitely and ensure data consistency with Airtable, a housekeeping and reconciliation process runs during each synchronization cycle:

- **Log Cleanup:** Only the last 100 log messages are kept. Older logs are automatically deleted.
- **Old Record Cleanup:** Synced or orphaned records (Fuel and Ad-hoc Expenses) older than 15 days are removed from the local database.
- **Explicit Deletions:** Records explicitly marked as "Deleted" in Airtable are automatically removed from the device upon the next synchronization.
- **Reconciliation for Open Orders:** Any local "Open" order (status: `pending`) that is missing from the remote Airtable response (indicating it was hard-deleted, reassigned, or filled elsewhere) is automatically removed from the device to prevent "ghost" records.
- **Fuel Order Validation:** Enforces limits on odometer readings and liters pumped based on truck capacity and monthly usage data from Airtable, preventing invalid data entry while allowing offline capture.
- **Smart Truck Selection:** The truck selection UI dynamically filters vehicles based on active loads. If a driver has an assigned load, they only see that specific truck. Otherwise, they see the full fleet.
- **Photos & Multi-photo Support:** The application supports multiple attachments per photo field (e.g., multiple pump photos).
- **Local-First Display:** When viewing orders, the app prioritizes local `Blob` images for instant offline access. If local blobs are missing, it falls back to remote URLs synced from Airtable.
- **Driver Notes:** Allows drivers to send real-time text notes to managers regarding their active loads, with a 500-character limit and offline support.
- **Driver Change (Handover):** Enables drivers to securely hand over their current vehicle to another driver via a two-step confirmation process, with automatic local assignment updates and background synchronization.
- **Load Status Queue Update:** When arriving at a pickup or drop-off location, the application automatically prompts the driver to update their position in the queue if it's currently empty, streamlining the status transition process.
- **Source Indicators:** Displayed photos include a badge indicating if they are "Local" (📱) or "Central" (☁️) from Airtable.

### 4. Troubleshooting: Stale UI or Assets

If the application looks "broken" (missing styles) or behaves unexpectedly when switching between local and Docker environments, it is likely due to a stale Service Worker cached in your browser.

### How to Fix:
1. Open the application in your browser (`http://localhost:3000` or `http://localhost:3001`).
2. Press **F12** to open Developer Tools.
3. Go to the **Application** tab.
4. Click **Storage** in the left sidebar.
5. Click **Clear site data** (ensure "Unregister service workers" is checked).
6. Refresh the page.

Alternatively, test the application in an **Incognito Window** to verify it works without cached workers.

## Environment Variables

The application requires the following environment variables to be set in a `.env` file for local development or as environment variables in Docker:

| Variable | Description |
| :--- | :--- |
| `NUXT_AIRTABLE_PAT` | Airtable Personal Access Token with read/write access to the base. |
| `NUXT_AIRTABLE_BASE_ID` | The ID of the Airtable Base (e.g., `appXXXXXXXXXXXXXX`). |
| `JWT_SECRET` | Secret key for signing and verifying JSON Web Tokens. |
| `NUXT_PUBLIC_APP_VERSION` | The version string displayed in the application UI (e.g., `1.0.0`). |

## Session Management & Token Refresh

To prevent data loss from expired sessions, the application implements a multi-layered approach to session management:

### 1. Proactive Token Refresh
- **JWT Expiration:** 90 days.
- **Refresh Threshold:** 80 days.
- **Mechanism:** During background synchronization (every 10 minutes while online), the app checks the age of the current session token. If it exceeds 80 days, it automatically requests a new 90-day token from the BFF and updates both `localStorage` and IndexedDB.
- **Active Status Check:** During refresh, the BFF verifies the user's `Active user status` in Airtable. 
- **Inactive Account Handling:** If the user is no longer "Active", the BFF returns a `403 Forbidden` error. The client will attempt one final sync of any pending local data (using the existing, still-valid token) before redirecting the user to the session expired page.
- **Final Sync and Data Retention:** Upon receiving a 403 (Inactive Account) or 401 (Expired Token), the application ensures that no local data is lost. The `syncQueue` (pending data) is preserved in IndexedDB, and the app only clears the session tokens. Once the user's access is restored or they re-authenticate, synchronization resumes and pending data is pushed to the server.
- **Offline Resilience:** If the device is offline at the 80-day mark, the app continues to use the existing token until connectivity is restored or the 90-day limit is reached.
- **Opportunistic Sync:** On every route change (navigation) or when the app becomes visible (visibility change), a sync is automatically triggered if the last successful sync occurred more than 10 minutes ago.

### 2. Graceful 401 (Unauthorized) Handling
If a session token expires while the user still has unsynced data in their local database, the app prevents data loss by:
- **Suspending Sync:** Setting a global `isSyncSuspended` flag to stop all background synchronization attempts and prevent log flooding.
- **Data Preservation:** Unlike a standard logout, local data (Dexie/IndexedDB) is **not** cleared when a 401 error occurs.
- **Re-authentication:** The user is redirected to a `/session-expired` page where they can request a new magic link to resume their session and synchronization without losing their local work.

## Testing

The project uses [Vitest](https://vitest.dev/) for unit and component testing, with `fake-indexeddb` to mock the offline storage.

### Running Tests

```bash
# Run all tests
npx vitest run

# Run tests in watch mode
npx vitest
```

Test files are located in the `tests/` directory.
