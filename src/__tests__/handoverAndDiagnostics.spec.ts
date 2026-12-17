import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { db } from '../db'
import { syncService } from '../services/syncService'
import { diagnosticsService } from '../services/diagnosticsService'
import { useSync } from '../composables/useSync'
import { supabase } from '../lib/supabase'

describe('Handover & Local Diagnostics', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await Promise.all(db.tables.map((t) => t.clear()))

    await db.user_profile.put({
      key: 'current',
      user_id: 'driver-123',
      trucking_hero_client_id: 'client-abc',
      tenant_name: 'Client ABC',
      country_id: 'country-za',
      fuel_order_usage: 'Required',
      roles: ['driver'],
      username: 'johndoe',
      first_name: 'John',
      last_name: 'Doe',
      full_name: 'John Doe',
      email: 'john@example.com',
      synced_at: new Date().toISOString(),
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('executes LOAD_DRIVER_HANDOVER queue operation via handover_load_order_driver RPC', async () => {
    const { enqueueLoadDriverHandover } = useSync()

    // 1. Mock supabase.rpc
    const rpcSpy = vi.fn<(...args: unknown[]) => Promise<{ data: null; error: null }>>().mockResolvedValue({ data: null, error: null })
    vi.spyOn(supabase, 'rpc').mockImplementation(rpcSpy as never)

    // 2. Enqueue handover operation
    await enqueueLoadDriverHandover('load-handover-999')
    await syncService.processSyncQueue()

    // 3. Assert RPC call
    expect(rpcSpy).toHaveBeenCalled()
    expect(rpcSpy).toHaveBeenCalledWith('handover_load_order_driver', {
      p_load_order_id: 'load-handover-999',
    })

    // 4. Assert queue item deleted after successful processing
    const remainingQueue = await db.sync_queue.toArray()
    expect(remainingQueue).toHaveLength(0)
  })

  it('retries LOAD_DRIVER_HANDOVER on non-404 transient network errors', async () => {
    const { enqueueLoadDriverHandover } = useSync()

    // Mock RPC failure
    vi.spyOn(supabase, 'rpc').mockResolvedValue({
      data: null,
      error: { message: 'Connection timeout', code: '57014' } as never,
    })

    await enqueueLoadDriverHandover('load-retry-test')
    await syncService.processSyncQueue()

    const queue = await db.sync_queue.toArray()
    expect(queue).toHaveLength(1)
    expect(queue[0].retry_count).toBeGreaterThanOrEqual(1)
    expect(queue[0].status).toBe('pending')
    expect(queue[0].last_error).toContain('Connection timeout')
  })

  it('generates diagnostics bundle and exports without leaking auth tokens or secrets', async () => {
    // 1. Seed sensitive auth sessions (should NEVER appear in diagnostics)
    await db.auth_sessions.put({
      key: 'current',
      value: JSON.stringify({
        access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.super-secret-access-token',
        refresh_token: 'super-secret-refresh-token',
        user_id: 'driver-123',
      }),
      updated_at: new Date().toISOString(),
    })

    // 2. Seed app logs with sensitive tokens and passwords in context
    await db.logEvent('info', 'auth', 'User login attempt', {
      username: 'johndoe',
      password: 'my-super-secret-password-123',
      token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.raw-token',
      access_token: 'should-be-redacted-access-token',
      refresh_token: 'should-be-redacted-refresh-token',
      apiKey: 'secret-api-key-xyz',
    })

    await db.logEvent('error', 'sync', 'Failed syncing expense item', {
      entity_id: 'exp-123',
      error: 'Network error 500',
    })

    // 3. Seed sync queue item
    await db.sync_queue.put({
      id: 1,
      op_type: 'DRIVER_EXPENSE_CREATE',
      entity_id: 'exp-123',
      payload: {
        op: 'DRIVER_EXPENSE_CREATE',
        expenseId: 'exp-123',
        detailId: 'det-123',
        expenseTypeId: 'et-toll',
        expenseDate: '2026-12-21',
        amountInclVat: 100,
        vatRatePerc: 15,
        paymentMethod: 'Bank Card',
        driverId: 'driver-123',
        truckId: 'truck-1',
        blobKeys: { slip: 'exp-123:slip' },
      },
      retry_count: 1,
      status: 'pending',
      created_at: new Date().toISOString(),
    })

    // 4. Generate diagnostics bundle
    const bundle = await diagnosticsService.generateDiagnosticsBundle()

    expect(bundle).toBeDefined()
    expect(bundle.appVersion).toBeTruthy()
    expect(bundle.userId).toBe('driver-123')
    expect(bundle.tenantId).toBe('client-abc')
    expect(bundle.syncQueueSummary.pending).toBe(1)
    expect(bundle.appLogs.length).toBeGreaterThanOrEqual(2)

    // 5. Serialize to JSON and rigorously assert ZERO secrets / auth tokens
    const bundleJson = JSON.stringify(bundle)

    expect(bundleJson).not.toContain('super-secret-access-token')
    expect(bundleJson).not.toContain('super-secret-refresh-token')
    expect(bundleJson).not.toContain('my-super-secret-password-123')
    expect(bundleJson).not.toContain('should-be-redacted-access-token')
    expect(bundleJson).not.toContain('should-be-redacted-refresh-token')
    expect(bundleJson).not.toContain('secret-api-key-xyz')
    expect(bundleJson).not.toContain('eyJhbGciOi')

    // Confirm that the sensitive keys were replaced with '[REDACTED]'
    expect(bundleJson).toContain('[REDACTED]')
  })

  it('triggers Web Share API or falls back to anchor download in exportDiagnostics', async () => {
    // 1. Test fallback anchor download when navigator.share is unsupported
    const originalShare = (navigator as unknown as { share?: unknown }).share
    const originalCanShare = (navigator as unknown as { canShare?: unknown }).canShare
    delete (navigator as unknown as { share?: unknown }).share
    delete (navigator as unknown as { canShare?: unknown }).canShare

    const createElementSpy = vi.spyOn(document, 'createElement')
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/test')
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => null)

    await diagnosticsService.exportDiagnostics()

    expect(createElementSpy).toHaveBeenCalledWith('a')
    expect(createObjectURLSpy).toHaveBeenCalled()

    // 2. Test Web Share API when supported
    const shareMock = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', {
      value: shareMock,
      configurable: true,
      writable: true,
    })
    Object.defineProperty(navigator, 'canShare', {
      value: vi.fn<() => boolean>().mockReturnValue(true),
      configurable: true,
      writable: true,
    })

    await diagnosticsService.exportDiagnostics()
    expect(shareMock).toHaveBeenCalledTimes(1)

    // Restore
    if (originalShare) {
      Object.defineProperty(navigator, 'share', { value: originalShare, configurable: true, writable: true })
    }
    if (originalCanShare) {
      Object.defineProperty(navigator, 'canShare', { value: originalCanShare, configurable: true, writable: true })
    }
    createObjectURLSpy.mockRestore()
    revokeObjectURLSpy.mockRestore()
  })
})
