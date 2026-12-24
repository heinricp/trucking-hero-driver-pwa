# Trucking Hero - Driver PWA Specification

**Version: 3.0 (Clean Core Architecture)**

**Date: 2026-12-17**

## 1. Introduction

### 1.1. Project Overview
The "Trucking Hero Driver PWA" is a mission-critical, offline-first Progressive Web Application designed for commercial freight truck drivers. It streamlines trip progression through complex multi-stop loads, fuel orders, ad-hoc driver expenses, document image/PDF captures, driver handover, and local diagnostics.

### 1.2. Key Objectives
- **Offline-First Resilience:** Zero-latency UI. All user actions commit immediately to Dexie.js (IndexedDB) and sync in the background.
- **Dynamic Multi-Stop Progression:** Handles arbitrary counts of pickup and dropoff stops with interleaved scale waypoints.
- **Per-Stop Queue Gating:** Enforces queue position updates at every stop before busy loading or offloading can proceed.
- **Clean Core Supabase Architecture:** Direct Supabase PostgreSQL, Storage, and Auth connectivity with strict RLS and multi-tenant isolation.
- **Client Document Processing:** In-browser image compression (max 1024px) and PDF generation.
- **Passwordless / Magic Link Authentication:** Long-lived offline-resilient sessions backed by IndexedDB.

---

## 2. System Architecture

### 2.1. Technology Stack
- **Build Tool / Bundler:** Vite 8
- **UI Framework:** Vue 3.5 (Composition API, `<script setup>`)
- **Styling:** Tailwind CSS v4 (`@tailwindcss/postcss`)
- **Client Storage:** Dexie.js 4 (IndexedDB via `TruckingHeroDriverDb`)
- **State Management:** Pinia 4 (Ephemeral sync flags)
- **Routing:** Vue Router 5 (HTML5 History Mode)
- **Backend & Auth:** Supabase (`@supabase/supabase-js`, PostgreSQL, GoTrue Auth, Storage)
- **PWA:** `vite-plugin-pwa` with custom Service Worker (`src/workers/sw.ts`)
- **Testing:** Vitest 4 with `fake-indexeddb` and `@vue/test-utils`

---

## 3. Data Model & IndexedDB Schema

### 3.1. Local Tables (`TruckingHeroDriverDb`)
- `auth_sessions`: Session token storage adapter for Supabase (`key`).
- `user_profile`: Cached driver profile and tenant configuration (`key: 'current'`).
- `trucks`: Assigned and active company trucks (`id`).
- `drivers`: Active drivers for handover lookups (`id`).
- `locations`: Depots, fuel stops, and weighbridge coordinates (`id`).
- `location_fuel_prices`: Effective commercial and negotiated fuel prices (`id`).
- `master_clients`: Client entities (`id`).
- `commodities`: Cargo commodities with `is_weighted_commodity` flag (`id`).
- `trip_statuses`: Canonical status definitions (`id`).
- `trip_stop_types`: `PICKUP`, `DROPOFF`, and `SCALE` definitions (`id`).
- `vat_rates`: Active VAT rate lookups (`id`).
- `expense_types`: Driver-eligible expense definitions (`id`).
- `expense_type_trucks`: Scoped truck-to-expense type mappings (`id`).
- `load_orders`: Active and recent operational loads (`id`).
- `load_order_stops`: Normalized stops with sequence numbers and per-stop queue numbers (`id`).
- `load_order_drivers`: Primary and takeover driver assignments (`id`).
- `load_order_messages`: Load communication notes (`id`).
- `load_events`: Local trip progression event logs for status changes and summary milestones (`++id`).
- `expenses`: Local fuel orders and driver expenses (`id`).
- `document_blobs`: Offline binary storage for slips, notes, and photos (`key`).
- `sync_queue`: FIFO background synchronization mutations (`id`).
- `app_logs`: Ring-buffered local diagnostics logs capped at 1,000 entries (`id`).

---

## 4. Operational Workflows

### 4.1. Multi-Stop Trip Progression
1. **Trip not started:** Driver clicks start trip (`En route to Pickup 1`).
2. **En route to Pickup {n}:** Driver arrives at stop (`Waiting at Pickup {n}`).
3. **Queue Gate:** Driver must update queue position via `QueueUpdateModal`.
   - If position > 1: Remains in queue.
   - If position = 1: Unlocks `Busy loading at Pickup {n}`.
