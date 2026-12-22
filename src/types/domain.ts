import type { Database } from './database.types'

export type Enums<T extends keyof Database['public']['Enums']> = Database['public']['Enums'][T]

export type PaymentMethod = Enums<'payment_method_enum'>
export type ExpenseStatus = Enums<'expense_status_enum'>
export type FeatureUsage = Enums<'feature_usage_enum'>
export type VatRateType = Enums<'vat_rate_type_enum'>
export type StopTypeCode = 'PICKUP' | 'DROPOFF' | 'SCALE'
export type TripStatusName =
  | 'Trip not started'
  | 'Driving'
  | 'Waiting'
  | 'Busy loading'
  | 'Done with pickups'
  | 'Busy offloading'
  | 'Done with trip'

export interface AuthSessionRow {
  key: string
  value: string
  updated_at: string
}

export interface UserProfileRow {
  key: 'current'
  user_id: string
  trucking_hero_client_id: string
  tenant_name: string
  country_id: string
  fuel_order_usage: FeatureUsage
  username: string
  first_name: string
  last_name: string
  full_name: string
  email: string
  roles: Enums<'app_role_enum'>[]
  synced_at: string
}

export interface TruckRow {
  id: string
  name: string
  registration_number: string
  fuel_tank_capacity_litre: number | null
  max_range_per_tank_km: number | null
  prior_max_odometer_km: number | null
  status: Enums<'record_status_enum'>
}

export interface DriverRow {
  id: string
  name: string
  username: string
  first_name: string | null
  last_name: string | null
  status: Enums<'record_status_enum'>
}

export interface LocationRow {
  id: string
  name: string
  location_type_id: string
  location_type_name: 'Pick Up / Drop Off' | 'Fuel - Commercial' | 'Fuel - Negotiated' | string
  address: string | null
  latitude: number | null
  longitude: number | null
  google_maps_url: string | null
  status: Enums<'record_status_enum'>
}

export interface LocationFuelPriceRow {
  id: string
  location_id: string
  effective_start_date: string
  effective_end_date: string
  price_rand_litre: number
}

export interface MasterClientRow {
  id: string
  name: string
  status: Enums<'record_status_enum'>
}

export interface CommodityRow {
  id: string
  name: string
  is_weighted_commodity: boolean
  status: Enums<'record_status_enum'>
}

export interface TripStatusRow {
  id: string
  name: TripStatusName
  sort_order: number
  status: Enums<'record_status_enum'>
}

export interface TripStopTypeRow {
  id: string
  code: StopTypeCode
  name: string
  status: Enums<'record_status_enum'>
}

export interface VatRateRow {
  id: string
  name: string
  vat_rate_type: VatRateType
  vat_percentage: number
  status: Enums<'record_status_enum'>
}

export interface ExpenseTypeRow {
  id: string
  name: string
  system_code: string | null
  vat_rate_type: VatRateType
  max_expense_amount: number | null
  is_driver_expense: boolean
  scope_name: string
  status: Enums<'record_status_enum'>
}

export interface ExpenseTypeTruckRow {
  id: string
  expense_type_id: string
  truck_id: string
}

export interface LoadOrderRow {
  id: string
  load_order_number: number
  trucking_hero_client_id: string
  master_client_id: string
  commodity_id: string
  truck_id: string | null
  load_order_status_id: string
  load_order_status_name: string
  trip_status_id: string
  trip_status_name: TripStatusName
  current_stop_sequence: number
  is_current_load: boolean
  load_confirmation_number: string | null
  truck_stop_order_doc_url: string | null
  load_doc_url: string | null
  offload_doc_url: string | null
  proof_of_delivery_doc_url: string | null
  proof_of_delivery_number: string | null
  empty_pickup_weight_ton: number | null
  full_pickup_weight_ton: number | null
  empty_dropoff_weight_ton: number | null
  full_dropoff_weight_ton: number | null
  sync_state: 'synced' | 'pending' | 'orphaned'
  updated_on: string
}

export interface LoadOrderStopRow {
  id: string
  load_order_id: string
  stop_type_id: string
  stop_type_code: StopTypeCode
  location_id: string
  location_sequence_number: number
  scheduled_date: string | null
  scheduled_time: string | null
  alternative_route_url: string | null
  queue_order_number: number | null
  queue_updated_on: string | null
  is_completed: boolean
  completed_on: string | null
}

export interface LoadOrderDriverRow {
  id: string
  load_order_id: string
  driver_id: string
  is_takeover_driver: boolean
}

export interface LoadOrderMessageRow {
  id: string
  load_order_id: string
  sender_user_id: string
  message_text: string
  is_acknowledged: boolean
  created_on: string
}

export interface LoadEventRow {
  id?: number
  load_order_id: string
  load_order_number: number
  driver_id: string
  event_type: 'STATUS_CHANGE' | 'PICKUP_SUMMARY' | 'DROPOFF_SUMMARY'
  prev_status?: string
  new_status?: string
  sync_state: 'pending' | 'synced' | 'failed' | 'orphaned'
  created_at: string
}

export interface LocalExpenseRow {
  id: string
  detail_id: string
  expense_number: number | null
  expense_type_id: string
  is_fuel_order: boolean
  truck_id: string
  driver_id: string | null
  expense_date: string
  status: ExpenseStatus
  payment_method: PaymentMethod
  amount_incl_vat: number
  vat_rate_perc: number
  supplier_order_number: string | null
  supplier_order_doc_url: string | null
  slip_doc_url: string | null
  location_id: string | null
  litres_pumped: number | null
  price_per_litre: number | null
  odometer_km: number | null
  odometer_photo_url: string | null
  pump_photo_1_url: string | null
  pump_photo_2_url: string | null
  sync_state: 'synced' | 'pending' | 'orphaned'
  is_draft?: boolean
  updated_on: string
}

export interface DocumentBlobRow {
  key: string
  entity_id: string
  bucket: 'load-order-documents' | 'expense-documents'
  storage_path: string
  mime_type: string
  file_name: string
  blob: Blob
  sync_state: 'cached' | 'pending_upload' | 'uploaded'
  created_at: string
}

export interface AppLogRow {
  id?: number
  timestamp: string
  level: 'debug' | 'info' | 'warn' | 'error'
  category: 'sync' | 'auth' | 'trip' | 'expense' | 'storage' | 'sw' | 'ui'
  message: string
  context?: Record<string, unknown>
}
