<template>
  <div class="add-note-container">
    <div class="add-note-card">
      <div class="header-section">
        <div class="brand">
          <BrandLogo />
        </div>
        <div class="header-right">
          <button type="button" class="btn-home" @click="goHome">
            <span>🏠</span>
            Home
          </button>
        </div>
      </div>

      <div class="content-section section">
        <h3>NEW NOTE</h3>
        
        <div v-if="load" class="note-content">
          <textarea
            v-model="noteText"
            class="note-textarea"
            placeholder="Type your note here..."
            maxlength="500"
            rows="6"
          ></textarea>
          <div class="character-count" :class="{ 'at-limit': noteText.length >= 500 }">
            {{ noteText.length }} / 500 characters
          </div>

          <div class="button-group">
            <button type="button" class="btn-clear" @click="clearNote">
              Clear Note
            </button>
            <button 
              type="button" 
              class="btn-submit" 
              :disabled="!noteText.trim() || isSubmitting"
              @click="submitNote"
            >
              {{ isSubmitting ? 'Submitting...' : 'Submit Note' }}
            </button>
          </div>
        </div>

        <div v-else class="empty-state">
          No load assigned. You can only add notes to an active load.
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import pkg from 'dexie'
const { liveQuery } = pkg
import { useObservable } from '@vueuse/rxjs'
import { useDb, type LoadRow, type ProfileRow, log } from '~/composables/useDb'
import { useSync } from '~/composables/useSync'
import { useAppStore } from '~/stores/app'

const db = useDb()
const router = useRouter()
const appStore = useAppStore()
const { syncLoads } = useSync()

const noteText = ref('')
const isSubmitting = ref(false)

const profile = useObservable<ProfileRow>(
  liveQuery(() => db.profile.get('me')) as any
)

const loads = useObservable<LoadRow[]>(
  liveQuery(() => db.loads.toArray()) as any,
  { initialValue: [] }
)

const load = computed(() => {
  if (!profile.value || loads.value.length === 0) return null
  return loads.value.find(l => 
    l.driverId === profile.value.airtableId && 
    l.currentLoad !== 'Not current'
  ) || null
})

function goHome() {
  router.push('/')
}

function clearNote() {
  noteText.value = ''
}

async function submitNote() {
  if (!load.value || !noteText.value.trim()) return
  
  isSubmitting.value = true
  
  try {
    const note = noteText.value.trim()
    const loadId = load.value.id
    
    // 1. Update local database
    await db.loads.update(loadId, {
      noteDriverToManager: note,
      updatedAt: Date.now()
    })
    
    // 2. Add to sync queue
    await db.syncQueue.add({
      table: 'loads',
      recordId: loadId,
      action: 'update',
      payload: { 'Note Driver to Manager': note },
      status: 'pending',
      retries: 0,
      ts: Date.now()
    })
    
    // 3. Trigger sync (non-blocking)
    syncLoads().catch(console.error)
    
    await log('info', 'Driver added a note to the load', {
      context: {
        loadId,
        referenceNumber: load.value.referenceNumber,
        noteLength: note.length
      }
    })

    appStore.showToast('Note saved successfully', 'success')
    
    // 4. Navigate home
    router.push('/')
  } catch (e: any) {
    console.error('Failed to save note:', e)
    appStore.showToast('Could not save note offline.', 'error')
  } finally {
    isSubmitting.value = false
  }
}
</script>

<style scoped>
.add-note-container {
  min-height: 100vh;
  background-color: var(--background-color);
  padding: 1rem;
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.add-note-card {
  background: var(--card-background);
  width: 100%;
  max-width: 600px;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.header-section {
  padding: 1.25rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid var(--border-color);
}

.brand {
  display: flex;
  align-items: center;
}

.btn-home {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.75rem;
  border-radius: 6px;
  font-size: 0.875rem;
  font-weight: 500;
  transition: all 0.2s;
  background: var(--background-color);
  border: 1px solid var(--border-color);
  color: var(--text-color);
  cursor: pointer;
}

.btn-home:hover {
  opacity: 0.8;
}

.content-section {
  padding: 1.25rem;
}

.section h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.025em;
  color: var(--text-muted);
  margin-bottom: 1rem;
}

.note-content {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.note-textarea {
  width: 100%;
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--background-color);
  color: var(--text-color);
  font-family: inherit;
  font-size: 1rem;
  resize: vertical;
  min-height: 120px;
}

.note-textarea:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.2);
}

.character-count {
  font-size: 0.875rem;
  color: var(--text-muted);
  text-align: right;
}

.at-limit {
  color: #ef4444;
}

.button-group {
  display: flex;
  gap: 1rem;
  margin-top: 1rem;
}

.btn-clear, .btn-submit {
  flex: 1;
  padding: 0.75rem;
  border-radius: 8px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
  border: 1px solid var(--border-color);
}

.btn-clear {
  background: var(--background-color);
  color: var(--text-color);
}

.btn-clear:hover {
  background: var(--border-color);
}

.btn-submit {
  background: #3b82f6;
  color: white;
  border-color: #3b82f6;
}

.btn-submit:hover:not(:disabled) {
  background: #2563eb;
}

.btn-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.empty-state {
  text-align: center;
  color: var(--text-muted);
  padding: 2rem 0;
}
</style>
