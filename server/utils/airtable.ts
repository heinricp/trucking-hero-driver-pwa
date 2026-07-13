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

    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

    const levelMap: Record<string, string> = {
        'log': 'Info',
        'warn': 'Warning',
        'error': 'Error'
    };

    const logToDatabase = async (level: string, message: string, context?: any) => {
        const url = `https://api.airtable.com/v0/${baseId}/App Logs`
        try {
            await fetch(url, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({
                    records: [{
                        fields: {
                            'Timestamp': new Date().toISOString(),
                            'Level': level,
                            'Message': message,
                            'Context/Data': typeof context === 'string' ? context : (context ? JSON.stringify(context, null, 2) : '')
                        }
                    }]
                })
            })
        } catch (e) {
            console.error('Failed to log to database:', e)
        }
    }

    const log = (level: 'log' | 'warn' | 'error', message: string, context?: any) => {
        if (level === 'error') console.error(message, context)
        else if (level === 'warn') console.warn(message, context)
        else console.log(message, context)
        
        logToDatabase(levelMap[level], message, context).catch(e => console.error('Failed to log to database:', e))
    }

    const logAirtableResponse = async (response: Response, context: string) => {
        const rateLimitHeaders: Record<string, string | null> = {
            'X-Airtable-Rate-Limit-Limit': response.headers.get('X-Airtable-Rate-Limit-Limit'),
            'X-Airtable-Rate-Limit-Reset': response.headers.get('X-Airtable-Rate-Limit-Reset'),
        };

        if (response.status === 429) {
            const body = await response.clone().text();
            log('error', `[RATE LIMIT] Airtable 429 for ${context}:`, {
                headers: rateLimitHeaders,
                body: body
            });
        } else {
            log('log', `[AIRTABLE API] Response for ${context} (${response.status}):`, rateLimitHeaders);
        }
    }

    const retryFetch = async (url: string, options: any, context: string, retries = 5): Promise<Response> => {
        let attempt = 0;
        while (attempt < retries) {
            const response = await fetch(url, options);
            await logAirtableResponse(response, context);

            if (response.status === 429 && attempt < retries - 1) {
                const resetTime = parseInt(response.headers.get('X-Airtable-Rate-Limit-Reset') || `${Date.now() + 5000}`, 10);
                const delay = Math.max(resetTime - Date.now(), 1000);
                log('warn', `[RETRY] Airtable 429, retrying in ${delay}ms... (Attempt ${attempt + 1})`);
                await wait(delay);
                attempt++;
                continue;
            }
            return response;
        }
        return await fetch(url, options); // Should not reach here due to loop logic
    }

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

                const response = await retryFetch(url, {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${pat}`,
                        'Content-Type': 'application/json'
                    }
                }, `GET ${tableName}`)

                if (!response.ok) {
                    const text = await response.text()
                    log('error', `DEBUG: Airtable Error [${response.status}] for ${tableName}:`, text)
                    throw new Error(`Airtable API Error: ${response.status} ${response.statusText}`)
                }

                const data: any = await response.json()
                allRecords = allRecords.concat(data.records || [])
                offset = data.offset
            } while (offset)

            return { records: allRecords }
        } catch (error) {
            log('error', `Airtable fetch error for ${tableName}:`, error)
            throw error
        }
    }

    const updateRecord = async (tableName: string, recordId: string, fields: any) => {
        const url = `https://api.airtable.com/v0/${baseId}/${tableName}/${recordId}`

        try {
            const response = await retryFetch(url, {
                method: 'PATCH',
                headers: getHeaders(),
                body: JSON.stringify({ fields })
            }, `PATCH ${tableName}/${recordId}`)

            if (!response.ok) {
                const errorText = await response.text()
                log('error', `DEBUG: Airtable Update Error [${response.status}]:`, errorText)
                throw createError({
                    statusCode: response.status,
                    statusMessage: `Airtable Update Error: ${errorText}`
                })
            }

            return await response.json()
        } catch (error) {
            log('error', 'Airtable update error:', error)
            throw error
        }
    }

    const createRecords = async (tableName: string, records: { fields: any }[]) => {
        const url = `https://api.airtable.com/v0/${baseId}/${tableName}`

        try {
            const response = await retryFetch(url, {
                method: 'POST',
                headers: getHeaders(),
                body: JSON.stringify({ records })
            }, `POST ${tableName}`)

            if (!response.ok) {
                const errorText = await response.text()
                log('error', `DEBUG: Airtable Create Error [${response.status}]:`, errorText)
                throw createError({
                    statusCode: response.status,
                    statusMessage: `Airtable Create Error: ${errorText}`
                })
            }

            return await response.json()
        } catch (error) {
            log('error', 'Airtable create error:', error)
            throw error
        }
    }

    return {
        fetchTable,
        updateRecord,
        createRecords
    }
}
