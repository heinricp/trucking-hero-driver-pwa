export const useAirtable = () => {
    const config = useRuntimeConfig()

    // Trim credentials to avoid whitespace issues
    const pat = config.airtablePat ? config.airtablePat.trim() : ''
    const baseId = config.airtableBaseId ? config.airtableBaseId.trim() : ''

    if (!pat || !baseId) {
        throw new Error('Airtable configuration missing')
    }

    const getHeaders = () => ({
        Authorization: `Bearer ${pat}`,
        'Content-Type': 'application/json'
    })

    const fetchTable = async (tableName: string, options: any = {}) => {
        const params = new URLSearchParams()
        for (const [key, value] of Object.entries(options)) {
            if (value === undefined || value === null) continue
            
            if (Array.isArray(value)) {
                value.forEach(v => params.append(`${key}[]`, v))
            } else {
                params.append(key, String(value))
            }
        }
        const query = params.toString()
        const url = `https://api.airtable.com/v0/${baseId}/${tableName}?${query}`

        const headers = {
            'Authorization': `Bearer ${pat}`,
            'Content-Type': 'application/json'
        }

        try {
            // Using native fetch to rule out ofetch issues and get error body
            const response = await fetch(url, {
                method: 'GET',
                headers: headers
            })

            if (!response.ok) {
                const text = await response.text()
                console.error('DEBUG: Error Response Body:', text)
                throw new Error(`Airtable API Error: ${response.status} ${response.statusText}`)
            }

            return await response.json()
        } catch (error) {
            console.error('Airtable fetch error:', error)
            throw error
        }
    }

    const updateRecord = async (tableName: string, recordId: string, fields: any) => {
        const url = `https://api.airtable.com/v0/${baseId}/${tableName}/${recordId}`

        try {
            const response = await fetch(url, {
                method: 'PATCH',
                headers: getHeaders(),
                body: JSON.stringify({ fields })
            })

            if (!response.ok) {
                const errorText = await response.text()
                console.error(`DEBUG: Airtable Update Error [${response.status}]:`, errorText)
                throw createError({
                    statusCode: response.status,
                    statusMessage: `Airtable Update Error: ${errorText}`
                })
            }

            return await response.json()
        } catch (error) {
            console.error('Airtable update error:', error)
            throw error
        }
    }

    return {
        fetchTable,
        updateRecord
    }
}
