<template>
  <Transition name="toast">
    <div
      v-if="appStore.toast"
      :class="['toast-container', appStore.toast.type]"
      @click="appStore.clearToast"
    >
      <div class="toast-content">
        <span class="toast-message">{{ appStore.toast.message }}</span>
      </div>
    </div>
  </Transition>
</template>

<script lang="ts">
export default {
  name: 'AppToast',
}
</script>

<script setup lang="ts">
import { useAppStore } from '@/stores/app'

const appStore = useAppStore()
</script>

<style scoped>
.toast-container {
  position: fixed;
  bottom: 2rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 1rem 1.5rem;
  border-radius: 8px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  z-index: 10000;
  cursor: pointer;
  min-width: 300px;
  max-width: 90vw;
  text-align: center;
}

.toast-content {
  display: flex;
  align-items: center;
  justify-content: center;
}

.toast-message {
  color: white;
  font-weight: 500;
}

/* Types */
.info {
  background-color: #3b82f6;
}

.success {
  background-color: #10b981;
}

.error {
  background-color: #ef4444;
}

.warn,
.warning {
  background-color: #f59e0b;
}

/* Transitions */
.toast-enter-active,
.toast-leave-active {
  transition: all 0.3s ease;
}

.toast-enter-from {
  opacity: 0;
  transform: translate(-50%, 1rem);
}

.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 1rem);
}
</style>
