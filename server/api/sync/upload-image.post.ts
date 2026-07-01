export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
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

    // Read JSON payload
    const body = await readBody(event)
    if (!body) {
        throw createError({ statusCode: 400, statusMessage: 'No body data' })
    }

    const { recordId, fieldId, filename, contentType, file } = body
    console.log(`[DEBUG_LOG] Uploading attachment: ${filename} (${contentType}) to record ${recordId}, field ${fieldId}`)

    console.log(`[DEBUG_LOG] Received recordId: ${recordId}, fieldId: ${fieldId}`)
    if (file) {
        console.log(`[DEBUG_LOG] Received Base64 file: filename=${filename}, type=${contentType}, size=${file.length} chars`)
        
        // Base64 to approximate bytes: length * 0.75
        const approxSizeInBytes = file.length * 0.75
        if (approxSizeInBytes > 5 * 1024 * 1024) {
            console.error(`[DEBUG_LOG] Payload too large: ~${approxSizeInBytes} bytes`)
            throw createError({ 
                statusCode: 413, 
                statusMessage: 'Payload Too Large: Image exceeds 5MB limit' 
            })
        }
    }

    if (!recordId || !fieldId || !file) {
        console.error('[DEBUG_LOG] Missing data:', { recordId, fieldId, hasFile: !!file })
        throw createError({ statusCode: 400, statusMessage: 'Missing recordId, fieldId or file' })
    }

    // recordId validation
    if (!recordId.startsWith('rec')) {
        console.error(`[DEBUG_LOG] Invalid recordId: ${recordId}. Must start with 'rec'`)
        throw createError({ statusCode: 400, statusMessage: `Invalid recordId: ${recordId}` })
    }

    const url = `https://content.airtable.com/v0/${baseId}/${recordId}/${fieldId}/uploadAttachment`

    console.log(`[DEBUG_LOG] Uploading to Airtable Content API: ${url}`)

    try {
        const fetchOptions: any = {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${pat}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                filename,
                contentType,
                file
            })
        }

        console.log(`[DEBUG_LOG] Sending fetch request to Airtable (JSON payload)...`)
        const response = await fetch(url, fetchOptions)

        if (!response.ok) {
            const errorText = await response.text()
            console.error('Airtable Content API error text:', errorText)
            console.error('Airtable Content API status:', response.status, response.statusText)
            
            // Try to parse as JSON for better error reporting if it is JSON
            let detailedError = errorText
            try {
                const parsed = JSON.parse(errorText)
                detailedError = JSON.stringify(parsed)
            } catch (e) {}

            throw createError({
                statusCode: response.status,
                statusMessage: `Airtable Content API Error: ${response.statusText} - ${detailedError}`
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
