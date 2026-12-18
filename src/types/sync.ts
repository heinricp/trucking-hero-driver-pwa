import type { PaymentMethod } from './domain'

export interface SyncQueueItem {
  id?: number
  op_type: DomainSyncOperation['op']
  entity_id: string
  status: 'pending' | 'processing' | 'failed' | 'orphaned'
  retry_count: number
  last_error: string | null
  payload: DomainSyncOperation
  created_at: string
}

export type DomainSyncOperation =
  | {
      op: 'TRIP_PROGRESSION_UPDATE'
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
    }
  | {
      op: 'STOP_QUEUE_UPDATE'
      loadOrderId: string
      stopId: string
      stopSequence?: number
      queueOrderNumber: number
      queueUpdatedOn: string
    }
  | {
      op: 'LOAD_MESSAGE_CREATE'
      messageId: string
      loadOrderId: string
      truckingHeroClientId: string
      senderUserId: string
      messageText: string
      createdOn: string
    }
  | {
      op: 'LOAD_DRIVER_HANDOVER'
      loadOrderId: string
    }
  | {
      op: 'FUEL_ORDER_COMPLETE'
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
    }
  | {
      op: 'DRIVER_EXPENSE_CREATE'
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
    }
