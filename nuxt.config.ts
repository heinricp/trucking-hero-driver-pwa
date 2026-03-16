// https://nuxt.com/docs/api/configuration/nuxt-config
import { config } from 'dotenv'
import pkg from './package.json'
import basicSsl from '@vitejs/plugin-basic-ssl'

// Load .env file explicitly
config()

export default defineNuxtConfig({
  ssr: false, // Switches to SPA mode so index.html is static and cacheable for offline boot

  modules: [
    '@vite-pwa/nuxt',
    '@vueuse/nuxt',
    '@nuxtjs/tailwindcss',
    '@pinia/nuxt'
  ],
  runtimeConfig: {
    airtablePat: process.env.NUXT_AIRTABLE_PAT || '',
    airtableBaseId: process.env.NUXT_AIRTABLE_BASE_ID || '',
    jwtSecret: process.env.JWT_SECRET || 'fallback-secret-for-dev-only',
    public: {
      appVersion: process.env.NUXT_PUBLIC_APP_VERSION || pkg.version || '0.0.0'
    }
  },
  tailwindcss: {
    viewer: false
  },
  pinia: {
    autoImports: [
      // automatically imports `defineStore`
      'defineStore',
      // automatically imports `storeToRefs`
      ['storeToRefs', 'storeToRefs']
    ]
  },
  devServer: {
    https: true
  },
  vite: {
    plugins: [basicSsl()],
    server: {
      https: true
    }
  },
  pwa: {
    registerType: 'autoUpdate', // Ensures the Service Worker takes control immediately
    strategies: 'injectManifest',
    srcDir: 'service-worker',
    filename: 'sw.ts',
    manifest: {
      name: 'Trucking Hero',
      short_name: 'TruckingHero',
      description: 'PWA Magic Link MVP for Trucking Hero',
      theme_color: '#ffffff',
      icons: [
        {
          src: 'pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: 'pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png'
        }
      ]
    },
    workbox: {
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2,json}'],
      globIgnores: ['**/_payload.json']
    },
    injectManifest: {
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2,json}'],
      globIgnores: ['**/_payload.json']
    },
    devOptions: {
      enabled: true, // Set to true to test offline/PWA features in dev mode
      suppressWarnings: true,
      type: 'module'
    }
  },
  nitro: {
    prerender: {
      routes: ['/']
    }
  },
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  experimental: {
    appManifest: false
  }
})
