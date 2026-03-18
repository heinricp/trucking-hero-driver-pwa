<template>
  <div class="page-container">
    <div class="page-card">
      <div class="header-section">
        <div class="brand">
          <BrandLogo />
        </div>
        <div class="header-right">
          <button type="button" class="btn-home" @click="goHome">
            <span>🏠</span>
            Home
          </button>
          <button type="button" class="btn-logout" @click="handleLogout">
            <span>🚪</span>
            Logout
          </button>
        </div>
      </div>

      <div class="content-section">
        <h1>Settings</h1>

        <div class="settings-group">
          <h3 class="section-label">Appearance</h3>
          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-title">Theme</div>
              <div class="setting-description">Customize how the app looks on your device.</div>
            </div>
            <select v-model="mode" class="theme-select">
              <option value="auto">System Default</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>

        <div class="settings-group">
          <h3 class="section-label">Application</h3>
          
          <!-- Install App Logic -->
          <div v-if="!appStore.isInstalled" class="setting-item">
            <div class="setting-info">
              <div class="setting-title">Install App</div>
              <div class="setting-description">Install Trucking Hero on your home screen for better experience.</div>
              <div v-if="!appStore.canInstall" class="manual-install-hint">
                If the button is not responding, the app can also be installed using the option in the URL bar or your browser's menu.
              </div>
            </div>
            <button 
              @click="installApp" 
              class="btn-install"
            >
              📲 Install
            </button>
          </div>
          
          <div v-if="showManualHint" class="manual-hint">
            <p>If the install prompt didn't appear, you can install it manually via your browser menu (usually "Install App" or "Add to Home screen").</p>
          </div>

          <!-- Already installed state -->
          <div v-if="appStore.isInstalled" class="setting-item">
            <div class="setting-info">
              <div class="setting-title">App Installed</div>
              <div class="setting-description">You are using the installed version of the app.</div>
            </div>
            <span class="status-badge success">✅ Installed</span>
          </div>

        </div>

        <div v-if="syncMessage" class="sync-status-msg" :class="syncStatus">
          {{ syncMessage }}
        </div>

        <div class="version-footer">
          Current version: {{ appVersion }}
        </div>
      </div>
    </div>

    <!-- Simple Logout Confirmation Modal -->
    <div v-if="showLogoutModal" class="modal-overlay">
      <div class="modal-content">
        <h3>Confirm Logout</h3>
        <p v-if="hasPendingSync" class="warning-text">
          ⚠️ ATTENTION: Logout is blocked because there are pending items that have not been synced to the server yet. Please ensure you have an active internet connection to complete the synchronization before logging out to prevent data loss.
        </p>
        <p v-else-if="syncFailed">
          The last data sync failed. If you continue to log out, data may be lost. Are you sure you want to log out?
        </p>
        <p v-else>
          Are you sure you want to log out?
        </p>
        
        <div class="modal-actions">
          <button class="btn-cancel" @click="showLogoutModal = false" :disabled="isSyncing">Cancel</button>
          <button class="btn-confirm-logout" @click="confirmLogout" :disabled="isSyncing || hasPendingSync">
            {{ syncFailed ? 'Logout Anyway' : 'Logout' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '~/utils/db'
import { useDb, clearDatabase } from '~/composables/useDb'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'
import { useDarkMode } from '~/composables/useDarkMode'

const router = useRouter()
const config = useRuntimeConfig()
const appStore = useAppStore()
const { syncLoads, isSyncing } = useSync()
const { mode } = useDarkMode()

const appVersion = config.public.appVersion

// PWA Install Logic
const showManualHint = ref(false)

// Logout Logic
const showLogoutModal = ref(false)
const syncFailed = ref(false)
const hasPendingSync = ref(false)
const syncMessage = ref('')
const syncStatus = ref('')

onMounted(() => {
  // Check if already installed
  if (typeof window !== 'undefined') {
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone === true) {
      appStore.setIsInstalled(true)
    }
  }
})

const goHome = () => {
  router.push('/')
}

const installApp = async () => {
  if (!appStore.deferredPrompt) {
    showManualHint.value = true
    return
  }
  
  try {
    appStore.deferredPrompt.prompt()
    const { outcome } = await appStore.deferredPrompt.userChoice
    if (outcome === 'accepted') {
      appStore.setIsInstalled(true)
      appStore.setDeferredPrompt(null)
    }
  } catch (error) {
    console.error('PWA Install Error:', error)
    showManualHint.value = true
  }
}

const handleLogout = async () => {
  syncMessage.value = 'Attempting to sync data before logout...'
  syncStatus.value = 'info'
  hasPendingSync.value = false
  
  try {
    // Attempt sync
    await syncLoads()
    syncFailed.value = false
    syncMessage.value = 'Sync successful.'
    syncStatus.value = 'success'
  } catch (error) {
    console.error('Sync failed before logout:', error)
    syncFailed.value = true
    syncMessage.value = 'Sync failed. Unsaved data may be lost.'
    syncStatus.value = 'error'
  }

  // After sync attempt, check if there are still pending items in the sync queue
  try {
    const pendingCount = await db.syncQueue.where('status').equals('pending').count()
    if (pendingCount > 0) {
      hasPendingSync.value = true
      syncMessage.value = `Logout blocked: ${pendingCount} items are still pending sync. Please check your connection.`
      syncStatus.value = 'error'
    }
  } catch (err) {
    console.error('Error checking sync queue:', err)
  }
  
  showLogoutModal.value = true
}

const confirmLogout = async () => {
  if (hasPendingSync.value) {
    syncMessage.value = 'Cannot logout while unsynced data exists.'
    syncStatus.value = 'error'
    return
  }

  if (process.client) {
    try {
      localStorage.removeItem('hero_token')
      localStorage.removeItem('hero_token_ts')
      localStorage.removeItem('vueuse-color-scheme')
      appStore.setBackgroundSyncStarted(false)
      appStore.setIsSyncSuspended(false)
      appStore.resetSyncStatus()
      await clearDatabase()
    } catch (e) {
      console.error('Error during logout:', e)
    }
  }
  router.push('/login')
}
</script>

<style scoped>
.page-container {
  min-height: 100vh;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 1rem;
  background: var(--background-color);
}

.page-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  padding: 1.25rem;
  border: 1px solid var(--border-color);
}

