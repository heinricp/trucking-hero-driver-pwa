<template>
  <div v-if="show" class="modal-overlay">
    <div class="modal-content">
      <h3>Update Queue Number</h3>
      <p v-if="currentQueueDisplay">
        You are currently at position <strong>{{ currentQueueDisplay }}</strong>. Please select your
        new position. You must be at position <strong>1</strong> to proceed to the next status.
      </p>
      <p v-else>
        Please select your current position in the queue. You must be at position <strong>1</strong>
        to proceed to the next status.
      </p>

      <div class="queue-options">
        <button
          v-for="option in queueOptions"
          :key="option"
          type="button"
          class="queue-btn"
          :class="{
            active: selectedQueue === option,
            'is-current': currentQueueDisplay === option,
          }"
          @click="selectQueue(option)"
        >
          {{ option }}
          <span v-if="currentQueueDisplay === option" class="current-label">Current</span>
        </button>
      </div>

      <div class="modal-actions">
        <button type="button" class="btn-cancel" @click="$emit('close')">Cancel</button>
        <button type="button" class="btn-save" :disabled="!selectedQueue" @click="save">Update</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'

const props = defineProps<{
  show: boolean
  currentQueue?: number | string | null
  type?: 'Pickup' | 'Drop off' | 'Stop' | string
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'save', queueNumber: number): void
}>()

const queueOptions = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10+']

const currentQueueDisplay = computed(() => {
  if (props.currentQueue === null || props.currentQueue === undefined || props.currentQueue === '') {
    return null
  }
  const num = typeof props.currentQueue === 'number' ? props.currentQueue : parseInt(String(props.currentQueue), 10)
  if (isNaN(num)) return String(props.currentQueue)
  return num >= 10 ? '10+' : String(num)
})

const selectedQueue = ref<string | null>(currentQueueDisplay.value)

watch(
  () => props.show,
  (isShown) => {
    if (isShown) {
      selectedQueue.value = currentQueueDisplay.value
    }
  },
  { immediate: true },
)

function selectQueue(option: string) {
  selectedQueue.value = option
}

function save() {
  if (selectedQueue.value) {
    const num = selectedQueue.value === '10+' ? 10 : parseInt(selectedQueue.value, 10)
    emit('save', isNaN(num) ? 1 : num)
    selectedQueue.value = null
  }
}
</script>

<style scoped>
.modal-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  padding: 1rem;
}

.modal-content {
  background: var(--card-background);
  border-radius: 12px;
  padding: 1.5rem;
  width: 100%;
  max-width: 400px;
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.1);
}

.modal-content h3 {
  margin-top: 0;
  margin-bottom: 0.5rem;
  color: var(--text-color);
}

.modal-content p {
  color: var(--text-muted);
  font-size: 0.875rem;
  margin-bottom: 1.5rem;
}

.queue-options {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.5rem;
  margin-bottom: 1.5rem;
}

.queue-btn {
  padding: 0.5rem;
  border: 1px solid var(--border-color);
  background: var(--background-color);
  color: var(--text-color);
  border-radius: 6px;
  cursor: pointer;
  font-weight: 600;
  transition: all 0.2s;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  position: relative;
}

.queue-btn.active {
  background: var(--primary-color);
  color: white;
  border-color: var(--primary-color);
  transform: scale(1.05);
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
}

.queue-btn.is-current {
  border: 2px dashed var(--primary-color);
}

.queue-btn.is-current.active {
  border-style: solid;
}

.current-label {
  font-size: 0.6rem;
  text-transform: uppercase;
  margin-top: 2px;
  opacity: 0.8;
}

.modal-actions {
  display: flex;
  gap: 1rem;
}

.btn-cancel {
  flex: 1;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  background: none;
  color: var(--text-color);
  border-radius: 8px;
  cursor: pointer;
}

.btn-save {
  flex: 2;
  padding: 0.75rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}

.btn-save:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
