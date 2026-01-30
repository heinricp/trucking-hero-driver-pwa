# Trucking Hero PWA

A Progressive Web App (PWA) built with Nuxt for Trucking Hero.

## Project Structure

```
root/
├─ app.vue
├─ nuxt.config.ts
├─ tailwind.config.ts
├─ tsconfig.json
├─ assets/                     # Global styles and assets
├─ components/                 # Vue components
├─ composables/                # Shared logic and Dexie access
├─ middleware/                 # Navigation guards
├─ pages/                      # File-based routing
├─ plugins/                    # Nuxt plugins
├─ public/                     # Static assets (PWA icons)
├─ server/
│  ├─ api/                     # API Routes (BFF)
│  └─ utils/                   # Server-side helpers (Airtable client)
├─ stores/                     # Pinia state management
├─ utils/                      # Shared client-side utilities
└─ docs/                       # Project documentation
   ├─ architecture/            # Architecture diagrams and docs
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
- **Development Mode**: Service Workers are **disabled** (`devOptions: { enabled: false }`). This allows you to develop features without the browser "shielding" you with cached versions of your code. Offline **data** (Dexie/IndexedDB) still works, but offline **assets** (loading the site with no internet) are not cached.
- **Production/Docker**: Service Workers are **enabled**. This is where you should test the full PWA experience, including offline startup and installation.

## Troubleshooting: Stale UI or Assets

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

The container requires the following environment variables:

- `NUXT_AIRTABLE_PAT`: Airtable Personal Access Token.
- `NUXT_AIRTABLE_BASE_ID`: Airtable Base ID.
- `JWT_SECRET`: Secret key for JWT signing.
- `APP_VERSION`: (Optional) Application version for Docker builds (defaults to `1.0.0`).
- `NUXT_PUBLIC_APP_VERSION`: (Internal) The version number displayed in the UI.