.header-section {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 2rem;
  border-bottom: 1px solid var(--border-color);
  padding-bottom: 1rem;
}

.brand {
  display: flex;
  align-items: center;
}

.header-right {
  display: flex;
  gap: 0.75rem;
}

.btn-home, .btn-logout {
  background: var(--card-background);
  border: 1px solid var(--border-color);
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  font-size: 0.875rem;
  color: var(--text-color);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  transition: background 0.2s;
}

.btn-home:hover, .btn-logout:hover {
  background: var(--background-color);
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.settings-group {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 1rem;
  margin-bottom: 1.5rem;
}

.section-label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  color: var(--text-muted);
  margin-bottom: 1rem;
  letter-spacing: 0.05em;
}

.setting-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.setting-info {
  flex: 1;
}

.setting-title {
  font-weight: 600;
  color: var(--text-color);
}

.setting-description {
  font-size: 0.875rem;
  color: var(--text-muted);
  margin-top: 0.25rem;
}

.theme-select {
  padding: 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--card-background);
  color: var(--text-color);
  font-size: 0.875rem;
  outline: none;
}

.manual-install-hint {
  font-size: 0.75rem;
  color: var(--primary-color);
  margin-top: 0.5rem;
  font-style: italic;
  line-height: 1.25;
}

.btn-install {
  background: var(--primary-color);
  color: white;
  border: none;
  padding: 0.5rem 1rem;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

.btn-install:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.status-badge {
  font-size: 0.875rem;
  font-weight: 600;
  padding: 0.25rem 0.75rem;
  border-radius: 9999px;
}

.status-badge.success {
  background: #dcfce7;
  color: #166534;
}

.version-footer {
  margin-top: 1rem;
  font-size: 0.875rem;
  color: var(--text-muted);
}

.manual-hint {
  margin-top: 1rem;
  padding: 0.75rem;
  background: var(--card-background);
  border-left: 4px solid var(--primary-color);
  border-radius: 4px;
  font-size: 0.875rem;
  color: var(--text-color);
}

.sync-status-msg {
  margin-top: 1rem;
  padding: 0.75rem;
  border-radius: 8px;
  font-size: 0.875rem;
}

.sync-status-msg.info {
  background: #eff6ff;
  color: #1e40af;
}

.sync-status-msg.success {
  background: #f0fdf4;
  color: #166534;
}

.sync-status-msg.error {
  background: #fef2f2;
  color: #991b1b;
}

/* Modal Styles */
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 1rem;
}

.modal-content {
  background: var(--card-background);
  padding: 1.5rem;
  border-radius: 12px;
  max-width: 400px;
  width: 100%;
  box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1);
  color: var(--text-color);
  border: 1px solid var(--border-color);
}

.modal-content h3 {
  font-size: 1.25rem;
  font-weight: 700;
  margin-bottom: 1rem;
}

.modal-content p {
  color: var(--text-muted);
  margin-bottom: 1.5rem;
}

.warning-text {
  color: #dc2626 !important;
  font-weight: 600;
  border: 2px solid #dc2626;
  padding: 0.75rem;
  border-radius: 8px;
  background-color: #fef2f2;
}

.modal-actions {
  display: flex;
  gap: 1rem;
  justify-content: flex-end;
}

.btn-cancel {
  padding: 0.5rem 1rem;
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  cursor: pointer;
  color: var(--text-color);
}

.btn-confirm-logout {
  padding: 0.5rem 1rem;
  background: #dc2626;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}

.btn-confirm-logout:hover {
  background: #b91c1c;
}

.btn-confirm-logout:disabled {
  background: #cbd5e1;
  cursor: not-allowed;
}

@media (max-width: 600px) {
  .page-card {
    border-radius: 0;
  }
}
</style>
