<template>
  <div class="driver-change-container">
    <div class="driver-change-card">
      <div class="header-section">
        <div class="brand">
          <BrandLogo />
        </div>
        <div class="header-right">
          <button type="button" class="btn-home" @click="goHome">
            <span>🏠</span>
            Home
          </button>
        </div>
      </div>

      <div class="content-section section">
        <h3>CHANGE DRIVER</h3>

        <div v-if="currentLoad" class="details-content load-card conversational-layout">
          <div class="detail-block">
            <p v-if="!showSecondaryConfirmation">
              Do you want to remove yourself as the driver of truck
              <span class="emphasized">{{ truckName }}</span>, hand the truck over to
              <span class="emphasized">{{ driverTakingOverDisplayName }}</span>?
            </p>
            <p v-else>Are you sure you want to remove yourself as the Driver of the truck?</p>
          </div>

          <div class="actions-row">
            <button type="button" class="action-btn" @click="handleYes">Yes</button>
            <button type="button" class="action-btn outline" @click="handleNo">No</button>
          </div>
        </div>

        <div v-else class="empty-state">No active load found to initiate driver change.</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import { useTripProgression } from '@/composables/useTripProgression'
import BrandLogo from '@/components/BrandLogo.vue'
import type { DriverRow, TruckRow } from '@/types/domain'

const router = useRouter()
const { currentLoad } = useTripProgression()

const takeoverDriver = ref<DriverRow | null>(null)
const truck = ref<TruckRow | null>(null)
const showSecondaryConfirmation = ref(false)

const truckName = computed(() => truck.value?.registration_number || truck.value?.name || 'Assigned Truck')

const driverTakingOverDisplayName = computed(() => {
  if (!takeoverDriver.value) return 'incoming driver'
  return takeoverDriver.value.username || 'incoming driver'
})

onMounted(async () => {
  if (currentLoad.value) {
    if (currentLoad.value.truck_id) {
      truck.value = (await db.trucks.get(currentLoad.value.truck_id)) || null
    }

    const takeoverLink = await db.load_order_drivers
      .where('load_order_id')
      .equals(currentLoad.value.id)
      .filter((dl) => dl.is_takeover_driver)
      .first()

    if (takeoverLink) {
      takeoverDriver.value = (await db.drivers.get(takeoverLink.driver_id)) || null
    }
  }
})

function goHome() {
  router.push('/')
}

function handleYes() {
  if (!showSecondaryConfirmation.value) {
    showSecondaryConfirmation.value = true
  } else {
    if (currentLoad.value) {
      router.push({
        path: '/driver-change/driver-change-sync',
        query: { loadId: currentLoad.value.id },
      })
    }
  }
}

function handleNo() {
  if (showSecondaryConfirmation.value) {
    showSecondaryConfirmation.value = false
  } else {
    router.push('/')
  }
}
</script>

<style scoped>
.driver-change-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.driver-change-card {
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

.btn-home {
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

.btn-home:hover {
  opacity: 0.8;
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

.emphasized {
  font-weight: 700;
  color: var(--primary-color);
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

.action-btn.outline {
  background: transparent;
  color: var(--text-color);
  border-color: var(--border-color);
}

.action-btn:hover {
  opacity: 0.9;
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}
</style>
