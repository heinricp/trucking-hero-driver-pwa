import { ref } from 'vue'
import { db } from '@/db'
import { syncService } from '@/services/syncService'
import { useAppStore } from '@/stores/app'
import type { DomainSyncOperation, SyncQueueItem } from '@/types/sync'
import type { LocalExpenseRow, LoadOrderMessageRow, PaymentMethod } from '@/types/domain'

export function useSync() {
  const appStore = useAppStore()
  const isSyncing = ref(false)

  async function sync(reason = 'manual'): Promise<{ success: boolean; error?: string }> {
    if (appStore.isSyncing) return { success: true }
    appStore.isSyncing = true
    isSyncing.value = true

    try {
      const result = await syncService.runFullSync(reason)
      if (result.success) {
        appStore.setLastSyncAt()
      } else if (result.error && result.error !== 'Offline') {
        appStore.showToast(`Sync warning: ${result.error}`, 'warn')
      }
      return result
    } finally {
      appStore.isSyncing = false
      isSyncing.value = false
    }
  }

  async function enqueueTripProgression(params: {
    loadOrderId: string
    completedStopId?: string
    completedStopSequence?: number
    completedOn?: string
    nextTripStatusId: string
    nextStopSequence: number
    emptyPickupWeightTon?: number | null
    fullPickupWeightTon?: number | null
    emptyDropoffWeightTon?: number | null
    fullDropoffWeightTon?: number | null
    proofOfDeliveryNumber?: string | null
    blobKeys?: {
      loadDoc?: string
      offloadDoc?: string
      podDoc?: string
    }
  }) {
    const payload: DomainSyncOperation = {
      op: 'TRIP_PROGRESSION_UPDATE',
      ...params,
    }

    const queueItem: Omit<SyncQueueItem, 'id'> = {
      op_type: 'TRIP_PROGRESSION_UPDATE',
      entity_id: params.loadOrderId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload,
      created_at: new Date().toISOString(),
    }

    await db.sync_queue.add(queueItem as SyncQueueItem)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncService.processSyncQueue()
    }
  }

  async function enqueueStopQueueUpdate(
    loadOrderId: string,
    stopId: string,
    queueOrderNumber: number,
    stopSequence?: number,
  ) {
    const now = new Date().toISOString()
    await db.load_order_stops.update(stopId, {
      queue_order_number: queueOrderNumber,
      queue_updated_on: now,
    })

    const payload: DomainSyncOperation = {
      op: 'STOP_QUEUE_UPDATE',
      loadOrderId,
      stopId,
      stopSequence,
      queueOrderNumber,
      queueUpdatedOn: now,
    }

    const queueItem: Omit<SyncQueueItem, 'id'> = {
      op_type: 'STOP_QUEUE_UPDATE',
      entity_id: loadOrderId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload,
      created_at: now,
    }

    await db.sync_queue.add(queueItem as SyncQueueItem)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncService.processSyncQueue()
    }
  }

  async function enqueueLoadMessage(loadOrderId: string, messageText: string): Promise<LoadOrderMessageRow> {
    const profile = await db.user_profile.get('current')
    if (!profile) throw new Error('User profile not found')

    const now = new Date().toISOString()
    const messageId = crypto.randomUUID()

    const messageRow: LoadOrderMessageRow = {
      id: messageId,
      load_order_id: loadOrderId,
      sender_user_id: profile.user_id,
      message_text: messageText,
      is_acknowledged: false,
      created_on: now,
    }

    await db.load_order_messages.put(messageRow)

    const payload: DomainSyncOperation = {
      op: 'LOAD_MESSAGE_CREATE',
      messageId,
      loadOrderId,
      truckingHeroClientId: profile.trucking_hero_client_id,
      senderUserId: profile.user_id,
      messageText,
      createdOn: now,
    }

    const queueItem: Omit<SyncQueueItem, 'id'> = {
      op_type: 'LOAD_MESSAGE_CREATE',
      entity_id: loadOrderId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload,
      created_at: now,
    }

    await db.sync_queue.add(queueItem as SyncQueueItem)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncService.processSyncQueue()
    }

    return messageRow
  }

  async function enqueueDriverHandover(loadOrderId: string) {
    const payload: DomainSyncOperation = {
      op: 'LOAD_DRIVER_HANDOVER',
      loadOrderId,
    }

    const queueItem: Omit<SyncQueueItem, 'id'> = {
      op_type: 'LOAD_DRIVER_HANDOVER',
      entity_id: loadOrderId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload,
      created_at: new Date().toISOString(),
    }

    await db.sync_queue.add(queueItem as SyncQueueItem)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncService.processSyncQueue()
    }
  }

  async function enqueueFuelOrderComplete(params: {
    expenseId: string
    detailId: string
    expenseTypeId: string
    truckId: string
    driverId: string
    locationId: string
    expenseDate: string
    paymentMethod: PaymentMethod
    litresPumped: number
    odometerKm: number
    amountInclVat: number
    vatRatePerc: number
    supplierOrderNumber: string | null
    supplierOrderDocUrl: string | null
    blobKeys: {
      odometer: string
      pump1: string
      pump2?: string
      slip: string
    }
  }) {
    const now = new Date().toISOString()
    await db.expenses.update(params.expenseId, {
      status: 'Incomplete',
      driver_id: params.driverId,
      expense_date: params.expenseDate,
      payment_method: params.paymentMethod,
      litres_pumped: params.litresPumped,
      odometer_km: params.odometerKm,
      amount_incl_vat: params.amountInclVat,
      vat_rate_perc: params.vatRatePerc,
      sync_state: 'pending',
      is_draft: false,
      updated_on: now,
    })

    const payload: DomainSyncOperation = {
      op: 'FUEL_ORDER_COMPLETE',
      ...params,
    }

    const queueItem: Omit<SyncQueueItem, 'id'> = {
      op_type: 'FUEL_ORDER_COMPLETE',
      entity_id: params.expenseId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload,
      created_at: now,
    }

    await db.sync_queue.add(queueItem as SyncQueueItem)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncService.processSyncQueue()
    }
  }

  async function enqueueDriverExpenseCreate(params: {
    expenseId: string
    detailId: string
    expenseTypeId: string
    truckId: string
    driverId: string
    expenseDate: string
    paymentMethod: PaymentMethod
    amountInclVat: number
    vatRatePerc: number
    blobKeys: {
      slip: string
    }
  }) {
    const now = new Date().toISOString()
    const localExpense: LocalExpenseRow = {
      id: params.expenseId,
      detail_id: params.detailId,
      expense_number: null,
      expense_type_id: params.expenseTypeId,
      is_fuel_order: false,
      truck_id: params.truckId,
      driver_id: params.driverId,
      expense_date: params.expenseDate,
      status: 'Incomplete',
      payment_method: params.paymentMethod,
      amount_incl_vat: params.amountInclVat,
      vat_rate_perc: params.vatRatePerc,
      supplier_order_number: null,
      supplier_order_doc_url: null,
      slip_doc_url: null,
      location_id: null,
      litres_pumped: null,
      price_per_litre: null,
      odometer_km: null,
      odometer_photo_url: null,
      pump_photo_1_url: null,
      pump_photo_2_url: null,
      sync_state: 'pending',
      updated_on: now,
    }

    await db.expenses.put(localExpense)

    const payload: DomainSyncOperation = {
      op: 'DRIVER_EXPENSE_CREATE',
      ...params,
    }

    const queueItem: Omit<SyncQueueItem, 'id'> = {
      op_type: 'DRIVER_EXPENSE_CREATE',
      entity_id: params.expenseId,
      status: 'pending',
      retry_count: 0,
      last_error: null,
      payload,
      created_at: now,
    }

    await db.sync_queue.add(queueItem as SyncQueueItem)
    if (typeof navigator !== 'undefined' && navigator.onLine) {
      void syncService.processSyncQueue()
    }
  }

  return {
    isSyncing,
    sync,
    processSyncQueue: () => syncService.processSyncQueue(),
    enqueueTripProgression,
    enqueueStopQueueUpdate,
    enqueueLoadMessage,
    enqueueDriverHandover,
    enqueueLoadDriverHandover: enqueueDriverHandover,
    enqueueFuelOrderComplete,
    enqueueDriverExpenseCreate,
  }
}
