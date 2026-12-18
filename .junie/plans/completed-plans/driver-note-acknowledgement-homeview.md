---
sessionId: session-261217-144849-150u
---

# Requirements

### Overview & Goals
In the central dispatch application (`trucking-hero-cntrl`), controllers can acknowledge notes sent by drivers on active trips. When a note is acknowledged, `trucking-hero-cntrl` marks `is_acknowledged = true` on the `load_order_message` record and renders a thumbs-up (`👍`) indicator next to the message on the Current Loads view (`CurrentLoadsView.vue`) and inside the Trip Notes modal (`LoadNotesModal.vue`).

In the driver PWA (`trucking-hero-driver-pwa`), `HomeView.vue` displays the latest message text for the driver's active load (`latestNoteText`), but currently ignores the acknowledgement state (`latestNote.is_acknowledged`).

The goal of this task is to update `HomeView.vue` to display the thumbs-up (`👍`) acknowledgement indicator whenever the driver's latest message has been acknowledged by dispatch, giving drivers clear visual confirmation that their message was received and reviewed.

### Scope
- **In Scope:**
  - Update `../../../src/views/HomeView.vue` to evaluate `latestNote.is_acknowledged` and display the thumbs-up (`👍`) indicator.
  - Apply clean, consistent scoped CSS styling to the acknowledgement indicator in `HomeView.vue`.
  - Add unit test coverage in `../../../src/__tests__` verifying the rendering of acknowledged and unacknowledged notes in `HomeView.vue`.
- **Out of Scope:**
  - Modifying `trucking-hero-cntrl` (strictly read-only reference).
  - Modifying driver note creation logic in `../../../src/views/AddNoteView.vue` or `useSync.ts`.
  - Creating separate acknowledgement messages (the legacy architecture from `trucking-hero-pwa` is obsolete).

### User Stories
- **As a driver**, I want to see a thumbs-up (`👍`) icon next to my latest note on the home screen when dispatch has acknowledged it, so that I know my communication has been seen without having to call the office.
- **As a driver**, when my note has not yet been acknowledged, I want to see my note text without the thumbs up, so that I know dispatch has not reviewed it yet.

### Functional Requirements
- When an active load has one or more notes:
  - If the latest note (`created_on` newest first) has `is_acknowledged === true`, `HomeView.vue` must render the note text along with a thumbs-up (`👍`) indicator.
  - If the latest note has `is_acknowledged === false`, `HomeView.vue` renders the note text without the thumbs-up indicator.
- When an active load has no notes:
  - `HomeView.vue` displays `"No notes"` without any thumbs-up indicator.
- When no load is active:
  - The latest note card section is hidden or empty according to existing empty-state handling.
- The acknowledgement indicator must update reactively when background or manual sync pulls updated message records from Supabase into Dexie.

### Non-Functional Requirements
- **Offline-First:** Acknowledgement state is read directly from Dexie (`db.load_order_messages`), requiring zero network requests during render.
- **Performance:** Rendering uses computed properties with zero layout shift or performance degradation.
- **Accessibility:** The thumbs-up symbol includes an accessible title/aria-label (e.g. `title="Acknowledged by dispatch"`).

# Technical Design

### Current Implementation

#### Central Application (`trucking-hero-cntrl`)
- Schema: Table `load_order_message` has columns: `id`, `load_order_id`, `sender_user_id`, `message_text`, `is_acknowledged`, `acknowledged_by`, `acknowledged_on`, `created_on`, `updated_on`.
- In `CurrentLoadsView.vue`:
  - Desktop table column "LAST DRIVER NOTE" renders:
    ```vue
    <div class="flex items-center gap-1.5 text-[11px] text-gray-400">
      <span>{{ formatDateTime(getLastMessage(item)?.created_on) }}</span>
      <span
        v-if="getLastMessage(item)?.is_acknowledged"
        class="text-emerald-700 font-bold"
        :title="`Acknowledged by @${getLastMessage(item)?.acknowledger?.username}`"
      >
        👍
      </span>
    </div>
    ```
  - Mobile card renders:
    ```vue
    <span v-if="getLastMessage(item)?.is_acknowledged" class="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
      👍 Acknowledged (@{{ getLastMessage(item)?.acknowledger?.username }})
    </span>
    ```

#### Driver PWA (`trucking-hero-driver-pwa`)
- Domain model (`../../../src/types/domain.ts`):
  ```ts
  export interface LoadOrderMessageRow {
    id: string
    load_order_id: string
    sender_user_id: string
    message_text: string
    is_acknowledged: boolean
    created_on: string
  }
  ```
- Sync Service (`../../../src/services/syncService.ts`):
  - Fetches `load_order_message(*)` from Supabase during Wave 2 sync.
  - Stores records into `db.load_order_messages` in Dexie with `is_acknowledged: Boolean(m.is_acknowledged)`.
- Home View (`../../../src/views/HomeView.vue`):
  - Loads latest note:
    ```ts
    const messages = await db.load_order_messages
      .where('load_order_id')
      .equals(currentLoad.value.id)
      .reverse()
      .sortBy('created_on')

    latestNote.value = messages[0] || null
    ```
  - Renders only note text:
    ```vue
    <p><span class="emphasized">{{ latestNoteText }}</span></p>
    ```

