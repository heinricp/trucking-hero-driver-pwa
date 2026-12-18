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
        </div>
      </div>

      <div class="content-section">
        <h1>Recent History</h1>

        <div v-if="loading" class="loading-state">Loading history...</div>

        <div v-else class="history-list">
          <div
            v-for="item in combinedHistory"
            :key="item.id"
            class="history-card"
          >
            <div class="card-header">
              <span :class="['type-tag', getTagClass(item.type)]">
                {{ getTagLabel(item.type) }}
              </span>
              <span class="date">{{ formatDate(item.date) }}</span>
            </div>

            <div class="card-body">
              <template v-if="item.type === 'FUEL' || item.type === 'EXPENSE'">
                <div class="info-row">
                  <span class="label">Truck:</span>
                  <span class="value">{{ item.truckName || 'N/A' }}</span>
                </div>
              </template>

              <template v-if="item.type === 'FUEL'">
                <div class="info-row">
                  <span class="label">Location:</span>
                  <span class="value">{{ item.locationName || 'N/A' }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Liters:</span>
                  <span class="value">{{ item.litersPumped || 'N/A' }} L</span>
                </div>
              </template>

              <template v-else-if="item.type === 'EXPENSE'">
                <div class="info-row">
                  <span class="label">Expense:</span>
                  <span class="value">{{ item.expenseName || 'N/A' }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Amount:</span>
                  <span class="value">R {{ item.amount?.toFixed(2) || 'N/A' }}</span>
                </div>
              </template>

              <template v-else-if="item.type === 'STATUS_CHANGE'">
                <div class="info-row">
                  <span class="label">Load Ref:</span>
                  <span class="value">#{{ item.loadOrderNumber }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Update:</span>
                  <span class="value">{{ item.prevStatus }} → {{ item.newStatus }}</span>
                </div>
              </template>

              <template v-else-if="item.type === 'PICKUP_SUMMARY'">
                <div class="info-row">
                  <span class="label">Load Ref:</span>
                  <span class="value">#{{ item.loadOrderNumber }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Status:</span>
                  <span class="value">Pickup Completed</span>
                </div>
              </template>

              <template v-else-if="item.type === 'DROPOFF_SUMMARY'">
                <div class="info-row">
                  <span class="label">Load Ref:</span>
                  <span class="value">#{{ item.loadOrderNumber }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Status:</span>
                  <span class="value">Dropoff Completed</span>
                </div>
              </template>

              <template v-else-if="item.type === 'LOAD'">
                <div class="info-row">
                  <span class="label">Load Ref:</span>
                  <span class="value">#{{ item.loadOrderNumber }}</span>
                </div>
                <div class="info-row">
                  <span class="label">Status:</span>
                  <span class="value">{{ item.statusLabel }}</span>
                </div>
              </template>

              <template v-else-if="item.type === 'MESSAGE'">
                <div class="info-row">
                  <span class="label">Note:</span>
                  <span class="value">{{ item.messageText }}</span>
                </div>
              </template>

              <div class="status-row">
                <div class="status-indicator">
                  <span class="status-label">Sync:</span>
                  <span :class="['badge', item.syncState === 'synced' ? 'badge-uploaded' : 'badge-pending']">
                    {{ item.syncState === 'synced' ? 'Synced' : 'Pending' }}
                  </span>
                </div>
                <div v-if="item.viewRoute" class="actions">
                  <button type="button" class="btn-view" @click="viewDetail(item)">
                    View
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="combinedHistory.length === 0" class="empty-state">
            No recent history records found.
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { db } from '@/db'
import BrandLogo from '@/components/BrandLogo.vue'

interface HistoryItem {
  id: string
  type: 'FUEL' | 'EXPENSE' | 'LOAD' | 'MESSAGE' | 'STATUS_CHANGE' | 'PICKUP_SUMMARY' | 'DROPOFF_SUMMARY'
  date: string
  truckName?: string
  locationName?: string
  litersPumped?: number
  expenseName?: string
  amount?: number
  loadOrderNumber?: number
  statusLabel?: string
  prevStatus?: string
  newStatus?: string
  messageText?: string
  syncState: 'synced' | 'pending' | 'orphaned' | 'failed'
  viewRoute?: { path: string; query: Record<string, string> }
}

const router = useRouter()
const combinedHistory = ref<HistoryItem[]>([])
const loading = ref(true)

onMounted(async () => {
  const [expenses, loads, messages, events, trucks, locations, expenseTypes] = await Promise.all([
    db.expenses.toArray(),
    db.load_orders.toArray(),
    db.load_order_messages.toArray(),
    db.load_events.toArray(),
    db.trucks.toArray(),
    db.locations.toArray(),
    db.expense_types.toArray(),
  ])

  const tMap = new Map(trucks.map((t) => [t.id, t.registration_number || t.name]))
  const lMap = new Map(locations.map((l) => [l.id, l.name]))
  const etMap = new Map(expenseTypes.map((et) => [et.id, et.name]))

  const items: HistoryItem[] = []

  for (const exp of expenses) {
    if (exp.is_fuel_order) {
      if (exp.status !== 'Open Order') {
        items.push({
          id: `fuel_${exp.id}`,
          type: 'FUEL',
          date: exp.updated_on || exp.expense_date,
          truckName: exp.truck_id ? tMap.get(exp.truck_id) : 'N/A',
          locationName: exp.location_id ? lMap.get(exp.location_id) : 'N/A',
          litersPumped: exp.litres_pumped || undefined,
          syncState: exp.sync_state,
          viewRoute: { path: '/fuel-expense/fuel-order', query: { orderId: exp.id } },
        })
      }
    } else {
      items.push({
        id: `exp_${exp.id}`,
        type: 'EXPENSE',
        date: exp.updated_on || exp.expense_date,
        truckName: exp.truck_id ? tMap.get(exp.truck_id) : 'N/A',
        expenseName: exp.expense_type_id ? etMap.get(exp.expense_type_id) : 'Expense',
        amount: exp.amount_incl_vat,
        syncState: exp.sync_state,
        viewRoute: { path: '/expenses/expense-view', query: { id: exp.id } },
      })
    }
  }

  for (const ev of events) {
    if (ev.event_type === 'STATUS_CHANGE') {
      items.push({
        id: `event_${ev.id}`,
        type: 'STATUS_CHANGE',
        date: ev.created_at,
        loadOrderNumber: ev.load_order_number,
        prevStatus: ev.prev_status,
        newStatus: ev.new_status,
        syncState: ev.sync_state,
      })
    } else if (ev.event_type === 'PICKUP_SUMMARY') {
      items.push({
        id: `event_${ev.id}`,
        type: 'PICKUP_SUMMARY',
        date: ev.created_at,
        loadOrderNumber: ev.load_order_number,
        statusLabel: 'Pickup Completed',
        syncState: ev.sync_state,
        viewRoute: {
          path: '/load-status/summary-view',
          query: { id: ev.load_order_id, type: 'PICKUP_SUMMARY' },
        },
      })
    } else if (ev.event_type === 'DROPOFF_SUMMARY') {
      items.push({
        id: `event_${ev.id}`,
        type: 'DROPOFF_SUMMARY',
        date: ev.created_at,
        loadOrderNumber: ev.load_order_number,
        statusLabel: 'Dropoff Completed',
        syncState: ev.sync_state,
        viewRoute: {
          path: '/load-status/summary-view',
          query: { id: ev.load_order_id, type: 'DROPOFF_SUMMARY' },
        },
      })
    }
  }

  for (const l of loads) {
    if (l.trip_status_name === 'Done with trip') {
      // Only include fallback load entry if no DROPOFF_SUMMARY event already logged for this load
      const hasDropoffEvent = events.some(
        (e) => e.load_order_id === l.id && e.event_type === 'DROPOFF_SUMMARY',
      )
      if (!hasDropoffEvent) {
        items.push({
          id: `load_${l.id}`,
          type: 'LOAD',
          date: l.updated_on,
          loadOrderNumber: l.load_order_number,
          statusLabel: l.trip_status_name,
          syncState: l.sync_state,
          viewRoute: { path: '/load-status/summary-view', query: { id: l.id } },
        })
      }
    }
  }

  for (const m of messages) {
    items.push({
      id: `msg_${m.id}`,
      type: 'MESSAGE',
      date: m.created_on,
      messageText: m.message_text,
      syncState: 'synced',
    })
  }

  combinedHistory.value = items.sort((a, b) => b.date.localeCompare(a.date))
  loading.value = false
})

function goHome() {
  router.push('/')
}

function viewDetail(item: HistoryItem) {
  if (item.viewRoute) {
    router.push(item.viewRoute)
  }
}

function getTagLabel(type: string) {
  switch (type) {
    case 'FUEL':
      return 'Fuel Order'
    case 'EXPENSE':
      return 'Expense'
    case 'STATUS_CHANGE':
      return 'LOAD STATUS'
    case 'PICKUP_SUMMARY':
    case 'DROPOFF_SUMMARY':
    case 'LOAD':
      return 'LOAD SUMMARY'
    case 'MESSAGE':
      return 'Note'
    default:
      return type
  }
}

function getTagClass(type: string) {
  switch (type) {
    case 'FUEL':
      return 'tag-fuel'
    case 'EXPENSE':
      return 'tag-expense'
    case 'STATUS_CHANGE':
      return 'tag-status'
    case 'PICKUP_SUMMARY':
    case 'DROPOFF_SUMMARY':
    case 'LOAD':
      return 'tag-summary'
    case 'MESSAGE':
      return 'tag-message'
    default:
      return ''
  }
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return 'N/A'
  try {
    const d = new Date(dateStr)
    return isNaN(d.getTime()) ? dateStr : d.toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return dateStr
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

.content-section {
  padding: 1.25rem;
}

.content-section h1 {
  font-size: 1.5rem;
  font-weight: 700;
  color: var(--text-color);
  margin-bottom: 1.5rem;
}

.loading-state,
.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.history-card {
  background: var(--background-color);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 1rem;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
}

.type-tag {
  font-size: 0.75rem;
  font-weight: 700;
  text-transform: uppercase;
  padding: 0.2rem 0.5rem;
  border-radius: 4px;
}

.tag-fuel {
  background: #dbeafe;
  color: #1e40af;
}

.tag-expense {
  background: #fef3c7;
  color: #92400e;
}

.tag-status {
  background: #e0f2fe;
  color: #0369a1;
}

.tag-summary {
  background: #dcfce7;
  color: #15803d;
}

.tag-load {
  background: #d1fae5;
  color: #065f46;
}

.tag-message {
  background: #e0e7ff;
  color: #3730a3;
}

.date {
  font-size: 0.75rem;
  color: var(--text-muted);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.info-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.875rem;
}

.info-row .label {
  color: var(--text-muted);
}

.info-row .value {
  font-weight: 600;
  color: var(--text-color);
}

.status-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.5rem;
  padding-top: 0.5rem;
  border-top: 1px solid var(--border-color);
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.75rem;
}

.status-label {
  color: var(--text-muted);
}

.badge {
  display: inline-block;
  padding: 0.2rem 0.5rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  font-weight: 600;
}

.badge-uploaded {
  background: #10b981;
  color: white;
}

.badge-pending {
  background: #f59e0b;
  color: white;
}

.btn-view {
  padding: 0.25rem 0.75rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 6px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
}
</style>