4. **Busy loading at Pickup {n}:**
   - For intermediate pickups: Driver completes stop and advances to `En route to Pickup {n+1}`.
   - For final pickup: Driver captures weighbridge slip (empty/full ton weights) and delivery order, advancing to `Done with all pickups`.
5. **En route to Drop off {m}:** Driver arrives (`Waiting at Drop off {m}`).
6. **Drop off Queue Gate:** Driver updates queue position to 1.
7. **Busy offloading at Drop off {m}:**
   - Intermediate dropoffs advance to `En route to Drop off {m+1}`.
   - Final dropoff requires proof of delivery (POD number, offload doc, POD doc), completing trip (`Done with loads trip`).

### 4.2. Fuel & Ad-Hoc Driver Expenses
- **Direct Fuel Order Flow (Auto-Selected Load Truck):** When the driver's active load has an assigned `truck_id`, tapping **Add Fuel Expense** on `HomeView` (`/`) bypasses truck selection and navigates directly to `TruckOrdersView` (`/fuel-expense/truck-orders?truckId=...`) -> `CompleteOrderView` (`/fuel-expense/complete-order`) -> immediate return to `HomeView` on submit with `'Saved Offline!'` confirmation. When no active load truck is assigned (or when switching trucks via the **Truck** header button), the flow falls back to `SelectTruckView` (`/fuel-expense/select-truck`).
- **Local Drafts (`Save Progress`) & Validation:** Drivers can save partial odometer, litres, amount, and photo progress locally (`is_draft: true` with `draft_*` blobs in `db.document_blobs`) without being overwritten by background pull sync. `TruckOrdersView` displays `Draft` and `Missing Remote` badges, and `CompleteOrderView` enforces tank-capacity (`fuel_tank_capacity_litre`) and 5MB post-compression image limits.
- **Read-Only Order History View:** `FuelOrderView` (`/fuel-expense/fuel-order`) is strictly read-only and accessed from `HistoryView` (`/history/history-view`), displaying derived sync status (`Synced`, `Pending Sync`, `Failed`, `Orphaned`) and `📱 Local` / `☁️ Central` photo source badges.
- **Ad-Hoc Expenses:** Scoped by active driver expense types, filtering out fuel and truck-restricted expense types.
- **Idempotency:** Both operations generate client UUIDs and execute via the `save_expense_transaction` PostgreSQL RPC.

### 4.3. Driver Handover
- Loads with an assigned takeover driver enable the "Change Driver" action on `HomeView`.
- Commits a `LOAD_DRIVER_HANDOVER` queue operation which calls `handover_load_order_driver` RPC.

### 4.4. Driver Communication & Message Acknowledgement
- Drivers can attach notes to active trips via the "Add a Note" action (`AddNoteView`).
- Notes are synchronized with Supabase `load_order_message` and stored locally in `db.load_order_messages`.
- The latest note text is displayed on `HomeView` conversational load card.
- When central dispatch acknowledges a note (`is_acknowledged = true`), `HomeView` displays a thumbs-up (`👍`) badge next to the message text.

### 4.5. Local Diagnostics & Support
- Drivers can generate and export a diagnostics bundle via the Web Share API or direct JSON download.
- All tokens, passwords, and sensitive keys are sanitized and redacted prior to export.

### 4.6. PWA Installation (`SettingsView`)
- Early boot listeners (`src/composables/usePwaInstall.ts`, initialized in `src/main.ts`) capture `beforeinstallprompt` (calling `event.preventDefault()`) and `appinstalled`, storing state in `useAppStore()`.
- `SettingsView` always displays a clear install status row under **Application**:
  - **Prompt Available (Chromium/Android):** One-tap **Install** button invoking the native install prompt.
  - **iOS Safari:** Inline guidance (*Tap Share → Add to Home Screen*).
  - **Manual Fallback:** Browser-menu install guidance when `beforeinstallprompt` has not fired.
  - **Standalone / Installed:** **App Installed** status indicator.
