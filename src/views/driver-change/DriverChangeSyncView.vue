<template>
  <div class="sync-status-container">
    <div class="sync-status-card">
      <div class="header-section">
        <div class="brand">
          <BrandLogo />
        </div>
      </div>

      <div class="content-section section">
        <h3>DRIVER CHANGE STATUS</h3>

        <div class="details-content load-card conversational-layout">
          <div class="detail-block">
            <p>{{ statusMessage }}</p>
          </div>

          <div v-if="syncPhase === 'offline'" class="actions-row">
            <button type="button" class="action-btn" @click="goHome">Return to Home</button>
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
import { useRoute, useRouter } from 'vue-router'
import { useSync } from '@/composables/useSync'
import BrandLogo from '@/components/BrandLogo.vue'

const route = useRoute()
const router = useRouter()
const { enqueueDriverHandover, processSyncQueue, sync } = useSync()

const syncPhase = ref<'phase1' | 'phase2' | 'offline' | 'complete'>('phase1')
const isOnline = ref(typeof window !== 'undefined' ? navigator.onLine : true)

const statusMessage = computed(() => {
  if (!isOnline.value) {
    return 'You are currently offline. Your driver change has been saved locally and will finalize automatically once your connection returns.'
  }

  switch (syncPhase.value) {
    case 'phase1':
      return 'Hang tight while your driver change is confirmed...'
    case 'phase2':
      return 'Nearly there, just finalizing the change...'
    case 'offline':
      return 'You are currently offline. Your driver change has been saved locally and will finalize automatically once your connection returns.'
    case 'complete':
      return 'All set! Redirecting you home...'
    default:
      return ''
  }
})

function updateOnlineStatus() {
  if (typeof window !== 'undefined') {
    isOnline.value = navigator.onLine
    if (!isOnline.value) {
      syncPhase.value = 'offline'
    } else if (syncPhase.value === 'offline') {
      syncPhase.value = 'phase1'
      void startSync()
    }
  }
}

async function startSync() {
  const loadId = (route.query.loadId as string) || ''
  if (!loadId) {
    router.push('/')
    return
  }

  try {
    await enqueueDriverHandover(loadId)

    if (!isOnline.value) {
      syncPhase.value = 'offline'
      return
    }

    syncPhase.value = 'phase1'
    await processSyncQueue()

    syncPhase.value = 'phase2'
    await sync('handover')

    syncPhase.value = 'complete'
    setTimeout(() => {
      router.push('/')
    }, 1500)
  } catch (err) {
    console.error('Handover sync failed:', err)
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
  }
  void startSync()
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', updateOnlineStatus)
    window.removeEventListener('offline', updateOnlineStatus)
  }
})
</script>

<style scoped>
.sync-status-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.sync-status-card {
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
  margin-bottom: 1rem;
}

.load-card {
  background: var(--background-color);
  border-radius: 12px;
  padding: 1.25rem;
  border: 1px solid var(--border-color);
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.detail-block p {
  margin: 0;
  font-size: 1.125rem;
  line-height: 1.5;
  color: var(--text-color);
}

.actions-row {
  display: flex;
  gap: 1rem;
  margin-top: 0.5rem;
}

.action-btn {
  flex: 1;
  padding: 0.875rem;
  border-radius: 8px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  background: var(--primary-color);
  color: white;
  border: 1px solid var(--primary-color);
}

.action-btn:hover {
  opacity: 0.9;
}

.loader-container {
  display: flex;
  justify-content: center;
  padding: 1.5rem 0;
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
  0% {
    transform: rotate(0deg);
  }
  100% {
    transform: rotate(360deg);
  }
}
</style>
