<template>
  <div class="document-capture">
    <div class="header">
      <h4>{{ title }}</h4>
      <p v-if="description" class="subtitle">{{ description }}</p>
    </div>

    <div v-if="images.length > 0" class="image-preview-grid">
      <div v-for="(img, index) in images" :key="index" class="preview-item">
        <img :src="img.preview" alt="Captured document" />
        <button type="button" class="remove-btn" @click="removeImage(index)">×</button>
      </div>
      <label class="add-more-card">
        <input type="file" accept="image/*" capture="environment" @change="onFileChange" />
        <span class="icon">+</span>
        <span class="text">Add Page</span>
      </label>
    </div>

    <div v-else class="empty-capture">
      <label class="capture-btn-large">
        <input type="file" accept="image/*" capture="environment" @change="onFileChange" />
        <span class="icon">📷</span>
        <span class="text">Tap to Capture Document</span>
      </label>
    </div>

    <div v-if="images.length > 0" class="page-count">
      {{ images.length }} page(s) captured
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { compressImage } from '@/utils/image'

defineProps<{
  title: string
  description?: string
}>()

const emit = defineEmits<{
  (e: 'update:images', images: Blob[]): void
}>()

interface CapturedImage {
  blob: Blob
  preview: string
}

const images = ref<CapturedImage[]>([])

async function onFileChange(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return

  try {
    // Compress image (max 1024px)
    const compressedBlob = await compressImage(file, 1024, 1024)
    const preview = URL.createObjectURL(compressedBlob)
    images.value.push({ blob: compressedBlob, preview })

    emit('update:images', images.value.map((img) => img.blob))
  } catch (err) {
    console.error('Image compression failed:', err)
    // Fallback to original if compression fails
    const preview = URL.createObjectURL(file)
    images.value.push({ blob: file, preview })
    emit('update:images', images.value.map((img) => img.blob))
  }

  // Reset input
  ;(e.target as HTMLInputElement).value = ''
}

function removeImage(index: number) {
  const removed = images.value.splice(index, 1)[0]
  if (removed) {
    URL.revokeObjectURL(removed.preview)
  }
  emit('update:images', images.value.map((img) => img.blob))
}
</script>

<style scoped>
.document-capture {
  margin-bottom: 2rem;
  background: var(--card-background);
  padding: 1rem;
  border-radius: 12px;
  border: 1px solid var(--border-color);
}

.header h4 {
  margin: 0;
  color: var(--text-color);
}

.subtitle {
  font-size: 0.875rem;
  color: var(--text-muted);
  margin: 0.25rem 0 1rem 0;
}

.image-preview-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

.preview-item {
  position: relative;
  aspect-ratio: 3/4;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--border-color);
}

.preview-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.remove-btn {
  position: absolute;
  top: 4px;
  right: 4px;
  background: rgba(0, 0, 0, 0.6);
  color: white;
  border: none;
  border-radius: 50%;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  cursor: pointer;
}

.add-more-card {
  aspect-ratio: 3/4;
  border: 2px dashed var(--border-color);
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  background: var(--background-color);
}

.add-more-card input,
.capture-btn-large input {
  display: none;
}

.add-more-card .icon {
  font-size: 1.5rem;
  color: var(--text-muted);
}

.add-more-card .text {
  font-size: 0.75rem;
  color: var(--text-muted);
  margin-top: 0.25rem;
}

.empty-capture {
  width: 100%;
}

.capture-btn-large {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 2rem 1rem;
  border: 2px dashed var(--border-color);
  border-radius: 8px;
  cursor: pointer;
  background: var(--background-color);
  transition: all 0.2s;
}

.capture-btn-large:hover {
  border-color: var(--primary-color);
  background: var(--hover-color, rgba(0, 0, 0, 0.02));
}

.capture-btn-large .icon {
  font-size: 2.5rem;
  margin-bottom: 0.5rem;
}

.capture-btn-large .text {
  font-weight: 600;
  color: var(--primary-color);
}

.page-count {
  margin-top: 0.75rem;
  font-size: 0.75rem;
  color: var(--text-muted);
  text-align: right;
}
</style>
