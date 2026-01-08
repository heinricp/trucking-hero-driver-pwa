// https://nuxt.com/docs/api/configuration/nuxt-config
import { config } from 'dotenv'

// Load .env file explicitly
config()

export default defineNuxtConfig({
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
      // Public keys if any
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
  pwa: {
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
      navigateFallback: '/',
      globPatterns: process.env.NODE_ENV === 'production' ? ['**/*.{js,css,html,png,svg,ico}'] : []
    },
    devOptions: {
      enabled: false,
      type: 'module'
    }
  },
  css: ['~/assets/css/main.css'],
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  experimental: {
    appManifest: false
  }
})
