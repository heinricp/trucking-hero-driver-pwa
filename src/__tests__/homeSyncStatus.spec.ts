import 'fake-indexeddb/auto'
import { describe, it, expect, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { useAppStore } from '../stores/app'
import HomeView from '../views/HomeView.vue'
import { routes } from '../router'

describe('HomeView Sync Status Header', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.user_profile.clear()
    await db.load_orders.clear()
    await db.load_order_drivers.clear()
    await db.load_order_stops.clear()
    await db.trucks.clear()
    await db.master_clients.clear()
    await db.load_order_messages.clear()
  })

  it('displays "Online" when online and not yet synced', async () => {
    const appStore = useAppStore()
    appStore.isOnline = true
    appStore.isSyncing = false
    appStore.lastSyncAt = null

    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })

    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
      },
    })

    const statusEl = wrapper.find('.home-header .status')
    expect(statusEl.text()).toBe('Online')
  })

  it('displays "Syncing..." when syncing', async () => {
    const appStore = useAppStore()
    appStore.isOnline = true
    appStore.isSyncing = true
    appStore.lastSyncAt = '14:28'

    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })

    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
      },
    })

    const statusEl = wrapper.find('.home-header .status')
    expect(statusEl.text()).toBe('Syncing...')
  })

  it('displays "Synced: HH:mm" when sync is complete', async () => {
    const appStore = useAppStore()
    appStore.isOnline = true
    appStore.isSyncing = false
    appStore.lastSyncAt = '14:28'

    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })

    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
      },
    })

    const statusEl = wrapper.find('.home-header .status')
    expect(statusEl.text()).toBe('Synced: 14:28')
  })

  it('displays "Offline" when app is offline', async () => {
    const appStore = useAppStore()
    appStore.isOnline = false
    appStore.isSyncing = false
    appStore.lastSyncAt = '14:28'

    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })

    const wrapper = mount(HomeView, {
      global: {
        plugins: [router],
      },
    })

    const statusEl = wrapper.find('.home-header .status')
    expect(statusEl.text()).toBe('Offline')
  })

  it('formats lastSyncAt with HH:mm via appStore.setLastSyncAt', () => {
    const appStore = useAppStore()
    const fixedDate = new Date(2026, 11, 17, 14, 28, 45)
    appStore.setLastSyncAt(fixedDate)
    expect(appStore.lastSyncAt).toBe('14:28')
  })
})
