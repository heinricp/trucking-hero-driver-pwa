<template>
  <div v-if="show" class="modal-overlay">
    <div class="modal-content">
      <h3>Update Queue Number</h3>
      <p v-if="currentQueue">You are currently at position <strong>{{ currentQueue }}</strong>. Please select your new position. You must be at position <strong>1</strong> to proceed to the next status.</p>
      <p v-else>Please select your current position in the queue. You must be at position <strong>1</strong> to proceed to the next status.</p>
      
      <div class="queue-options">
        <button 
          v-for="option in queueOptions" 
          :key="option"
          class="queue-btn"
          :class="{ 
            active: selectedQueue === option,
            'is-current': currentQueue === option 
          }"
          @click="selectQueue(option)"
        >
          {{ option }}
          <span v-if="currentQueue === option" class="current-label">Current</span>
        </button>
      </div>

      <div class="modal-actions">
        <button class="btn-cancel" @click="$emit('close')">Cancel</button>
        <button class="btn-save" :disabled="!selectedQueue" @click="save">Update</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  show: boolean
  currentQueue: string
  type: 'Pickup' | 'Drop off'
}>()

const emit = defineEmits(['close', 'save'])

const queueOptions = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10+']
const selectedQueue = ref<string | null>(props.currentQueue || null)

// Sync selectedQueue with currentQueue when modal opens
watch(() => props.show, (isShown) => {
  if (isShown) {
    selectedQueue.value = props.currentQueue || null
  }
})

function selectQueue(option: string) {
  selectedQueue.value = option
}

function save() {
  if (selectedQueue.value) {
    emit('save', selectedQueue.value)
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
