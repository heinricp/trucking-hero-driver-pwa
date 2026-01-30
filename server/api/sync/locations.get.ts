export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        if (!clientId || !clientName) {
            return { locations: [] }
        }

        // Fetch Locations for this client
        const escapedClientName = clientName.replace(/'/g, "''")
        const locationsFilter = `SEARCH('${escapedClientName}', {Trucking hero clients} & "")`
        const locationsResponse: any = await fetchTable('Locations', {
            filterByFormula: locationsFilter
        })

        return {
            locations: locationsResponse.records.map((r: any) => ({
                id: r.id,
                name: r.fields['Short Location Name'] || 'Unknown Location',
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        console.error('Locations sync error:', e)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch locations from Airtable'
        })
    }
})
