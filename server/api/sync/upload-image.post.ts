export default defineEventHandler(async (event) => {
    const { userId } = useAuth(event)
    const config = useRuntimeConfig()
    
    // Airtable Content API requirements
    const pat = config.airtablePat?.trim()
    const baseId = config.airtableBaseId?.trim()

    if (!pat || !baseId) {
        throw createError({
            statusCode: 500,
            statusMessage: 'Airtable configuration missing'
        })
    }

    // Read Multipart FormData
    const formData = await readMultipartFormData(event)
    if (!formData) {
        throw createError({ statusCode: 400, statusMessage: 'No form data' })
    }

    const recordId = formData.find(p => p.name === 'recordId')?.data.toString()
    const fieldId = formData.find(p => p.name === 'fieldId')?.data.toString()
    const file = formData.find(p => p.name === 'file')

    if (!recordId || !fieldId || !file) {
        throw createError({ statusCode: 400, statusMessage: 'Missing recordId, fieldId or file' })
    }

    const filename = file.filename || 'upload.jpg'
    const contentType = file.type || 'image/jpeg'

    const url = `https://content.airtable.com/v0/${baseId}/${recordId}/${fieldId}/uploadAttachment`

    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${pat}`,
                'Content-Type': contentType,
                'X-Airtable-Filename': filename
            },
            body: file.data // Binary data
        })

        if (!response.ok) {
            const errorText = await response.text()
            console.error('Airtable Content API error:', errorText)
            throw createError({
                statusCode: response.status,
                statusMessage: `Airtable Content API Error: ${response.statusText}`
            })
        }

        const result = await response.json()
        return { success: true, result }
    } catch (e: any) {
        console.error('Upload error:', e)
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to upload image to Airtable'
        })
    }
})
