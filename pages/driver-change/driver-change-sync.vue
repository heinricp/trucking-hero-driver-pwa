<template>
  <div class="driver-change-sync-container">
    <div class="driver-change-sync-card">
      <div class="header-section">
        <div class="brand">
          <BrandLogo />
        </div>
      </div>

      <div class="content-section section">
        <h3>DRIVER CHANGE SYNC STATUS</h3>
        
        <div class="details-content load-card conversational-layout">
          <div class="detail-block">
            <p>{{ statusMessage }}</p>
          </div>

          <div v-if="syncPhase === 'offline'" class="actions-row">
            <button class="action-btn" @click="goHome">Return to Home</button>
          </div>
          
          <div v-if="syncPhase !== 'offline' && syncPhase !== 'complete'" class="loader-container">
            <div class="spinner"></div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useSync } from '~/composables/useSync'

const router = useRouter()
const { processSyncQueue, syncLoads } = useSync()

const syncPhase = ref<'phase1' | 'phase2' | 'offline' | 'complete'>('phase1')
const isOnline = ref(true)

if (typeof window !== 'undefined') {
  isOnline.value = navigator.onLine
}

const statusMessage = computed(() => {
  if (!isOnline.value) {
    return "You are currently offline. Your driver change has been saved locally and will finalize automatically once your connection returns."
  }

  switch (syncPhase.value) {
    case 'phase1':
      return "Hang tight while your driver change is confirmed..."
    case 'phase2':
      return "Nearly there, just finalizing the change..."
    case 'offline':
      return "You are currently offline. Your driver change has been saved locally and will finalize automatically once your connection returns."
    case 'complete':
      return "All set! Redirecting you home..."
    default:
      return ""
  }
})

function updateOnlineStatus() {
  if (typeof window !== 'undefined') {
    isOnline.value = navigator.onLine
    if (!isOnline.value) {
      syncPhase.value = 'offline'
    } else if (syncPhase.value === 'offline') {
      // Restart sync if it was offline
      syncPhase.value = 'phase1'
      startSync()
    }
  }
}

async function startSync() {
  if (!isOnline.value) {
    syncPhase.value = 'offline'
    return
  }

  try {
    // Phase 1: Push Local Changes
    syncPhase.value = 'phase1'
    await processSyncQueue()

    // Phase 2: Fetch Airtable Automation Results
    syncPhase.value = 'phase2'
    // We add a small delay to allow Airtable automation to run
    await new Promise(resolve => setTimeout(resolve, 3000))
    await syncLoads(true) // force sync to ensure we fetch

    syncPhase.value = 'complete'
    setTimeout(() => {
      router.push('/')
    }, 1500)
  } catch (err) {
    console.error('Sync failed:', err)
    // If it's a network error, it will be handled by the 'online' listener
    // For other errors, we might want to stay in 'offline' state to allow retry or return home
    syncPhase.value = 'offline' 
  }
}

function goHome() {
  router.push('/')
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener('online', updateOnlineStatus)
    window.addEventListener('offline', updateOnlineStatus)
    
    if (!navigator.onLine) {
      syncPhase.value = 'offline'
    } else {
      startSync()
    }
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', updateOnlineStatus)
    window.removeEventListener('offline', updateOnlineStatus)
  }
})
</script>

<style scoped>
.driver-change-sync-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.driver-change-sync-card {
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

.content-section {
  padding: 1.25rem;
}

.section h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  margin-bottom: 0.75rem;
}

.load-card {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 1.25rem;
}

.details-content {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  text-align: center;
}

.detail-block p {
  margin: 0;
  line-height: 1.5;
  color: var(--text-muted);
  font-size: 1.1rem;
}

.actions-row {
  display: flex;
  justify-content: center;
  margin-top: 1rem;
}

.action-btn {
  padding: 0.75rem 1.5rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
}

.loader-container {
  display: flex;
  justify-content: center;
  padding: 1rem;
}

.spinner {
  width: 40px;
  height: 40px;
  border: 4px solid var(--border-color);
  border-top: 4px solid var(--primary-color);
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

@keyframes spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
</style>
