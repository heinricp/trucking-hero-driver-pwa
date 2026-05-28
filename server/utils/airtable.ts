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
        let allRecords: any[] = []
        let offset: string | undefined = undefined

        const baseParams = new URLSearchParams()
        for (const [key, value] of Object.entries(options)) {
            if (value === undefined || value === null) continue
            
            if (Array.isArray(value)) {
                value.forEach(v => baseParams.append(`${key}[]`, v))
            } else {
                baseParams.append(key, String(value))
            }
        }

        try {
            do {
                const params = new URLSearchParams(baseParams)
                if (offset) {
                    params.append('offset', offset)
                }

                const query = params.toString()
                const url = `https://api.airtable.com/v0/${baseId}/${tableName}?${query}`

                const response = await fetch(url, {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${pat}`,
                        'Content-Type': 'application/json'
                    }
                })

                if (!response.ok) {
                    const text = await response.text()
                    console.error(`DEBUG: Airtable Error [${response.status}] for ${tableName}:`, text)
                    throw new Error(`Airtable API Error: ${response.status} ${response.statusText}`)
                }

                const data: any = await response.json()
                allRecords = allRecords.concat(data.records || [])
                offset = data.offset
            } while (offset)

            return { records: allRecords }
        } catch (error) {
            console.error(`Airtable fetch error for ${tableName}:`, error)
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

    const createRecords = async (tableName: string, records: { fields: any }[]) => {
        const url = `https://api.airtable.com/v0/${baseId}/${tableName}`

        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({ records })
            })

            if (!response.ok) {
                const errorText = await response.text()
                console.error(`DEBUG: Airtable Create Error [${response.status}]:`, errorText)
                throw createError({
                    statusCode: response.status,
                    statusMessage: `Airtable Create Error: ${errorText}`
                })
            }

            return await response.json()
        } catch (error) {
            console.error('Airtable create error:', error)
            throw error
        }
    }

    return {
        fetchTable,
        updateRecord,
        createRecords
    }
}
