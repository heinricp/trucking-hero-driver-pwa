# Trucking Hero PWA

A Progressive Web App (PWA) built with Nuxt for Trucking Hero.

## Project Structure

```
root/
├─ app.vue
├─ nuxt.config.ts
├─ tsconfig.json
├─ assets/
├─ pages/                      # File-based routing
├─ server/
│  └─ api/                     # API Routes (BFF)
│  ├─ utils/                   # Server-side helpers (Airtable client)
├─ utils/                      # Client-side helpers
├─ public/                     # Static assets
└─ docs/                       # Project documentation
   └─ architecture/            # Project architecture documentation
```

## Technology Stack

- Nuxt `^4.2.2` (Vue 3 framework)
- Vue `^3.5.25`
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
