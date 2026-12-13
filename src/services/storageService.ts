import { supabase } from '../lib/supabase'
import { db } from '../db'
import type { DocumentBlobRow } from '../types/domain'

export class StorageService {
  async prefetchBlob(
    bucket: 'load-order-documents' | 'expense-documents',
    storagePath: string,
    key: string,
    entityId: string,
  ): Promise<Blob | null> {
    try {
      const existing = await db.document_blobs.get(key)
      if (existing) {
        return existing.blob
      }

      const { data, error } = await supabase.storage.from(bucket).download(storagePath)
      if (error || !data) {
        console.warn(`Failed to prefetch blob for ${key} from ${bucket}/${storagePath}:`, error)
        return null
      }

      const fileName = storagePath.split('/').pop() || 'document'
      const docRow: DocumentBlobRow = {
        key,
        entity_id: entityId,
        bucket,
        storage_path: storagePath,
        mime_type: data.type || 'application/octet-stream',
        file_name: fileName,
        blob: data,
        sync_state: 'cached',
        created_at: new Date().toISOString(),
      }

      await db.document_blobs.put(docRow)
      await db.logEvent('debug', 'storage', `Prefetched and cached blob: ${key}`)
      return data
    } catch (err) {
      console.warn(`Prefetch exception for ${key}:`, err)
      return null
    }
  }

  async getBlob(key: string): Promise<DocumentBlobRow | undefined> {
    return await db.document_blobs.get(key)
  }

  async getBlobUrl(
    key: string,
    bucket?: 'load-order-documents' | 'expense-documents',
    fallbackStoragePath?: string | null,
  ): Promise<string | null> {
    const cached = await db.document_blobs.get(key)
    if (cached?.blob) {
      return URL.createObjectURL(cached.blob)
    }

    if (bucket && fallbackStoragePath && typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const { data, error } = await supabase.storage
          .from(bucket)
          .createSignedUrl(fallbackStoragePath, 3600)
        if (!error && data?.signedUrl) {
          return data.signedUrl
        }
      } catch (err) {
        console.warn(`Failed to generate signed url for ${fallbackStoragePath}:`, err)
      }
    }

    return null
  }

  async saveLocalBlob(
    key: string,
    entityId: string,
    bucket: 'load-order-documents' | 'expense-documents',
    storagePath: string,
    blob: Blob,
    fileName: string,
    mimeType: string,
  ): Promise<DocumentBlobRow> {
    const row: DocumentBlobRow = {
      key,
      entity_id: entityId,
      bucket,
      storage_path: storagePath,
      mime_type: mimeType,
      file_name: fileName,
      blob,
      sync_state: 'pending_upload',
      created_at: new Date().toISOString(),
    }

    await db.document_blobs.put(row)
    await db.logEvent('debug', 'storage', `Saved local blob to IndexedDB: ${key}`)
    return row
  }

  async ensureUploaded(key: string): Promise<string> {
    const row = await db.document_blobs.get(key)
    if (!row) {
      throw new Error(`Blob not found in local IndexedDB for key: ${key}`)
    }

    if (row.sync_state === 'uploaded') {
      return row.storage_path
    }

    const { error } = await supabase.storage
      .from(row.bucket)
      .upload(row.storage_path, row.blob, {
        contentType: row.mime_type,
        upsert: true,
      })

    if (error) {
      throw new Error(`Storage upload failed for ${key} (${row.storage_path}): ${error.message}`)
    }

    await db.document_blobs.update(key, { sync_state: 'uploaded' })
    await db.logEvent('info', 'storage', `Uploaded blob to Supabase Storage: ${key} -> ${row.storage_path}`)
    return row.storage_path
  }
}

export const storageService = new StorageService()
