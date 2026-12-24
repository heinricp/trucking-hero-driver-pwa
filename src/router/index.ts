import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { db } from '../db'
import { supabase } from '../lib/supabase'

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('../views/HomeView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('../views/LoginView.vue'),
    meta: { guestOnly: true },
  },
  {
    path: '/session-expired',
    name: 'session-expired',
    component: () => import('../views/SessionExpiredView.vue'),
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('../views/SettingsView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/load-details',
    name: 'load-details',
    component: () => import('../views/LoadDetailsView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/add-note',
    name: 'add-note',
    component: () => import('../views/AddNoteView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/auth/verify',
    name: 'auth-verify',
    component: () => import('../views/auth/VerifyAuthView.vue'),
  },
  {
    path: '/load-status/load-status-pickup',
    name: 'load-status-pickup',
    component: () => import('../views/load-status/LoadStatusPickupView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/load-status/load-status-dropoff',
    name: 'load-status-dropoff',
    component: () => import('../views/load-status/LoadStatusDropoffView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/load-status/summary-view',
    name: 'summary-view',
    component: () => import('../views/load-status/SummaryView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/driver-change/initiate-driver-change',
    name: 'initiate-driver-change',
    component: () => import('../views/driver-change/InitiateDriverChangeView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/driver-change/driver-change-sync',
    name: 'driver-change-sync',
    component: () => import('../views/driver-change/DriverChangeSyncView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/fuel-expense/select-truck',
    name: 'select-truck',
    component: () => import('../views/fuel-expense/SelectTruckView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/fuel-expense/truck-orders',
    name: 'truck-orders',
    component: () => import('../views/fuel-expense/TruckOrdersView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/fuel-expense/fuel-order',
    name: 'fuel-order',
    component: () => import('../views/fuel-expense/FuelOrderView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/fuel-expense/complete-order',
    name: 'complete-order',
    component: () => import('../views/fuel-expense/CompleteOrderView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/fuel-expense/fuel-order-hist',
    name: 'fuel-order-hist',
    component: () => import('../views/fuel-expense/FuelOrderHistView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/expenses/expense-add',
    name: 'expense-add',
    component: () => import('../views/expenses/ExpenseAddView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/expenses/expense-view',
    name: 'expense-view',
    component: () => import('../views/expenses/ExpenseView.vue'),
    meta: { requiresAuth: true },
  },
  {
    path: '/history/history-view',
    name: 'history-view',
    component: () => import('../views/history/HistoryView.vue'),
    meta: { requiresAuth: true },
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

router.beforeEach(async (to) => {
  const profile = await db.user_profile.get('current')
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true

  // If navigating to guest-only route when profile exists locally
  if (to.meta.guestOnly && profile) {
    if (to.query.reauth === '1') {
      return true
    }
    if (!isOnline) {
      return '/'
    }
    try {
      const { data: sessionData, error } = await supabase.auth.getSession()
      if (!error && sessionData?.session) {
        return '/'
      }
    } catch {
      // Treat unreadable session while online as needing re-login
    }
    return true
  }

  // If route requires auth
  if (to.meta.requiresAuth) {
    if (!profile) {
      return { path: '/login', query: { redirect: to.fullPath } }
    }

    // Offline Session Guard (Section 2.2 / Guideline 3.3):
    // If db.user_profile exists and !navigator.onLine, ALWAYS allow navigation to offline screens.
    if (!isOnline) {
      return true
    }

    // If online, check session validity. If terminal refresh error -> /session-expired
    try {
      const { data: sessionData, error } = await supabase.auth.getSession()
      if (error && 'status' in error && (error.status === 400 || error.status === 401)) {
        return '/session-expired'
      }
      if (!sessionData?.session) {
        const { error: refreshErr } = await supabase.auth.refreshSession()
        if (
          refreshErr &&
          'status' in refreshErr &&
          (refreshErr.status === 400 || refreshErr.status === 401)
        ) {
          return '/session-expired'
        }
      }
    } catch {
      // In case of network glitch while online, keep driver logged in offline
      return true
    }
  }

  return true
})

export default router
