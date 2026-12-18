import { supabase } from '../lib/supabase'
import { db } from '../db'
import { storageService } from './storageService'
import type { SyncQueueItem } from '../types/sync'
import type { Json } from '../types/database.types'
import type {
  TruckRow,
  DriverRow,
  LocationRow,
  LocationFuelPriceRow,
  MasterClientRow,
  CommodityRow,
  TripStatusRow,
  TripStopTypeRow,
  VatRateRow,
  ExpenseTypeRow,
  ExpenseTypeTruckRow,
  LoadOrderRow,
  LoadOrderStopRow,
  LoadOrderDriverRow,
  LoadOrderMessageRow,
  LocalExpenseRow,
  StopTypeCode,
  TripStatusName,
  PaymentMethod,
} from '../types/domain'

export class SyncService {
  private syncChain: Promise<unknown> = Promise.resolve()

  private enqueueExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.syncChain.then(fn, fn)
    this.syncChain = next.then(
      () => {},
      () => {},
    )
    return next
  }

  async runFullSync(triggerReason = 'manual'): Promise<{ success: boolean; error?: string }> {
    return this.enqueueExclusive(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        await db.logEvent('debug', 'sync', `Skipped full sync (${triggerReason}): Offline`)
        return { success: false, error: 'Offline' }
      }

      try {
        await db.logEvent('info', 'sync', `Starting full sync (${triggerReason})`)
        await this.processSyncQueueInternal()
        await this.pullAllTablesInternal()
        await db.logEvent('info', 'sync', `Completed full sync (${triggerReason})`)
        return { success: true }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err)
        await db.logEvent('error', 'sync', `Full sync failed (${triggerReason}): ${msg}`)
        return { success: false, error: msg }
      }
    })
  }

  async pullAllTables(): Promise<void> {
    return this.enqueueExclusive(() => this.pullAllTablesInternal())
  }

  private async pullAllTablesInternal(): Promise<void> {
    const profile = await db.user_profile.get('current')
    if (!profile) {
      return
    }

    // --- Wave 1: Reference Lookups ---
    const [
      tripStatusesRes,
      tripStopTypesRes,
      vatRatesRes,
      trucksRes,
      driversRes,
      locationsRes,
      locationFuelPricesRes,
      masterClientsRes,
      commoditiesRes,
      expenseTypesRes,
    ] = await Promise.all([
      supabase.from('trip_status').select('*').eq('status', 'active'),
      supabase.from('trip_stop_type').select('*'),
      supabase.from('vat_rate').select('*'),
      supabase.from('truck').select('*').eq('status', 'active'),
      supabase
        .from('trucking_hero_user')
        .select('id, username, first_name, last_name, status, trucking_hero_user_role!inner(app_role)')
        .eq('status', 'active')
        .eq('trucking_hero_user_role.app_role', 'driver'),
      supabase.from('location').select('*, location_type(name)').eq('status', 'active'),
      supabase
        .from('location_fuel_price')
        .select('*')
        .gte(
          'effective_end_date',
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        ),
      supabase.from('master_client').select('*').eq('status', 'active'),
      supabase.from('commodity').select('*').eq('status', 'active'),
      supabase
        .from('expense_type')
        .select('*, expense_type_truck(*)')
        .eq('status', 'active')
        .eq('is_driver_expense', true),
    ])

    // Save Wave 1 Reference tables
    if (tripStatusesRes.data) {
      const rows: TripStatusRow[] = tripStatusesRes.data.map((r) => ({
        id: r.id,
        name: r.name as TripStatusName,
        sort_order: r.display_order,
        status: r.status,
      }))
      await db.trip_statuses.bulkPut(rows)
    }

    if (tripStopTypesRes.data) {
      const rows: TripStopTypeRow[] = tripStopTypesRes.data.map((r) => ({
        id: r.id,
        code: r.code as StopTypeCode,
        name: r.name,
        status: r.status,
      }))
      await db.trip_stop_types.bulkPut(rows)
    }

    if (vatRatesRes.data) {
      const rows: VatRateRow[] = vatRatesRes.data.map((r) => ({
        id: r.id,
        name: r.name,
        vat_rate_type: r.vat_rate_type,
        vat_percentage: r.vat_percentage,
        status: r.status,
      }))
      await db.vat_rates.bulkPut(rows)
    }

    if (trucksRes.data) {
      const rows: TruckRow[] = trucksRes.data.map((r) => ({
        id: r.id,
        name: r.name,
        registration_number: r.registration_number,
        fuel_tank_capacity_litre: r.fuel_tank_capacity_litre,
        max_range_per_tank_km: r.max_range_per_tank_km,
        prior_max_odometer_km: null,
        status: r.status,
      }))
      await db.trucks.bulkPut(rows)
    }

    if (driversRes.data) {
      const rows: DriverRow[] = driversRes.data.map((r) => ({
        id: r.id,
        name: `${r.first_name || ''} ${r.last_name || ''}`.trim() || r.username,
        username: r.username,
        first_name: r.first_name,
        last_name: r.last_name,
        status: r.status,
      }))
      await db.drivers.bulkPut(rows)
    }

    if (locationsRes.data) {
      const rows: LocationRow[] = locationsRes.data.map((r) => {
        const typeObj = r.location_type as { name: string } | null
        let lat: number | null = null
        let lng: number | null = null
        let mapsUrl: string | null = null

        if (r.coordinates && typeof r.coordinates === 'object') {
          const coords = r.coordinates as { coordinates?: [number, number]; lat?: number; lng?: number }
          if (Array.isArray(coords.coordinates) && coords.coordinates.length >= 2) {
            lng = Number(coords.coordinates[0])
            lat = Number(coords.coordinates[1])
          } else if (coords.lat !== undefined && coords.lng !== undefined) {
            lat = Number(coords.lat)
            lng = Number(coords.lng)
          }
        }

        if (lat !== null && lng !== null && !isNaN(lat) && !isNaN(lng)) {
          mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
        }

        return {
          id: r.id,
          name: r.name,
          location_type_id: r.location_type_id,
          location_type_name: typeObj?.name || 'Pick Up / Drop Off',
          address: r.address_line_1,
          latitude: lat,
          longitude: lng,
          google_maps_url: mapsUrl,
          status: r.status,
        }
      })
      await db.locations.bulkPut(rows)
    }

    if (locationFuelPricesRes.data) {
      const rows: LocationFuelPriceRow[] = locationFuelPricesRes.data.map((r) => ({
        id: r.id,
        location_id: r.location_id,
        effective_start_date: r.effective_start_date,
        effective_end_date: r.effective_end_date,
        price_rand_litre: r.price_rand_litre,
      }))
      await db.location_fuel_prices.bulkPut(rows)
    }

    if (masterClientsRes.data) {
      const rows: MasterClientRow[] = masterClientsRes.data.map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status,
      }))
      await db.master_clients.bulkPut(rows)
    }

    if (commoditiesRes.data) {
      const rows: CommodityRow[] = commoditiesRes.data.map((r) => ({
        id: r.id,
        name: r.name,
        is_weighted_commodity: r.is_weighted_commodity,
        status: r.status,
      }))
      await db.commodities.bulkPut(rows)
    }

    if (expenseTypesRes.data) {
      const typeRows: ExpenseTypeRow[] = []
      const linkRows: ExpenseTypeTruckRow[] = []

      for (const et of expenseTypesRes.data) {
        typeRows.push({
          id: et.id,
          name: et.name,
          system_code: et.system_code,
          vat_rate_type: et.vat_rate_type,
          max_expense_amount: et.max_expense_amount,
          is_driver_expense: et.is_driver_expense,
          scope_name: et.expense_scope_id,
          status: et.status,
        })
        const links = (et.expense_type_truck || []) as { id: string; expense_type_id: string; truck_id: string }[]
        for (const l of links) {
          linkRows.push({
            id: l.id,
            expense_type_id: l.expense_type_id,
            truck_id: l.truck_id,
          })
        }
      }
      await db.expense_types.bulkPut(typeRows)
      await db.expense_type_trucks.bulkPut(linkRows)
    }

    // --- Wave 2: Operational Records ---
    // 1. Load Orders assigned to current driver (all active trips + completed trips updated in last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    const doneStatusId = tripStatusesRes.data?.find((s) => s.name === 'Done with trip')?.id

    let loadOrdersQuery = supabase
      .from('load_order')
      .select(
        `
        *,
        load_order_status:load_order_status_id(name),
        trip_status:trip_status_id(name),
        load_order_stop(*, trip_stop_type:stop_type_id(code)),
        load_order_driver(*),
        driver_filter:load_order_driver!inner(driver_id),
        load_order_message(*)
      `,
      )
      .eq('is_deleted', false)
      .eq('driver_filter.driver_id', profile.user_id)

    if (doneStatusId) {
      loadOrdersQuery = loadOrdersQuery.or(
        `trip_status_id.neq.${doneStatusId},updated_on.gte.${thirtyDaysAgo}`,
      )
    }

    const { data: loadOrdersData } = await loadOrdersQuery

    if (loadOrdersData) {
      // Query truck_current_load_view to determine the actual current load per truck
      let currentLoadIds = new Set<string>()
      try {
        const { data: currentLoadRows, error: viewError } = await supabase
          .from('truck_current_load_view')
          .select('load_order_id')
          .eq('trucking_hero_client_id', profile.trucking_hero_client_id)
          .eq('is_current_load', true)

        if (!viewError && currentLoadRows && currentLoadRows.length > 0) {
          currentLoadIds = new Set(
            currentLoadRows
              .map((r) => r.load_order_id)
              .filter((id): id is string => Boolean(id)),
          )
        }
      } catch (err) {
        console.warn('Failed to fetch truck_current_load_view, using local ranking fallback', err)
      }

      // If view query returned no records, compute local fallback ranking by truck
      if (currentLoadIds.size === 0 && loadOrdersData.length > 0) {
        const activeLoads = loadOrdersData.filter((lo) => {
          const tripObj = lo.trip_status as { name: string } | null
          return tripObj?.name !== 'Done with trip'
        })

        // Group active loads by truck_id
        const byTruck = new Map<string, typeof activeLoads>()
        for (const lo of activeLoads) {
          const truckKey = lo.truck_id || 'no_truck'
          if (!byTruck.has(truckKey)) {
            byTruck.set(truckKey, [])
          }
          byTruck.get(truckKey)!.push(lo)
        }

        for (const [, loads] of byTruck) {
          loads.sort((a, b) => {
            const aTrip = (a.trip_status as { name: string } | null)?.name || 'Trip not started'
            const bTrip = (b.trip_status as { name: string } | null)?.name || 'Trip not started'
            const aUnstarted = aTrip === 'Trip not started' ? 1 : 0
            const bUnstarted = bTrip === 'Trip not started' ? 1 : 0
            if (aUnstarted !== bUnstarted) {
              return aUnstarted - bUnstarted
            }
            return (a.load_order_number || 0) - (b.load_order_number || 0)
          })

          if (loads[0]?.id) {
            currentLoadIds.add(loads[0].id)
          }
        }
      }

      // Find IDs of loads that have pending sync mutations to avoid overwriting unpushed changes
      const pendingQueue = await db.sync_queue
        .where('status')
        .anyOf('pending', 'processing', 'failed')
        .toArray()
      const pendingEntityIds = new Set(pendingQueue.map((q) => q.entity_id))

      const loadRows: LoadOrderRow[] = []
      const stopRows: LoadOrderStopRow[] = []
      const driverRows: LoadOrderDriverRow[] = []
      const messageRows: LoadOrderMessageRow[] = []

      for (const lo of loadOrdersData) {
        if (!pendingEntityIds.has(lo.id)) {
          const statusObj = lo.load_order_status as { name: string } | null
          const tripObj = lo.trip_status as { name: string } | null
          const isDone = tripObj?.name === 'Done with trip'

          loadRows.push({
            id: lo.id,
            load_order_number: lo.load_order_number,
            trucking_hero_client_id: lo.trucking_hero_client_id,
            master_client_id: lo.master_client_id,
            commodity_id: lo.commodity_id,
            truck_id: lo.truck_id,
            load_order_status_id: lo.load_order_status_id,
            load_order_status_name: statusObj?.name || 'Accepted',
            trip_status_id: lo.trip_status_id,
            trip_status_name: (tripObj?.name as TripStatusName) || 'Trip not started',
            current_stop_sequence: lo.current_stop_sequence,
            is_current_load: !isDone && currentLoadIds.has(lo.id),
            load_confirmation_number: lo.load_confirmation_number,
            truck_stop_order_doc_url: lo.truck_stop_order_doc_url,
            load_doc_url: lo.load_doc_url,
            offload_doc_url: lo.offload_doc_url,
            proof_of_delivery_doc_url: lo.proof_of_delivery_doc_url,
            proof_of_delivery_number: lo.proof_of_delivery_number,
            empty_pickup_weight_ton: lo.empty_pickup_weight_ton,
            full_pickup_weight_ton: lo.full_pickup_weight_ton,
            empty_dropoff_weight_ton: lo.empty_dropoff_weight_ton,
            full_dropoff_weight_ton: lo.full_dropoff_weight_ton,
            sync_state: 'synced',
            updated_on: lo.updated_on,
          })

          const stops = (lo.load_order_stop || []) as Record<string, unknown>[]
          for (const s of stops) {
            const tripStopType = s.trip_stop_type as { code?: string } | null
            const stopTypeCode = (tripStopType?.code as StopTypeCode) || 'PICKUP'

            stopRows.push({
              id: s.id as string,
              load_order_id: s.load_order_id as string,
              stop_type_id: s.stop_type_id as string,
              stop_type_code: stopTypeCode,
              location_id: s.location_id as string,
              location_sequence_number: Number(s.location_sequence_number),
              scheduled_date: s.scheduled_date as string | null,
              scheduled_time: s.scheduled_time as string | null,
              alternative_route_url: s.alternative_route_url as string | null,
              queue_order_number: s.queue_order_number !== null ? Number(s.queue_order_number) : null,
              queue_updated_on: s.queue_updated_on as string | null,
              is_completed: Boolean(s.is_completed),
              completed_on: s.completed_on as string | null,
            })
          }

          const drivers = (lo.load_order_driver || []) as Record<string, unknown>[]
          for (const d of drivers) {
            driverRows.push({
              id: d.id as string,
              load_order_id: d.load_order_id as string,
              driver_id: d.driver_id as string,
              is_takeover_driver: Boolean(d.is_takeover_driver),
            })
          }

          const messages = (lo.load_order_message || []) as Record<string, unknown>[]
          for (const m of messages) {
            messageRows.push({
              id: m.id as string,
              load_order_id: m.load_order_id as string,
              sender_user_id: m.sender_user_id as string,
              message_text: m.message_text as string,
              is_acknowledged: Boolean(m.is_acknowledged),
              created_on: m.created_on as string,
            })
          }

          // Prefetch truck stop order document if available
          if (lo.truck_stop_order_doc_url) {
            void storageService.prefetchBlob(
              'load-order-documents',
              lo.truck_stop_order_doc_url,
              `${lo.id}:order_doc`,
              lo.id,
            )
          }
        }
      }

      const pulledLoadIds = new Set(loadOrdersData.map((lo) => lo.id))
      const syncedLoadIds = loadRows.map((r) => r.id)

      // Find local synced loads that are no longer returned in the query and have no pending changes
      const allLocalLoads = await db.load_orders.toArray()
      const staleLoadIds = allLocalLoads
        .filter((l) => l.sync_state === 'synced' && !pendingEntityIds.has(l.id) && !pulledLoadIds.has(l.id))
        .map((l) => l.id)

      await db.transaction(
        'rw',
        [db.load_orders, db.load_order_stops, db.load_order_drivers, db.load_order_messages],
        async () => {
          // 1. Delete stale local loads and all their associated child rows
          if (staleLoadIds.length > 0) {
            await db.load_orders.bulkDelete(staleLoadIds)
            for (const staleId of staleLoadIds) {
              await db.load_order_stops.where('load_order_id').equals(staleId).delete()
              await db.load_order_drivers.where('load_order_id').equals(staleId).delete()
              await db.load_order_messages.where('load_order_id').equals(staleId).delete()
            }
          }

          // 2. Delete stale child rows for synced loads that were replaced on server (e.g. after dispatcher load edit)
          if (syncedLoadIds.length > 0) {
            const freshStopIds = new Set(stopRows.map((s) => s.id))
            const freshDriverIds = new Set(driverRows.map((d) => d.id))
            const freshMessageIds = new Set(messageRows.map((m) => m.id))

            for (const loadId of syncedLoadIds) {
              const existingStops = await db.load_order_stops.where('load_order_id').equals(loadId).toArray()
              const obsoleteStopIds = existingStops.filter((s) => !freshStopIds.has(s.id)).map((s) => s.id)
              if (obsoleteStopIds.length > 0) {
                await db.load_order_stops.bulkDelete(obsoleteStopIds)
              }

              const existingDrivers = await db.load_order_drivers.where('load_order_id').equals(loadId).toArray()
              const obsoleteDriverIds = existingDrivers.filter((d) => !freshDriverIds.has(d.id)).map((d) => d.id)
              if (obsoleteDriverIds.length > 0) {
                await db.load_order_drivers.bulkDelete(obsoleteDriverIds)
              }

              const existingMessages = await db.load_order_messages.where('load_order_id').equals(loadId).toArray()
              const obsoleteMessageIds = existingMessages.filter((m) => !freshMessageIds.has(m.id)).map((m) => m.id)
              if (obsoleteMessageIds.length > 0) {
                await db.load_order_messages.bulkDelete(obsoleteMessageIds)
              }
            }
          }

          // 3. Put fresh rows
          await db.load_orders.bulkPut(loadRows)
          await db.load_order_stops.bulkPut(stopRows)
          await db.load_order_drivers.bulkPut(driverRows)
          await db.load_order_messages.bulkPut(messageRows)
        },
      )
    }

    // 2. Expenses (Open fuel orders + recent 15-day expenses with is_driver_expense = true)
    const fifteenDaysAgo = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const { data: expensesData } = await supabase
      .from('expense_header')
      .select(
        `
        *,
        expense_type:expense_type_id!inner(is_driver_expense),
        expense_detail(*),
        expense_fuel_detail(*)
      `,
      )
      .eq('is_deleted', false)
      .eq('expense_type.is_driver_expense', true)
      .or(`status.eq.Open Order,expense_date.gte.${fifteenDaysAgo}`)

    if (expensesData) {
      const pendingQueue = await db.sync_queue
        .where('status')
        .anyOf('pending', 'processing', 'failed')
        .toArray()
      const pendingEntityIds = new Set(pendingQueue.map((q) => q.entity_id))

      const driverExpenseTypeIds = new Set(
        expenseTypesRes.data?.map((et) => et.id) || (await db.expense_types.toCollection().primaryKeys()),
      )

      const expenseRows: LocalExpenseRow[] = []
      const fuelExpenseType = expenseTypesRes.data?.find((et) => et.system_code === 'FUEL')
      const defaultFuelTypeId = fuelExpenseType?.id || ''

      for (const eh of expensesData) {
        if (!pendingEntityIds.has(eh.id)) {
          const rawDetail = eh.expense_detail
          const detail = Array.isArray(rawDetail)
            ? (rawDetail.length > 0 ? rawDetail[0] : null)
            : (rawDetail && typeof rawDetail === 'object' ? rawDetail : null)

          const rawFuelDetail = eh.expense_fuel_detail
          const fuelDetail = Array.isArray(rawFuelDetail)
            ? (rawFuelDetail.length > 0 ? rawFuelDetail[0] : null)
            : (rawFuelDetail && typeof rawFuelDetail === 'object' ? rawFuelDetail : null)

          const isFuel = Boolean(fuelDetail) || eh.status === 'Open Order'
          const expenseTypeId = eh.expense_type_id || detail?.expense_type_id || (isFuel ? defaultFuelTypeId : '')

          const isDriverExpense =
            (eh.expense_type as { is_driver_expense?: boolean } | null)?.is_driver_expense === true ||
            (expenseTypeId && driverExpenseTypeIds.has(expenseTypeId))

          if (!isDriverExpense) {
            continue
          }

          expenseRows.push({
            id: eh.id,
            detail_id: detail?.id || eh.id,
            expense_number: eh.expense_number,
            expense_type_id: expenseTypeId,
            is_fuel_order: isFuel,
            truck_id: detail?.truck_id || '',
            driver_id: eh.driver_id,
            expense_date: eh.expense_date,
            status: eh.status,
            payment_method: (eh.payment_method as PaymentMethod) || 'Account',
            amount_incl_vat: eh.amount_incl_vat || detail?.amount_incl_vat || 0,
            vat_rate_perc: eh.vat_rate_perc || detail?.vat_rate_perc || 15,
            supplier_order_number: eh.supplier_order_number,
            supplier_order_doc_url: eh.supplier_order_doc_url,
            slip_doc_url: eh.slip_doc_url || detail?.slip_doc_url || null,
            location_id: fuelDetail?.location_id || null,
            litres_pumped: fuelDetail?.litres_pumped || null,
            price_per_litre: fuelDetail?.price_per_litre || null,
            odometer_km: fuelDetail?.odometer_km || null,
            odometer_photo_url: fuelDetail?.odometer_photo_url || null,
            pump_photo_1_url: fuelDetail?.pump_photo_1_url || null,
            pump_photo_2_url: fuelDetail?.pump_photo_2_url || null,
            sync_state: 'synced',
            updated_on: eh.updated_on,
          })

          if (eh.supplier_order_doc_url) {
            void storageService.prefetchBlob(
              'expense-documents',
              eh.supplier_order_doc_url,
              `${eh.id}:supplier_doc`,
              eh.id,
            )
          }
        }
      }

      await db.expenses.bulkPut(expenseRows)

      // Clean up any stale or non-driver expenses from local DB that are not in pending queue
      const allLocalSynced = await db.expenses.where('sync_state').equals('synced').toArray()
      const invalidExpenseIds = allLocalSynced
        .filter((e) => !e.expense_type_id || !driverExpenseTypeIds.has(e.expense_type_id))
        .map((e) => e.id)
      if (invalidExpenseIds.length > 0) {
        await db.expenses.bulkDelete(invalidExpenseIds)
      }
    }
  }

  async processSyncQueue(): Promise<void> {
    return this.enqueueExclusive(() => this.processSyncQueueInternal())
  }

  private async processSyncQueueInternal(): Promise<void> {
    const queue = await db.sync_queue
      .where('status')
      .anyOf('pending', 'failed')
      .sortBy('id')

    for (const item of queue) {
      if (!item.id) continue

      await db.sync_queue.update(item.id, { status: 'processing' })

      try {
        await this.executeSyncOperation(item)
        await db.sync_queue.delete(item.id)
        await db.logEvent('info', 'sync', `Successfully synced queue item #${item.id} (${item.op_type})`)
      } catch (err: unknown) {
        const errorMsg =
          err instanceof Error
            ? err.message
            : err && typeof err === 'object' && 'message' in err
              ? String((err as { message: unknown }).message)
              : typeof err === 'string'
                ? err
                : JSON.stringify(err)

        const errorCode =
          err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : ''

        const isOrphan =
          errorMsg.includes('PGRST116') ||
          errorCode === 'PGRST116' ||
          errorMsg.includes('not found') ||
          errorMsg.includes('404')

        if (isOrphan) {
          await db.sync_queue.update(item.id, {
            status: 'orphaned',
            last_error: errorMsg,
          })
          await this.markLocalRowOrphaned(item)
          await db.logEvent('warn', 'sync', `Marked orphaned queue item #${item.id}: ${errorMsg}`)
        } else {
          const retries = (item.retry_count || 0) + 1
          const nextStatus = retries >= 5 ? 'failed' : 'pending'
          await db.sync_queue.update(item.id, {
            status: nextStatus,
            retry_count: retries,
            last_error: errorMsg,
          })
          await db.logEvent(
            'warn',
            'sync',
            `Queue item #${item.id} failed (attempt ${retries}/5): ${errorMsg}`,
          )
        }
      }
    }
  }

  private async executeSyncOperation(item: SyncQueueItem): Promise<void> {
    const { payload } = item

    switch (payload.op) {
      case 'TRIP_PROGRESSION_UPDATE': {
        const updatePayload: Record<string, unknown> = {
          trip_status_id: payload.nextTripStatusId,
          current_stop_sequence: payload.nextStopSequence,
          updated_on: new Date().toISOString(),
        }

        if (payload.blobKeys) {
          if (payload.blobKeys.loadDoc) {
            const path = await storageService.ensureUploaded(payload.blobKeys.loadDoc)
            if (path) updatePayload.load_doc_url = path
          }
          if (payload.blobKeys.offloadDoc) {
            const path = await storageService.ensureUploaded(payload.blobKeys.offloadDoc)
            if (path) updatePayload.offload_doc_url = path
          }
          if (payload.blobKeys.podDoc) {
            const path = await storageService.ensureUploaded(payload.blobKeys.podDoc)
            if (path) updatePayload.proof_of_delivery_doc_url = path
          }
        }

        if (payload.completedStopId) {
          const stopUpdateData = {
            is_completed: true,
            completed_on: payload.completedOn || new Date().toISOString(),
          }

          const { data: updatedStopRows, error: stopErr } = await supabase
            .from('load_order_stop')
            .update(stopUpdateData)
            .eq('id', payload.completedStopId)
            .select('id')

          if (stopErr) throw stopErr

          // Fallback: If 0 rows were updated by ID and completedStopSequence is provided, update by sequence
          if ((!updatedStopRows || updatedStopRows.length === 0) && payload.completedStopSequence !== undefined) {
            const { error: fallbackStopErr } = await supabase
              .from('load_order_stop')
              .update(stopUpdateData)
              .eq('load_order_id', payload.loadOrderId)
              .eq('location_sequence_number', payload.completedStopSequence)

            if (fallbackStopErr) throw fallbackStopErr
          }
        }

        if (payload.emptyPickupWeightTon !== undefined) updatePayload.empty_pickup_weight_ton = payload.emptyPickupWeightTon
        if (payload.fullPickupWeightTon !== undefined) updatePayload.full_pickup_weight_ton = payload.fullPickupWeightTon
        if (payload.emptyDropoffWeightTon !== undefined) updatePayload.empty_dropoff_weight_ton = payload.emptyDropoffWeightTon
        if (payload.fullDropoffWeightTon !== undefined) updatePayload.full_dropoff_weight_ton = payload.fullDropoffWeightTon
        if (payload.proofOfDeliveryNumber !== undefined) updatePayload.proof_of_delivery_number = payload.proofOfDeliveryNumber

        const { data: updatedLoadRows, error: loadErr } = await supabase
          .from('load_order')
          .update(updatePayload as never)
          .eq('id', payload.loadOrderId)
          .select('id')

        if (loadErr) throw loadErr

        if (!updatedLoadRows || updatedLoadRows.length === 0) {
          throw new Error('PGRST116: Load order not found or update rejected')
        }

        await db.load_orders.update(payload.loadOrderId, { sync_state: 'synced' })
        break
      }

      case 'STOP_QUEUE_UPDATE': {
        const queueUpdateData = {
          queue_order_number: payload.queueOrderNumber,
          queue_updated_on: payload.queueUpdatedOn,
        }

        const { data: updatedStopRows, error } = await supabase
          .from('load_order_stop')
          .update(queueUpdateData)
          .eq('id', payload.stopId)
          .select('id')

        if (error) throw error

        if ((!updatedStopRows || updatedStopRows.length === 0) && payload.stopSequence !== undefined) {
          const { error: fallbackErr } = await supabase
            .from('load_order_stop')
            .update(queueUpdateData)
            .eq('load_order_id', payload.loadOrderId)
            .eq('location_sequence_number', payload.stopSequence)

          if (fallbackErr) throw fallbackErr
        }
        break
      }

      case 'LOAD_MESSAGE_CREATE': {
        const { error } = await supabase.from('load_order_message').upsert({
          id: payload.messageId,
          load_order_id: payload.loadOrderId,
          trucking_hero_client_id: payload.truckingHeroClientId,
          sender_user_id: payload.senderUserId,
          message_text: payload.messageText,
          created_on: payload.createdOn,
        })

        if (error) throw error
        break
      }

      case 'LOAD_DRIVER_HANDOVER': {
        const { error } = await supabase.rpc('handover_load_order_driver', {
          p_load_order_id: payload.loadOrderId,
        })

        if (error) throw error
        break
      }

      case 'FUEL_ORDER_COMPLETE': {
        const odoPath = await storageService.ensureUploaded(payload.blobKeys.odometer)
        const p1Path = await storageService.ensureUploaded(payload.blobKeys.pump1)
        const p2Path = payload.blobKeys.pump2
          ? await storageService.ensureUploaded(payload.blobKeys.pump2)
          : null
        const slipPath = await storageService.ensureUploaded(payload.blobKeys.slip)

        let expenseTypeId = payload.expenseTypeId
        if (!expenseTypeId) {
          const localExpense = await db.expenses.get(payload.expenseId)
          expenseTypeId = localExpense?.expense_type_id || ''
        }
        if (!expenseTypeId) {
          const fuelType = await db.expense_types.where('system_code').equals('FUEL').first()
          expenseTypeId = fuelType?.id || ''
        }

        const transactionPayload = {
          id: payload.expenseId,
          expense_type_id: expenseTypeId,
          expense_date: payload.expenseDate,
          amount_incl_vat: payload.amountInclVat,
          vat_rate_perc: payload.vatRatePerc,
          payment_method: payload.paymentMethod,
          slip_doc_url: slipPath,
          driver_id: payload.driverId,
          supplier_order_number: payload.supplierOrderNumber,
          supplier_order_doc_url: payload.supplierOrderDocUrl,
          target_status: 'Incomplete',
          details: [
            {
              id: payload.detailId,
              truck_id: payload.truckId,
              amount_incl_vat: payload.amountInclVat,
              vat_rate_perc: payload.vatRatePerc,
            },
          ],
          fuel: {
            location_id: payload.locationId,
            litres_pumped: payload.litresPumped,
            odometer_km: payload.odometerKm,
            odometer_photo_url: odoPath,
            pump_photo_1_url: p1Path,
            pump_photo_2_url: p2Path,
          },
        }

        const { error } = await supabase.rpc('save_expense_transaction', {
          p_payload: transactionPayload as Json,
        })

        if (error) throw error

        await db.expenses.update(payload.expenseId, { sync_state: 'synced' })
        break
      }

      case 'DRIVER_EXPENSE_CREATE': {
        const slipPath = await storageService.ensureUploaded(payload.blobKeys.slip)

        let expenseTypeId = payload.expenseTypeId
        if (!expenseTypeId) {
          const localExpense = await db.expenses.get(payload.expenseId)
          expenseTypeId = localExpense?.expense_type_id || ''
        }

        const transactionPayload = {
          id: payload.expenseId,
          expense_type_id: expenseTypeId,
          expense_date: payload.expenseDate,
          amount_incl_vat: payload.amountInclVat,
          vat_rate_perc: payload.vatRatePerc,
          payment_method: payload.paymentMethod,
          slip_doc_url: slipPath,
          driver_id: payload.driverId,
          target_status: 'Incomplete',
          details: [
            {
              id: payload.detailId,
              truck_id: payload.truckId,
              amount_incl_vat: payload.amountInclVat,
              vat_rate_perc: payload.vatRatePerc,
            },
          ],
        }

        const { error } = await supabase.rpc('save_expense_transaction', {
          p_payload: transactionPayload as Json,
        })

        if (error) throw error

        await db.expenses.update(payload.expenseId, { sync_state: 'synced' })
        break
      }
    }
  }

  private async markLocalRowOrphaned(item: SyncQueueItem): Promise<void> {
    if (item.op_type === 'TRIP_PROGRESSION_UPDATE') {
      await db.load_orders.update(item.entity_id, { sync_state: 'orphaned' })
    } else if (item.op_type === 'FUEL_ORDER_COMPLETE' || item.op_type === 'DRIVER_EXPENSE_CREATE') {
      await db.expenses.update(item.entity_id, { sync_state: 'orphaned' })
    }
  }
}

export const syncService = new SyncService()
