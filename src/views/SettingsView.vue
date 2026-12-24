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
          <button type="button" class="btn-logout" @click="handleLogoutClick">
            <span>🚪</span>
            Logout
          </button>
        </div>
      </div>

      <div class="content-section">
        <h1>Settings</h1>

        <!-- Profile Info -->
        <div v-if="profile" class="settings-group">
          <h3 class="section-label">Driver Profile</h3>
          <div class="setting-item profile-info">
            <div class="profile-name">{{ profile.full_name || profile.username }}</div>
            <div class="profile-detail">Tenant: {{ profile.tenant_name || 'Trucking Hero' }}</div>
            <div class="profile-detail">Email: {{ profile.email }}</div>
          </div>
        </div>

        <!-- Appearance -->
        <div class="settings-group">
          <h3 class="section-label">Appearance</h3>
          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-title">Dark Mode</div>
              <div class="setting-description">Toggle dark theme appearance</div>
            </div>
            <button
              type="button"
              class="btn-toggle"
              :class="{ active: isDark }"
              @click="toggleDarkMode"
            >
              {{ isDark ? '🌙 Dark' : '☀️ Light' }}
            </button>
          </div>
        </div>

        <!-- Application & PWA -->
        <div class="settings-group">
          <h3 class="section-label">Application</h3>

          <div class="setting-item" data-testid="pwa-install-row">
            <div class="setting-info">
              <div class="setting-title">
                {{ installState === 'installed' ? 'App Installed' : 'Install App' }}
              </div>
              <div v-if="installState === 'prompt'" class="setting-description">
                Install Trucking Hero on your home screen for quick offline access.
              </div>
              <div v-else-if="installState === 'ios'" class="setting-description">
                Tap Share → Add to Home Screen in Safari to install Trucking Hero.
              </div>
              <div v-else-if="installState === 'manual'" class="setting-description">
                Use your browser menu → Install app or Add to Home Screen to install Trucking Hero.
              </div>
              <div v-else class="setting-description">
                Trucking Hero is installed on this device.
              </div>
            </div>
            <button
              v-if="installState === 'prompt'"
              type="button"
              class="btn-install"
              @click="promptInstall"
            >
              📲 Install
            </button>
            <span v-else-if="installState === 'installed'" class="install-status-badge">
              ✓ Installed
            </span>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-title">Sync Status</div>
              <div class="setting-description">
                {{ appStore.isOnline ? 'Online' : 'Offline' }} • Last sync: {{ appStore.lastSyncAt || 'Not yet' }}
              </div>
            </div>
            <button
              type="button"
              class="btn-sync"
              :disabled="appStore.isSyncing"
              @click="triggerSync"
            >
              🔄 {{ appStore.isSyncing ? 'Syncing...' : 'Sync Now' }}
            </button>
          </div>
        </div>

        <!-- Troubleshooting & Diagnostics (Decision 3) -->
        <div class="settings-group">
          <h3 class="section-label">Troubleshooting & Diagnostics</h3>
          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-title">Diagnostics Bundle</div>
              <div class="setting-description">
                Share sanitized local logs and sync diagnostics with technical support.
              </div>
            </div>
            <button
              type="button"
              class="btn-diagnostics"
              :disabled="isExportingDiagnostics"
              @click="shareDiagnostics"
            >
              📤 {{ isExportingDiagnostics ? 'Exporting...' : 'Share Diagnostics' }}
            </button>
          </div>
        </div>

        <div class="version-footer">
          Current version: {{ appVersion }}
        </div>
      </div>
    </div>

    <!-- Logout Confirmation Modal -->
    <div v-if="showLogoutModal" class="modal-overlay">
      <div class="modal-content">
        <h3>Confirm Logout</h3>
        <p v-if="hasPendingSync" class="warning-text">
          ⚠️ ATTENTION: You have pending offline items waiting to sync. If you log out now, ensure you log back in with the same account to prevent data loss.
        </p>
        <p v-else>Are you sure you want to log out?</p>

        <div class="modal-actions">
          <button type="button" class="btn-cancel" @click="showLogoutModal = false">Cancel</button>
          <button type="button" class="btn-confirm-logout" @click="confirmLogout">Logout</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import { useDarkMode } from '@/composables/useDarkMode'
