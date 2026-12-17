import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { db } from '../db'
import { syncService } from '../services/syncService'
import { useSync } from '../composables/useSync'
import { storageService } from '../services/storageService'
import ExpenseAddView from '../views/expenses/ExpenseAddView.vue'
import { routes } from '../router'
import { supabase } from '../lib/supabase'
import type { TruckRow, ExpenseTypeRow, ExpenseTypeTruckRow, LocalExpenseRow } from '../types/domain'

describe('Idempotent Expenses & Scoped Truck Filtering', () => {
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

  it('generates client-UUID payloads with expense_type_id and payment_method enum mapping for sync execution', async () => {
    const { enqueueDriverExpenseCreate } = useSync()

    // 1. Seed Expense Types
    const expenseTypes: ExpenseTypeRow[] = [
      {
        id: 'et-toll-id',
        name: 'Toll Fees',
        system_code: 'TOLL',
        is_driver_expense: true,
        max_expense_amount: 500,
        status: 'active',
      },
      {
        id: 'et-fuel-id',
        name: 'Diesel Fuel',
        system_code: 'FUEL',
        is_driver_expense: true,
        max_expense_amount: 5000,
        status: 'active',
      },
    ]
    await db.expense_types.bulkPut(expenseTypes)

    // Seed local expense
    const localExpense: LocalExpenseRow = {
      id: 'client-exp-uuid-1',
      expense_type_id: 'et-toll-id',
      expense_type_name: 'Toll Fees',
      system_code: 'TOLL',
      is_fuel: false,
      expense_date: '2026-12-21',
      amount_incl_vat: 250,
      vat_rate_perc: 15,
      payment_method: 'Bank Card',
      supplier_order_number: null,
      slip_doc_url: null,
      status: 'Incomplete',
      driver_id: 'driver-123',
      driver_name: 'John Doe',
      truck_id: 'truck-1',
      truck_name: 'Truck 1',
      fuel_detail: null,
      sync_state: 'pending',
    }
    await db.expenses.put(localExpense)

    // Mock storageService.ensureUploaded
    vi.spyOn(storageService, 'ensureUploaded').mockResolvedValue('expenses/slip-uploaded.jpg')

    // Mock supabase.rpc
    const rpcSpy = vi.fn<(...args: unknown[]) => Promise<{ data: null; error: null }>>().mockResolvedValue({ data: null, error: null })
    vi.spyOn(supabase, 'rpc').mockImplementation(rpcSpy as never)

    // Enqueue DRIVER_EXPENSE_CREATE
    await enqueueDriverExpenseCreate({
      expenseId: 'client-exp-uuid-1',
      detailId: 'client-det-uuid-1',
      expenseTypeId: 'et-toll-id',
      expenseDate: '2026-12-21',
      amountInclVat: 250,
      vatRatePerc: 15,
      paymentMethod: 'Bank Card',
      driverId: 'driver-123',
      truckId: 'truck-1',
      blobKeys: {
        slip: 'client-exp-uuid-1:slip',
      },
    })

    // Process Sync Queue
    await syncService.processSyncQueue()

    // Assert save_expense_transaction was called with exact client UUIDs and payload mapping
    expect(rpcSpy).toHaveBeenCalled()
    const callArgs = rpcSpy.mock.calls[0]
    expect(callArgs[0]).toBe('save_expense_transaction')
    const payload = (callArgs[1] as { p_payload: Record<string, unknown> }).p_payload
    expect(payload.id).toBe('client-exp-uuid-1')
    expect(payload.expense_type_id).toBe('et-toll-id')
    expect(payload.amount_incl_vat).toBe(250)
    expect(payload.vat_rate_perc).toBe(15)
    expect(payload.payment_method).toBe('Bank Card')
    expect(payload.target_status).toBe('Incomplete')
    expect(payload.slip_doc_url).toBe('expenses/slip-uploaded.jpg')
    expect(Array.isArray(payload.details)).toBe(true)
    const details = payload.details as Array<Record<string, unknown>>
    expect(details[0].id).toBe('client-det-uuid-1')
    expect(details[0].truck_id).toBe('truck-1')

    // Confirm local expense marked synced
    const updatedExp = await db.expenses.get('client-exp-uuid-1')
    expect(updatedExp?.sync_state).toBe('synced')
  })

  it('filters available expense types in ExpenseAddView based on truck scope, active status, and FUEL exclusion', async () => {
    // 1. Seed Trucks
    const trucks: TruckRow[] = [
      {
        id: 'truck-1',
        name: 'Truck 1',
        registration_number: 'CA 111-111',
        fuel_tank_capacity_litre: 600,
        max_range_per_tank_km: 2000,
        prior_max_odometer_km: null,
        status: 'active',
      },
      {
        id: 'truck-2',
        name: 'Truck 2',
        registration_number: 'CA 222-222',
        fuel_tank_capacity_litre: 700,
        max_range_per_tank_km: 2200,
        prior_max_odometer_km: null,
        status: 'active',
      },
    ]
    await db.trucks.bulkPut(trucks)

    // 2. Seed Expense Types
    const expenseTypes: ExpenseTypeRow[] = [
      {
        id: 'et-fuel',
        name: 'Diesel Fuel Order',
        system_code: 'FUEL', // Excluded from driver other expenses
        is_driver_expense: true,
        max_expense_amount: null,
        status: 'active',
      },
      {
        id: 'et-inactive',
        name: 'Inactive Wash',
        system_code: 'WASH',
        is_driver_expense: true,
        max_expense_amount: null,
        status: 'inactive', // Excluded
      },
      {
        id: 'et-office-only',
        name: 'Office Supplies',
        system_code: 'OFFICE',
        is_driver_expense: false, // Excluded
        max_expense_amount: null,
        status: 'active',
      },
      {
        id: 'et-toll-global',
        name: 'Toll Gate Fee',
        system_code: 'TOLL',
        is_driver_expense: true,
        max_expense_amount: 1000,
        status: 'active', // Allowed for all trucks (no link restrictions)
      },
      {
        id: 'et-truck1-permit',
        name: 'Truck 1 Cross-Border Permit',
        system_code: 'PERMIT',
        is_driver_expense: true,
        max_expense_amount: 2500,
        status: 'active', // Restricted to truck-1 only
      },
    ]
    await db.expense_types.bulkPut(expenseTypes)

    // 3. Seed Expense Type Truck Links (link 'et-truck1-permit' to 'truck-1')
    const links: ExpenseTypeTruckRow[] = [
      {
        id: 'link-1',
        expense_type_id: 'et-truck1-permit',
        truck_id: 'truck-1',
      },
    ]
    await db.expense_type_trucks.bulkPut(links)

    // 4. Mount ExpenseAddView
    const router = createRouter({
      history: createMemoryHistory(),
      routes,
    })
    const wrapper = mount(ExpenseAddView, {
      global: {
        plugins: [router],
        stubs: {
          BrandLogo: true,
        },
      },
    })

    await new Promise((r) => setTimeout(r, 50))
    await wrapper.vm.$nextTick()

    // Select Truck 1
    const truckSelect = wrapper.find<HTMLSelectElement>('#truck')
    expect(truckSelect.exists()).toBe(true)
    await truckSelect.setValue('truck-1')
    await wrapper.vm.$nextTick()

    // Check expense options for Truck 1
    const expenseSelect1 = wrapper.find<HTMLSelectElement>('#expense')
    const options1 = expenseSelect1.findAll('option').map((o) => o.text())

    expect(options1).toContain('Toll Gate Fee')
    expect(options1).toContain('Truck 1 Cross-Border Permit')
    expect(options1).not.toContain('Diesel Fuel Order') // FUEL excluded
    expect(options1).not.toContain('Inactive Wash') // Inactive excluded
    expect(options1).not.toContain('Office Supplies') // Not driver expense excluded

    // Select Truck 2
    await truckSelect.setValue('truck-2')
    await wrapper.vm.$nextTick()

    const options2 = expenseSelect1.findAll('option').map((o) => o.text())
    expect(options2).toContain('Toll Gate Fee')
    expect(options2).not.toContain('Truck 1 Cross-Border Permit') // Excluded because restricted to Truck 1
  })
})
