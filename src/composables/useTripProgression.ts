import { ref, computed, onMounted, onUnmounted, getCurrentInstance, type ComputedRef } from 'vue'
import { liveQuery, type Subscription } from 'dexie'
import { db } from '@/db'
import { useSync } from '@/composables/useSync'
import { getLocationMapUrl } from '@/utils/coordinates'
import type {
  LoadOrderRow,
  LoadOrderStopRow,
  LocationRow,
  CommodityRow,
  TripStatusRow,
  TripStatusName,
} from '@/types/domain'

export interface EnrichedStop extends LoadOrderStopRow {
  location_name: string
  google_maps_url: string | null
  phase_ordinal: number | null
  display_label: string
}

export interface TripProgressionState {
  currentLoad: ComputedRef<LoadOrderRow | null>
  orderedStops: ComputedRef<EnrichedStop[]>
  pickupStops: ComputedRef<EnrichedStop[]>
  dropoffStops: ComputedRef<EnrichedStop[]>
  currentOperationalStop: ComputedRef<EnrichedStop | null>
  upcomingScaleWaypoints: ComputedRef<EnrichedStop[]>

  currentDisplayLabel: ComputedRef<string>
  nextDisplayLabel: ComputedRef<string | null>
  currentQueuePosition: ComputedRef<number | null>
  queuePhaseLabel: ComputedRef<'Pickup' | 'Drop off'>

  isWaiting: ComputedRef<boolean>
  needsQueueUpdate: ComputedRef<boolean>
  needsConfirmation: ComputedRef<boolean>
  summaryRoute: ComputedRef<'/load-status/load-status-pickup' | '/load-status/load-status-dropoff' | null>
  isWeightedCommodity: ComputedRef<boolean>
  hasTakeoverDriver: ComputedRef<boolean>

  advanceStep(): Promise<void>
  updateStopQueuePosition(queueNumber: number): Promise<void>
  completePickupPhase(input: {
    loadDocBlob: Blob
    emptyWeightTon?: number
    fullWeightTon?: number
  }): Promise<void>
  completeDropoffPhase(input: {
    offloadDocBlob: Blob
    podDocBlob: Blob
    podNumber: string
    emptyWeightTon?: number
    fullWeightTon?: number
  }): Promise<void>
  refresh(): Promise<void>
}