### Key Decisions
1. **Component-level Presentation in `HomeView.vue`**:
   - Keep the conversational layout clean and concise while clearly showing the thumbs-up (`👍`) emoji/symbol next to the latest note text.
   - Example layout:
     ```vue
     <p>
       <span class="emphasized">{{ latestNoteText }}</span>
       <span
         v-if="isLatestNoteAcknowledged"
         class="ack-badge"
         title="Acknowledged by dispatch"
         aria-label="Acknowledged by dispatch"
       >
         👍
       </span>
     </p>
     ```
2. **Computed Property**:
   - Introduce `const isLatestNoteAcknowledged = computed(() => Boolean(latestNote.value?.is_acknowledged))` in `HomeView.vue`.
3. **Data Source**:
   - Purely local query via Dexie (`db.load_order_messages`), preserving the offline-first mandate.

### Proposed Changes
- **`../../../src/views/HomeView.vue`**:
  - Add `isLatestNoteAcknowledged` computed property.
  - Update the latest note paragraph in template to conditionally render `<span v-if="isLatestNoteAcknowledged" class="ack-badge">👍</span>`.
  - Add `.ack-badge` styling (spacing, font-size, vertical alignment).

### Data Models / Contracts
The existing `LoadOrderMessageRow` interface in `../../../src/types/domain.ts` already contains `is_acknowledged: boolean` and requires no modification:
```ts
export interface LoadOrderMessageRow {
  id: string
  load_order_id: string
  sender_user_id: string
  message_text: string
  is_acknowledged: boolean
  created_on: string
}
```

### Architecture Diagram
```mermaid
graph LR
  subgraph CentralApp [Central App: trucking-hero-cntrl]
    Controller[Controller / Manager] -->|Acknowledge Message| Supabase[(Supabase DB: load_order_message)]
  end

  subgraph DriverPWA [Driver PWA: trucking-hero-driver-pwa]
    Supabase -->|Wave 2 Pull Sync| SyncService[syncService.ts]
    SyncService -->|bulkPut| DexieDB[(Dexie IndexedDB: load_order_messages)]
    DexieDB -->|loadContextData| HomeView[HomeView.vue]
    HomeView -->|latestNote.is_acknowledged = true| UI[Render: Latest Note Text + 👍]
  end
```

### Risks & Mitigations
- **Risk:** Stale Dexie data if sync has not run after controller acknowledgement.
- **Mitigation:** Existing periodic background sync and manual sync button on `HomeView.vue` ensure latest message status is fetched when online. Offline fallback simply displays the current cached acknowledgement state.

# Testing

### Validation Approach
Verification will be performed via Vitest unit tests in `../../../src/__tests__` utilizing `fake-indexeddb` to simulate Dexie database records and test Vue component mounting and reactivity.

### Key Scenarios
1. **Acknowledged Note:**
   - Seed `db.load_orders` with an active load and `db.load_order_messages` with a message having `is_acknowledged: true`.
   - Mount `HomeView.vue`.
   - Assert the message text is displayed and the thumbs-up (`👍`) element is present.
2. **Unacknowledged Note:**
   - Seed `db.load_order_messages` with a message having `is_acknowledged: false`.
   - Mount `HomeView.vue`.
   - Assert the message text is displayed and the thumbs-up (`👍`) element is NOT present.
3. **No Notes:**
   - Active load with no messages in `db.load_order_messages`.
   - Mount `HomeView.vue`.
   - Assert "No notes" is displayed and no thumbs-up element is rendered.
4. **Sync / Reactive Update:**
   - Initially render unacknowledged note.
   - Update Dexie message record to `is_acknowledged: true` and trigger reload/sync.
   - Assert thumbs-up (`👍`) appears dynamically.

### Test Changes
- Add unit test suite in `../../../src/__tests__/homeSyncStatus.spec.ts` (or a dedicated test file `src/__tests__/homeLatestNoteAcknowledgement.spec.ts`) covering all 4 scenarios using `@vue/test-utils` and `vitest`.

# Delivery Steps

###   Step 1: Implement acknowledgement indicator in HomeView.vue
The `HomeView.vue` component correctly renders the thumbs-up (`👍`) acknowledgement indicator when the latest note on the active load has been acknowledged by office dispatch.

- Update the latest note display block in `../../../src/views/HomeView.vue` to inspect `latestNote.is_acknowledged`.
- Add a computed helper `isLatestNoteAcknowledged` and structure the conversational layout to display the thumbs-up icon/badge alongside the message text.
- Add scoped styling for the thumbs-up indicator (`.ack-badge` / `.note-acknowledged`) ensuring accessibility, clear spacing, and consistent presentation with the app design system.
- Ensure proper fallback handling when there are no messages, when messages are unacknowledged, or when no load is active.

###   Step 2: Add unit tests for message acknowledgement rendering
Automated unit tests verify that `HomeView.vue` correctly displays and updates the thumbs-up acknowledgement indicator based on Dexie data and sync changes.

- Create or update unit test specs (e.g. `../../../src/__tests__/homeSyncStatus.spec.ts` or `src/__tests__/homeLatestNoteAcknowledgement.spec.ts`).
- Test scenario 1: Latest message with `is_acknowledged: true` renders the thumbs-up (`👍`) symbol.
- Test scenario 2: Latest message with `is_acknowledged: false` renders the note text without the thumbs-up symbol.
- Test scenario 3: No messages present renders "No notes" without any thumbs-up indicator.
- Test scenario 4: Dynamic update when Dexie record changes and view reloads/syncs.