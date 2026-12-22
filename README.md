# Trucking Hero Driver PWA

Offline-first Progressive Web App (PWA) for Trucking Hero drivers built on Vite 8, Vue 3.5, Tailwind CSS v4, Dexie.js (IndexedDB), and Supabase.

```mermaid
flowchart TD
    subgraph Client [Trucking Hero Driver PWA]
        UI[Vue 3.5 UI Views] --> Pinia[Pinia Ephemeral Store]
        UI --> Dexie[(Dexie.js IndexedDB)]
        Dexie --> SyncQueue[Sync Queue Table]
        SyncService[Sync Service Worker / Composable] --> Dexie
        StorageService[Storage Service] --> Dexie
    end

    subgraph Backend [Supabase Cloud]
        Auth[Supabase Auth / Edge Functions]
        Postgres[(PostgreSQL Database)]
        Storage[Supabase Storage Buckets]
    end

    DexieAuth[dexieAuthStorage Adapter] <--> Auth
    SyncService <--> Postgres
    StorageService <--> Storage
```

## Technology Stack

- **Bundler & Dev Server:** Vite `^8.2.1`
- **UI Runtime:** Vue `^3.5.40`
- **Router:** Vue Router `^5.2.0` (Client-side HTML5 history mode)
- **State Management:** Pinia `^4.0.2` (Ephemeral in-memory sync flags)
- **Styling:** Tailwind CSS `^4.3.3` (`@tailwindcss/postcss`)
- **Backend & Auth:** `@supabase/supabase-js` `^2.49.1` with custom Dexie-backed `dexieAuthStorage`
- **Offline Database:** Dexie `^4.2.1` (`TruckingHeroDriverDb`)
- **PWA / Service Worker:** `vite-plugin-pwa` with `injectManifest` (`src/workers/sw.ts`)
- **Utilities:** `@vueuse/core`, `@vueuse/rxjs`, `rxjs`, `date-fns`, `jspdf`, `lucide-vue-next`
- **Testing & Quality:** Vitest `^4.1.10`, `fake-indexeddb`, Oxlint, ESLint

## Project Structure

```
trucking-hero-driver-pwa/
├─ index.html
├─ vite.config.ts
├─ vitest.config.ts
├─ postcss.config.js
├─ eslint.config.ts
├─ .oxlintrc.json
├─ tsconfig.json
├─ Dockerfile                     # Multi-stage Vite build + Nginx static server (Cloud Run)
├─ docker-compose.yml             # Local container build/run helper
├─ nginx/
│  └─ default.conf.template       # Dynamic $PORT, SPA fallback, PWA cache headers
├─ public/                        # Static icons, manifest assets
├─ src/
│  ├─ main.ts                     # Application entrypoint
│  ├─ App.vue                     # Root lifecycle, non-blocking sync & SW boot
│  ├─ assets/                     # main.css (Tailwind v4 @theme & CSS vars)
│  ├─ db/                         # Dexie DB schema & dexieAuthStorage adapter
│  │  ├─ index.ts
│  │  └─ authStorage.ts
│  ├─ lib/                        # Supabase client singleton
│  │  └─ supabase.ts
│  ├─ services/                   # Clean Core service layer
│  │  ├─ authService.ts
│  │  ├─ authDelivery.ts
│  │  ├─ storageService.ts
│  │  ├─ syncService.ts
│  │  └─ diagnosticsService.ts
│  ├─ stores/                     # Pinia ephemeral stores
│  │  └─ app.ts
│  ├─ types/                      # Database & domain type definitions
│  │  ├─ database.types.ts
│  │  ├─ domain.ts
│  │  └─ sync.ts
│  ├─ router/                     # 20 application routes & offline auth guards
│  │  └─ index.ts
│  ├─ views/                      # Route view components
│  ├─ workers/                    # Service worker (injectManifest)
│  │  └─ sw.ts
│  └─ __tests__/                  # Unit tests (fake-indexeddb)
└─ docs/                          # Architecture & project specifications
```

## Development & Verification

### Install Dependencies
```bash
npm install
```

### Type Checking
```bash
npm run type-check
```

### Linting
```bash
npm run lint
```

### Unit Tests
```bash
npm run test:unit
```

### Production Build
```bash
npm run build
```
