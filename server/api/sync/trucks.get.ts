export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        // 1. Get User's Client Name first
        // We use cellFormat: 'string' to get the display name of the client
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`,
            cellFormat: 'string',
            timeZone: 'Africa/Johannesburg',
            userLocale: 'en-US'
        })
        
        if (!userResponse.records || userResponse.records.length === 0) {
            throw createError({
                statusCode: 404,
                statusMessage: 'User not found'
            })
        }

        const userFields = userResponse.records[0].fields
        // When using cellFormat: 'string', linked fields return the display name(s)
        const clientName = userFields['Trucking hero clients'] || ''

        if (!clientName) {
            return { trucks: [] }
        }

        // 2. Fetch Active Trucks for this client
        // Specs: filter for the “Trucking Hero Client” and “Active status” equals “Active”
        // Field IDs: Trucking Hero Client (fld9w3TYTlPhtQjpx), Active status (fldFcssIhFcWWzhx5), Active (selkBMv5JK47BEhoS)
        // Guideline 4.4: When using filterByFormula, you must use field names.
        
        const filterFormula = `AND(` +
            `{Trucking Hero Client} = '${clientName}', ` +
            `{Active status} = 'Active'` +
        `)`

        const trucksResponse: any = await fetchTable('Trucks', {
            filterByFormula: filterFormula
        })

        return {
            trucks: trucksResponse.records.map((r: any) => ({
                id: r.id,
                name: r.fields['Truck Name/Number'] || 'Unknown',
                reg: r.fields['Registration number'] || '',
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to fetch trucks from Airtable'
        })
    }
})