import { usePwaInstall } from '@/composables/usePwaInstall'
import { useSync } from '@/composables/useSync'
import { useAppStore } from '@/stores/app'
import { authService } from '@/services/authService'
import { diagnosticsService } from '@/services/diagnosticsService'
import BrandLogo from '@/components/BrandLogo.vue'
import type { UserProfileRow } from '@/types/domain'

const router = useRouter()
const appStore = useAppStore()
const { sync } = useSync()
const { isDark, toggleDarkMode } = useDarkMode()
const { installState, triggerInstall } = usePwaInstall()

const profile = ref<UserProfileRow | null>(null)
const showLogoutModal = ref(false)
const hasPendingSync = ref(false)
const isExportingDiagnostics = ref(false)
const appVersion = import.meta.env.VITE_APP_VERSION || '1.0.0'

onMounted(async () => {
  profile.value = (await db.user_profile.get('current')) || null
})

function goHome() {
  router.push('/')
}

async function triggerSync() {
  await sync('manual')
}

async function handleLogoutClick() {
  const pendingCount = await db.sync_queue.where('status').equals('pending').count()
  hasPendingSync.value = pendingCount > 0
  showLogoutModal.value = true
}

async function confirmLogout() {
  showLogoutModal.value = false
  await authService.signOut()
  appStore.resetSyncStatus()
  router.push('/login')
}

async function shareDiagnostics() {
  isExportingDiagnostics.value = true
  try {
    const result = await diagnosticsService.exportDiagnostics()
    if (result.shared) {
      appStore.showToast('Diagnostics shared successfully', 'success')
    } else if (result.downloaded) {
      appStore.showToast('Diagnostics bundle downloaded', 'success')
    }
  } catch (err: unknown) {
    console.error('Failed to export diagnostics:', err)
    appStore.showToast('Failed to export diagnostics', 'error')
  } finally {
    isExportingDiagnostics.value = false
  }
}

async function promptInstall() {
  const outcome = await triggerInstall()
  if (outcome === 'accepted') {
    appStore.showToast('App installation started', 'success')
  }
}
</script>

<style scoped>
.page-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.page-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.header-section {
  padding: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-color);
}

.brand {
  display: flex;
  align-items: center;
}

.header-right {
  display: flex;
  gap: 0.5rem;
}

.btn-home,
.btn-logout {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.75rem;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s;
  background: var(--background-color);
  border: 1px solid var(--border-color);
  color: var(--text-color);
  cursor: pointer;
}

.content-section {
  padding: 1.25rem;
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.settings-group {
  margin-bottom: 1.5rem;
}

.section-label {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
}

.setting-item {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 1rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 0.5rem;
}

.profile-info {
  flex-direction: column;
  align-items: flex-start;
  gap: 0.25rem;
}

.profile-name {
  font-weight: 700;
  font-size: 1.125rem;
  color: var(--text-color);
}

.profile-detail {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.setting-info {
  flex: 1;
}

.setting-title {
  font-weight: 600;
  color: var(--text-color);
  margin-bottom: 0.25rem;
}

.setting-description {
  font-size: 0.875rem;
  color: var(--text-muted);
}

.btn-toggle,
.btn-install,
.btn-sync,
.btn-diagnostics {
  padding: 0.5rem 1rem;
  border-radius: 6px;
  border: 1px solid var(--border-color);
  background: var(--card-background);
  color: var(--text-color);
  font-weight: 600;
  font-size: 0.875rem;
  cursor: pointer;
  white-space: nowrap;
}

.btn-diagnostics {
  background: var(--primary-color);
  color: white;
  border: none;
}

.install-status-badge {
  padding: 0.4rem 0.75rem;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--success-color, #16a34a);
  background: var(--card-background);
  border: 1px solid var(--border-color);
  white-space: nowrap;
}

.version-footer {
  text-align: center;
  font-size: 0.875rem;
  color: var(--text-muted);
  margin-top: 2rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border-color);
}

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
  border-radius: 12px;
  padding: 1.5rem;
  width: 100%;
  max-width: 400px;
  text-align: center;
}

.warning-text {
  color: #ef4444;
  font-size: 0.875rem;
  margin: 1rem 0;
  text-align: left;
}

.modal-actions {
  display: flex;
  gap: 1rem;
  margin-top: 1.5rem;
}

.btn-cancel {
  flex: 1;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  background: none;
  color: var(--text-color);
  border-radius: 8px;
  cursor: pointer;
}

.btn-confirm-logout {
  flex: 1;
  padding: 0.75rem;
  background: #ef4444;
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}
</style>
