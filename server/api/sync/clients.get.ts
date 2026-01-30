export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        if (!clientId || !clientName) {
            return { clients: [] }
        }

        // Fetch Clients for this organization
        // filterByFormula ONLY supports Field Names
        const escapedClientName = clientName.replace(/'/g, "''")
        const filterFormula = `SEARCH('${escapedClientName}', {Trucking hero clients} & "")`
        
        const response: any = await fetchTable('Clients', {
            filterByFormula: filterFormula
        })

        return {
            clients: response.records.map((r: any) => ({
                id: r.id,
                name: r.fields['Client name'] || '',
                truckingHeroClientId: r.fields['Trucking hero clients'] || [],
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        console.error('Clients sync error:', e)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch clients from Airtable'
        })
    }
})
