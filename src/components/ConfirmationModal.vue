<template>
  <div v-if="show" class="modal-overlay">
    <div class="modal-content">
      <h3>Confirm Status Change</h3>
      <p>
        Are you sure you want to change the status from <strong>"{{ currentStatus }}"</strong> to
        <strong>"{{ nextStatus }}"</strong>?
      </p>

      <div class="modal-actions">
        <button class="btn-no" @click="$emit('cancel')">No</button>
        <button class="btn-yes" @click="$emit('confirm')">Yes</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  show: boolean
  currentStatus: string
  nextStatus: string
}>()

defineEmits<{
  (e: 'confirm'): void
  (e: 'cancel'): void
}>()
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
  text-align: center;
}

.modal-content h3 {
  margin-top: 0;
  margin-bottom: 0.5rem;
  color: var(--text-color);
}

.modal-content p {
  color: var(--text-muted);
  font-size: 1rem;
  margin-bottom: 1.5rem;
}

.modal-actions {
  display: flex;
  gap: 1rem;
}

.btn-no {
  flex: 1;
  padding: 0.75rem;
  border: 1px solid var(--border-color);
  background: none;
  color: var(--text-color);
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}

.btn-yes {
  flex: 1;
  padding: 0.75rem;
  background: var(--primary-color);
  color: white;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 600;
}
</style>