export function useTripProgression(): TripProgressionState {
  const { enqueueTripProgression, enqueueStopQueueUpdate } = useSync()

  const currentLoad = ref<LoadOrderRow | null>(null)
  const stops = ref<LoadOrderStopRow[]>([])
  const locations = ref<Map<string, LocationRow>>(new Map())
  const commodity = ref<CommodityRow | null>(null)
  const tripStatuses = ref<TripStatusRow[]>([])
  const hasTakeover = ref(false)

  let subscription: Subscription | null = null

  async function loadData() {
    const profile = await db.user_profile.get('current')
    if (!profile) return

    // Find active load: where driver is assigned, is_current_load, and not Done with trip
    const driverLinks = await db.load_order_drivers
      .where('driver_id')
      .equals(profile.user_id)
      .toArray()

    const assignedLoadIds = driverLinks
      .filter((dl) => !dl.is_takeover_driver)
      .map((dl) => dl.load_order_id)

    let activeLoad: LoadOrderRow | null = null

    if (assignedLoadIds.length > 0) {
      const candidateLoads = await db.load_orders.where('id').anyOf(assignedLoadIds).toArray()
      const activeCandidates = candidateLoads.filter((l) => l.trip_status_name !== 'Done with trip')
      activeCandidates.sort((a, b) => {
        // 1. is_current_load flag descending (true first)
        if (a.is_current_load !== b.is_current_load) {
          return a.is_current_load ? -1 : 1
        }
        // 2. In-progress before unstarted
        const aUnstarted = a.trip_status_name === 'Trip not started' ? 1 : 0
        const bUnstarted = b.trip_status_name === 'Trip not started' ? 1 : 0
        if (aUnstarted !== bUnstarted) {
          return aUnstarted - bUnstarted
        }
        // 3. Ascending load order number
        return a.load_order_number - b.load_order_number
      })
      activeLoad = activeCandidates[0] || null
    }

    currentLoad.value = activeLoad

    if (!activeLoad) {
      stops.value = []
      commodity.value = null
      hasTakeover.value = false
      return
    }

    // Load stops
    const stopRows = await db.load_order_stops
      .where('load_order_id')
      .equals(activeLoad.id)
      .toArray()
    stopRows.sort(
      (a, b) =>
        a.location_sequence_number - b.location_sequence_number || a.id.localeCompare(b.id),
    )
    stops.value = stopRows

    // Load locations
    const locIds = stopRows.map((s) => s.location_id)
    if (locIds.length > 0) {
      const locRows = await db.locations.where('id').anyOf(locIds).toArray()
      const locMap = new Map<string, LocationRow>()
      for (const loc of locRows) {
        locMap.set(loc.id, loc)
      }
      locations.value = locMap
    }

    // Load commodity
    if (activeLoad.commodity_id) {
      commodity.value = (await db.commodities.get(activeLoad.commodity_id)) || null
    }

    // Check takeover driver
    const loadDrivers = await db.load_order_drivers
      .where('load_order_id')
      .equals(activeLoad.id)
      .toArray()
    const takeoverLink = loadDrivers.find((d) => Boolean(d.is_takeover_driver))
    hasTakeover.value = !!takeoverLink

    // Load trip statuses
    tripStatuses.value = await db.trip_statuses.toArray()
  }

  function startSubscription() {
    if (typeof window === 'undefined') return
    const observable = liveQuery(async () => {
      const profile = await db.user_profile.get('current')
      if (!profile) return null

      const loadRows = await db.load_orders.toArray()
      const stopRows = await db.load_order_stops.toArray()
      const driverRows = await db.load_order_drivers.toArray()
      return { loadRows, stopRows, driverRows }
    })

    subscription = observable.subscribe({
      next: () => {
        void loadData()
      },
      error: (err) => {
        console.error('Trip progression liveQuery error:', err)
      },
    })
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      void loadData()
      startSubscription()
    })

    onUnmounted(() => {
      if (subscription) {
        subscription.unsubscribe()
        subscription = null
      }
    })
  } else {
    void loadData()
    startSubscription()
  }

  const orderedStops = computed<EnrichedStop[]>(() => {
    let pickupCount = 0
    let dropoffCount = 0

    return stops.value.map((stop) => {
      const loc = locations.value.get(stop.location_id)
      const locName = loc?.name || 'Unknown Location'
      const mapsUrl =
        loc?.google_maps_url ||
        (loc ? getLocationMapUrl(loc) : null) ||
        (locName && locName !== 'Unknown Location'
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(locName)}`
          : null)

      let phaseOrdinal: number | null = null
      let displayLabel = 'Stop'

      if (stop.stop_type_code === 'PICKUP') {
        pickupCount++
        phaseOrdinal = pickupCount
        displayLabel = `Pickup ${phaseOrdinal}`
      } else if (stop.stop_type_code === 'DROPOFF') {
        dropoffCount++
        phaseOrdinal = dropoffCount
        displayLabel = `Drop off ${phaseOrdinal}`
      } else if (stop.stop_type_code === 'SCALE') {
        phaseOrdinal = null
        displayLabel = 'Scale / Sample'
      }

      return {
        ...stop,
        location_name: locName,
        google_maps_url: mapsUrl,
        phase_ordinal: phaseOrdinal,
        display_label: displayLabel,
      }
    })
  })

  const pickupStops = computed(() => orderedStops.value.filter((s) => s.stop_type_code === 'PICKUP'))
  const dropoffStops = computed(() => orderedStops.value.filter((s) => s.stop_type_code === 'DROPOFF'))

  const currentOperationalStop = computed<EnrichedStop | null>(() => {
    const load = currentLoad.value
    if (!load) return null

    const opStops = orderedStops.value.filter(
      (s) => s.stop_type_code === 'PICKUP' || s.stop_type_code === 'DROPOFF',
    )
    if (opStops.length === 0) return null

    const status = load.trip_status_name

    if (status === 'Done with pickups') {
      return dropoffStops.value.find((s) => !s.is_completed) || dropoffStops.value[0] || null
    }

    if (status === 'Done with trip') {
      return (
        opStops.find((s) => s.location_sequence_number === load.current_stop_sequence) ||
        opStops[opStops.length - 1] ||
        null
      )
    }

    // Active in-progress states ('Trip not started', 'Driving', 'Waiting', 'Busy loading', 'Busy offloading')
    return (
      opStops.find((s) => s.location_sequence_number === load.current_stop_sequence && !s.is_completed) ||
      opStops.find((s) => !s.is_completed) ||
      opStops.find((s) => s.location_sequence_number === load.current_stop_sequence) ||
      opStops[0] ||
      null
    )
  })

  const upcomingScaleWaypoints = computed<EnrichedStop[]>(() => {
    const scaleStops = orderedStops.value.filter((s) => s.stop_type_code === 'SCALE')
    if (scaleStops.length === 0) return []

    const currentOp = currentOperationalStop.value
    const currentSeq = currentOp ? currentOp.location_sequence_number : 9999

    // Find previously completed operational stop sequence
    const completedOpStops = orderedStops.value.filter(
      (s) => (s.stop_type_code === 'PICKUP' || s.stop_type_code === 'DROPOFF') && s.is_completed,
    )
    const prevOpSeq =
      completedOpStops.length > 0
        ? Math.max(...completedOpStops.map((s) => s.location_sequence_number))
        : 0

    return scaleStops.filter((scaleStop) => {
      if (scaleStop.is_completed) return false
      return scaleStop.location_sequence_number > prevOpSeq && scaleStop.location_sequence_number <= currentSeq
    })
  })

  const isWeightedCommodity = computed(() => commodity.value?.is_weighted_commodity === true)
  const hasTakeoverDriver = computed(() => hasTakeover.value)

  const queuePhaseLabel = computed<'Pickup' | 'Drop off'>(() => {
    if (currentOperationalStop.value?.stop_type_code === 'DROPOFF') {
      return 'Drop off'
    }
    return 'Pickup'
  })

  const currentQueuePosition = computed<number | null>(() => {
    return currentOperationalStop.value?.queue_order_number ?? null
  })

  const isWaiting = computed(() => {
    return currentLoad.value?.trip_status_name === 'Waiting'
  })

  const needsQueueUpdate = computed(() => {
    return isWaiting.value && currentQueuePosition.value !== 1
  })

  const currentDisplayLabel = computed<string>(() => {
    const load = currentLoad.value
    if (!load) return 'No Active Trip'
    const status = load.trip_status_name
    const stop = currentOperationalStop.value

    if (status === 'Trip not started') {
      return 'Trip not started'
    }
    if (status === 'Driving') {
      return stop ? `En route to ${stop.display_label}` : 'Driving'
    }
    if (status === 'Waiting') {
      return stop ? `Waiting at ${stop.display_label}` : 'Waiting'
    }
    if (status === 'Busy loading') {
      return stop ? `Busy loading at ${stop.display_label}` : 'Busy loading'
    }
    if (status === 'Done with pickups') {
      return 'Done with all pickups'
    }
    if (status === 'Busy offloading') {
      return stop ? `Busy offloading at ${stop.display_label}` : 'Busy offloading'
    }
    if (status === 'Done with trip') {
      return 'Done with loads trip'
    }

    return status
  })

  const nextDisplayLabel = computed<string | null>(() => {
    const load = currentLoad.value
    if (!load) return null
    const status = load.trip_status_name
    const stop = currentOperationalStop.value
    const pickups = pickupStops.value
    const dropoffs = dropoffStops.value

    if (status === 'Trip not started') {
      const firstPickup = pickups[0]
      return firstPickup ? `En route to ${firstPickup.display_label}` : 'Start Trip'
    }
    if (status === 'Driving') {
      return stop ? `Waiting at ${stop.display_label}` : 'Arrived at stop'
    }
    if (status === 'Waiting') {
      if (needsQueueUpdate.value) {
        return 'Update Queue Number'
      }
      if (stop?.stop_type_code === 'PICKUP') {
        return `Busy loading at ${stop.display_label}`
      }
      return stop ? `Busy offloading at ${stop.display_label}` : 'Proceed'
    }
    if (status === 'Busy loading') {
      if (!stop) return null
      const currentIndex = pickups.findIndex((p) => p.id === stop.id)
      if (currentIndex >= 0 && currentIndex < pickups.length - 1) {
        const nextPickup = pickups[currentIndex + 1]
        return `En route to ${nextPickup?.display_label}`
      }
      return 'Done with all pickups'
    }
    if (status === 'Done with pickups') {
      const firstDropoff = dropoffs[0]
      return firstDropoff ? `En route to ${firstDropoff.display_label}` : 'Proceed to drop off'
    }
    if (status === 'Busy offloading') {
      if (!stop) return null
      const currentIndex = dropoffs.findIndex((d) => d.id === stop.id)
      if (currentIndex >= 0 && currentIndex < dropoffs.length - 1) {
        const nextDropoff = dropoffs[currentIndex + 1]
        return `En route to ${nextDropoff?.display_label}`
      }
      return 'Done with loads trip'
    }
    if (status === 'Done with trip') {
      return null
    }

    return null
  })

  const summaryRoute = computed<'/load-status/load-status-pickup' | '/load-status/load-status-dropoff' | null>(() => {
    const load = currentLoad.value
    if (!load) return null
    const status = load.trip_status_name
    const stop = currentOperationalStop.value
    const pickups = pickupStops.value
    const dropoffs = dropoffStops.value

    if (status === 'Busy loading' && stop) {
      const currentIndex = pickups.findIndex((p) => p.id === stop.id)
      if (currentIndex === pickups.length - 1) {
        return '/load-status/load-status-pickup'
      }
    }

    if (status === 'Busy offloading' && stop) {
      const currentIndex = dropoffs.findIndex((d) => d.id === stop.id)
      if (currentIndex === dropoffs.length - 1) {
        return '/load-status/load-status-dropoff'
      }
    }

    return null
  })

  const needsConfirmation = computed(() => {
    if (!currentLoad.value) return false
    if (needsQueueUpdate.value) return false
    if (summaryRoute.value !== null) return false
    return currentLoad.value.trip_status_name !== 'Done with trip'
  })

  async function getTripStatusId(name: string): Promise<string> {
    const found = tripStatuses.value.find((ts) => ts.name === name)
    if (found) return found.id
    const dbStatus = await db.trip_statuses.where('name').equals(name).first()
    return dbStatus?.id || name
  }

  async function advanceStep() {
    const load = currentLoad.value
    if (!load) return

    const status = load.trip_status_name
    const stop = currentOperationalStop.value
    const pickups = pickupStops.value
    const dropoffs = dropoffStops.value
    const now = new Date().toISOString()

    let nextStatusName = ''
    let nextSeq = load.current_stop_sequence
    let completedStopId: string | undefined = undefined
    let completedStopSequence: number | undefined = undefined

    if (status === 'Trip not started') {
      nextStatusName = 'Driving'
      nextSeq = pickups[0]?.location_sequence_number ?? 1
    } else if (status === 'Driving') {
      nextStatusName = 'Waiting'
    } else if (status === 'Waiting') {
      if (needsQueueUpdate.value) return
      nextStatusName = stop?.stop_type_code === 'PICKUP' ? 'Busy loading' : 'Busy offloading'
    } else if (status === 'Busy loading') {
      if (!stop) return
      const currentIndex = pickups.findIndex((p) => p.id === stop.id)
      if (currentIndex >= 0 && currentIndex < pickups.length - 1) {
        completedStopId = stop.id
        completedStopSequence = stop.location_sequence_number
        nextStatusName = 'Driving'
        nextSeq = pickups[currentIndex + 1]?.location_sequence_number ?? nextSeq
      } else {
        // Final pickup: Handled by completePickupPhase
        return
      }
    } else if (status === 'Done with pickups') {
      nextStatusName = 'Driving'
      nextSeq = dropoffs[0]?.location_sequence_number ?? nextSeq
    } else if (status === 'Busy offloading') {
      if (!stop) return
      const currentIndex = dropoffs.findIndex((d) => d.id === stop.id)
      if (currentIndex >= 0 && currentIndex < dropoffs.length - 1) {
        completedStopId = stop.id
        completedStopSequence = stop.location_sequence_number
        nextStatusName = 'Driving'
        nextSeq = dropoffs[currentIndex + 1]?.location_sequence_number ?? nextSeq
      } else {
        // Final dropoff: Handled by completeDropoffPhase
        return
      }
    }

    if (!nextStatusName) return

    const nextStatusId = await getTripStatusId(nextStatusName)
    const prevStatus = currentDisplayLabel.value
    const newStatus = nextDisplayLabel.value ?? nextStatusName
    const profile = await db.user_profile.get('current')

    await db.transaction('rw', [db.load_orders, db.load_order_stops, db.load_events], async () => {
      if (completedStopId) {
        await db.load_order_stops.update(completedStopId, { is_completed: true, completed_on: now })
      }
      await db.load_orders.update(load.id, {
        trip_status_id: nextStatusId,
        trip_status_name: nextStatusName as TripStatusName,
        current_stop_sequence: nextSeq,
        sync_state: 'pending',
        updated_on: now,
      })
      await db.load_events.add({
        load_order_id: load.id,
        load_order_number: load.load_order_number,
        driver_id: profile?.user_id || '',
        event_type: 'STATUS_CHANGE',
        prev_status: prevStatus,
        new_status: newStatus,
        sync_state: 'synced',
        created_at: now,
      })
    })

    await enqueueTripProgression({
      loadOrderId: load.id,
      completedStopId,
      completedStopSequence,
      completedOn: completedStopId ? now : undefined,
      nextTripStatusId: nextStatusId,
      nextStopSequence: nextSeq,
    })

    await loadData()
  }

  async function updateStopQueuePosition(queueNumber: number) {
    const load = currentLoad.value
    const stop = currentOperationalStop.value
    if (!load || !stop) return

    await enqueueStopQueueUpdate(load.id, stop.id, queueNumber, stop.location_sequence_number)
    await loadData()
  }

  async function completePickupPhase(input: {
    loadDocBlob: Blob
    emptyWeightTon?: number
    fullWeightTon?: number
  }) {
    const load = currentLoad.value
    const stop = currentOperationalStop.value
    if (!load || !stop) return

    const profile = await db.user_profile.get('current')
    const tenantId = profile?.trucking_hero_client_id || 'default'
    const now = new Date().toISOString()
    const timestamp = Date.now()

    const storagePath = `${tenantId}/weighbridge_slips/${timestamp}_load_doc.pdf`
    const blobKey = `load_doc_${load.id}_${timestamp}`

    await db.document_blobs.put({
      key: blobKey,
      entity_id: load.id,
      bucket: 'load-order-documents',
      storage_path: storagePath,
      blob: input.loadDocBlob,
      mime_type: 'application/pdf',
      sync_state: 'pending_upload',
      created_at: now,
    })

    const dropoffs = dropoffStops.value
    const firstDropoffSeq = dropoffs[0]?.location_sequence_number ?? stop.location_sequence_number + 1
    const nextStatusName = 'Done with pickups'
    const nextStatusId = await getTripStatusId(nextStatusName)

    await db.transaction('rw', [db.load_orders, db.load_order_stops, db.load_events], async () => {
      await db.load_order_stops.update(stop.id, {
        is_completed: true,
        completed_on: now,
      })

      await db.load_orders.update(load.id, {
        trip_status_id: nextStatusId,
        trip_status_name: nextStatusName as TripStatusName,
        current_stop_sequence: firstDropoffSeq,
        load_doc_url: storagePath,
        empty_pickup_weight_ton: input.emptyWeightTon ?? null,
        full_pickup_weight_ton: input.fullWeightTon ?? null,
        sync_state: 'pending',
        updated_on: now,
      })

      await db.load_events.add({
        load_order_id: load.id,
        load_order_number: load.load_order_number,
        driver_id: profile?.user_id || '',
        event_type: 'PICKUP_SUMMARY',
        sync_state: 'synced',
        created_at: now,
      })
    })

    await enqueueTripProgression({
      loadOrderId: load.id,
      completedStopId: stop.id,
      completedStopSequence: stop.location_sequence_number,
      completedOn: now,
      nextTripStatusId: nextStatusId,
      nextStopSequence: firstDropoffSeq,
      emptyPickupWeightTon: input.emptyWeightTon ?? null,
      fullPickupWeightTon: input.fullWeightTon ?? null,
      blobKeys: {
        loadDoc: blobKey,
      },
    })

    await loadData()
  }

  async function completeDropoffPhase(input: {
    offloadDocBlob: Blob
    podDocBlob: Blob
    podNumber: string
    emptyWeightTon?: number
    fullWeightTon?: number
  }) {
    const load = currentLoad.value
    const stop = currentOperationalStop.value
    if (!load || !stop) return

    const profile = await db.user_profile.get('current')
    const tenantId = profile?.trucking_hero_client_id || 'default'
    const now = new Date().toISOString()
    const timestamp = Date.now()

    const offloadStoragePath = `${tenantId}/weighbridge_slips/${timestamp}_offload_doc.pdf`
    const offloadBlobKey = `offload_doc_${load.id}_${timestamp}`

    const podStoragePath = `${tenantId}/pod_docs/${timestamp}_pod_doc.pdf`
    const podBlobKey = `pod_doc_${load.id}_${timestamp}`

    await db.document_blobs.bulkPut([
      {
        key: offloadBlobKey,
        entity_id: load.id,
        bucket: 'load-order-documents',
        storage_path: offloadStoragePath,
        blob: input.offloadDocBlob,
        mime_type: 'application/pdf',
        sync_state: 'pending_upload',
        created_at: now,
      },
      {
        key: podBlobKey,
        entity_id: load.id,
        bucket: 'load-order-documents',
        storage_path: podStoragePath,
        blob: input.podDocBlob,
        mime_type: 'application/pdf',
        sync_state: 'pending_upload',
        created_at: now,
      },
    ])

    const nextStatusName = 'Done with trip'
    const nextStatusId = await getTripStatusId(nextStatusName)

    await db.transaction('rw', [db.load_orders, db.load_order_stops, db.load_order_drivers, db.load_events], async () => {
      await db.load_order_stops.update(stop.id, {
        is_completed: true,
        completed_on: now,
      })

      await db.load_orders.update(load.id, {
        trip_status_id: nextStatusId,
        trip_status_name: nextStatusName as TripStatusName,
        is_current_load: false,
        offload_doc_url: offloadStoragePath,
        proof_of_delivery_doc_url: podStoragePath,
        proof_of_delivery_number: input.podNumber,
        empty_dropoff_weight_ton: input.emptyWeightTon ?? null,
        full_dropoff_weight_ton: input.fullWeightTon ?? null,
        sync_state: 'pending',
        updated_on: now,
      })

      await db.load_events.add({
        load_order_id: load.id,
        load_order_number: load.load_order_number,
        driver_id: profile?.user_id || '',
        event_type: 'DROPOFF_SUMMARY',
        sync_state: 'synced',
        created_at: now,
      })

      // Offline Multi-Load Continuity: promote next assigned load for driver
      if (profile) {
        const driverLinks = await db.load_order_drivers
          .where('driver_id')
          .equals(profile.user_id)
          .toArray()

        const assignedLoadIds = driverLinks
          .filter((dl) => !dl.is_takeover_driver)
          .map((dl) => dl.load_order_id)

        let candidateLoads: LoadOrderRow[] = []
        if (assignedLoadIds.length > 0) {
          candidateLoads = await db.load_orders.where('id').anyOf(assignedLoadIds).toArray()
        } else if (load.truck_id) {
          candidateLoads = await db.load_orders.where('truck_id').equals(load.truck_id).toArray()
        }

        const nextCandidates = candidateLoads.filter(
          (l) => l.id !== load.id && l.load_order_status_name === 'Accepted' && l.trip_status_name !== 'Done with trip',
        )

        nextCandidates.sort((a, b) => {
          const aUnstarted = a.trip_status_name === 'Trip not started' ? 1 : 0
          const bUnstarted = b.trip_status_name === 'Trip not started' ? 1 : 0
          if (aUnstarted !== bUnstarted) {
            return aUnstarted - bUnstarted
          }
          return a.load_order_number - b.load_order_number
        })

        const nextCandidate = nextCandidates[0] || null

        if (nextCandidate) {
          await db.load_orders.update(nextCandidate.id, { is_current_load: true })
        }
      }
    })

    await enqueueTripProgression({
      loadOrderId: load.id,
      completedStopId: stop.id,
      completedStopSequence: stop.location_sequence_number,
      completedOn: now,
      nextTripStatusId: nextStatusId,
      nextStopSequence: stop.location_sequence_number,
      emptyDropoffWeightTon: input.emptyWeightTon ?? null,
      fullDropoffWeightTon: input.fullWeightTon ?? null,
      proofOfDeliveryNumber: input.podNumber,
      blobKeys: {
        offloadDoc: offloadBlobKey,
        podDoc: podBlobKey,
      },
    })

    await loadData()
  }

  return {
    currentLoad: computed(() => currentLoad.value),
    orderedStops,
    pickupStops,
    dropoffStops,
    currentOperationalStop,
    upcomingScaleWaypoints,
    currentDisplayLabel,
    nextDisplayLabel,
    currentQueuePosition,
    queuePhaseLabel,
    isWaiting,
    needsQueueUpdate,
    needsConfirmation,
    summaryRoute,
    isWeightedCommodity,
    hasTakeoverDriver,
    advanceStep,
    updateStopQueuePosition,
    completePickupPhase,
    completeDropoffPhase,
    refresh: loadData,
  }
}
