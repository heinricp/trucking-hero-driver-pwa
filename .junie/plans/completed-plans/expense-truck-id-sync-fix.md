# Implementation Plan: Fix Expense Truck ID Sync

## Problem
In `../../../src/services/syncService.ts` (`pullAllTables`), when syncing `expense_header` records (along with nested `expense_detail` and `expense_fuel_detail`), the local `LocalExpenseRow` mapping hardcoded `truck_id: ''`. Consequently:
- All synced expenses in Dexie had an empty `truck_id`.
- The History view displayed `Truck: N/A`.
- The Expense Details view could not resolve the linked truck.
- Fuel orders filtering by `truck_id` could not match open orders to their truck.

## Root Cause
In `../../../src/services/syncService.ts`:
```ts
expenseRows.push({
  id: eh.id,
  detail_id: detail?.id || eh.id,
  expense_number: eh.expense_number,
  expense_type_id: expenseTypeId,
  is_fuel_order: isFuel,
  truck_id: '', // <-- Hardcoded empty string instead of detail?.truck_id
  ...
})
```

## Proposed Changes
1. Update `../../../src/services/syncService.ts` to map `truck_id: detail?.truck_id || ''`.
2. Update unit tests in `../../../src/__tests__/syncQueue.spec.ts` to verify that `pullAllTables` correctly sets `truck_id` from `expense_detail`.
3. Run tests and type-checks to verify zero regressions.
4. Review documentation in `../../../docs` and `README.md`.
