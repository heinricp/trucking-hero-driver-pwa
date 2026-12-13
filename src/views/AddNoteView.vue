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

        <div v-if="currentLoad" class="note-content">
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
            <button type="button" class="btn-clear" @click="clearNote">Clear Note</button>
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
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useTripProgression } from '@/composables/useTripProgression'
import { useSync } from '@/composables/useSync'
import { useAppStore } from '@/stores/app'
import BrandLogo from '@/components/BrandLogo.vue'

const router = useRouter()
const appStore = useAppStore()
const { currentLoad } = useTripProgression()
const { enqueueLoadMessage } = useSync()

const noteText = ref('')
const isSubmitting = ref(false)

function goHome() {
  router.push('/')
}

function clearNote() {
  noteText.value = ''
}

async function submitNote() {
  if (!currentLoad.value || !noteText.value.trim()) return

  isSubmitting.value = true

  try {
    const text = noteText.value.trim()
    await enqueueLoadMessage(currentLoad.value.id, text)

    appStore.showToast('Note saved successfully', 'success')
    router.push('/')
  } catch (err: unknown) {
    console.error('Failed to save note:', err)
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

.character-count.at-limit {
  color: #ef4444;
}

.button-group {
  display: flex;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

.btn-clear {
  flex: 1;
  padding: 0.75rem;
  border-radius: 8px;
  border: 1px solid var(--border-color);
  background: var(--background-color);
  color: var(--text-color);
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-submit {
  flex: 2;
  padding: 0.75rem;
  border-radius: 8px;
  border: none;
  background: var(--primary-color);
  color: white;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.btn-submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.empty-state {
  text-align: center;
  padding: 2rem;
  color: var(--text-muted);
}
</style>
