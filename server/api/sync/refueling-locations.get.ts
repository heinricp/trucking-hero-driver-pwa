export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        // 1. Get User's Client ID
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`
        })
        
        if (!userResponse.records || userResponse.records.length === 0) {
            return { error: 'User not found' }
        }

        const userClientIdRaw = userResponse.records[0].fields['Trucking hero clients']
        const userClientId = Array.isArray(userClientIdRaw) ? userClientIdRaw[0] : userClientIdRaw

        if (!userClientId) {
            return { refuelingLocations: [], truckingHeroClients: [] }
        }

        // 2. Fetch the Client details (to get Name for filtering locations and for client table)
        const clientResponse: any = await fetchTable('Trucking hero clients', {
            filterByFormula: `RECORD_ID() = '${userClientId}'`
        })

        if (!clientResponse.records || clientResponse.records.length === 0) {
            return { refuelingLocations: [], truckingHeroClients: [] }
        }

        const clientRecord = clientResponse.records[0]
        const clientName = clientRecord.fields['Client']

        // 3. Fetch Refueling Locations for this client
        // Formula must use Name because linked fields evaluate to names in formulas
        const locationsFilter = `SEARCH('${clientName}', {Trucking hero client} & "")`
        const locationsResponse: any = await fetchTable('Refueling locations', {
            filterByFormula: locationsFilter
        })

        return {
            refuelingLocations: locationsResponse.records.map((r: any) => ({
                id: r.id,
                stationName: r.fields['Refueling Station Name'] || '',
                shortName: r.fields['Short Name'] || '',
                truckingHeroClientId: r.fields['Trucking hero client'] || [],
                gisLink: r.fields['GIS link'],
                streetNameNumber: r.fields['Street name and number'],
                cityTown: r.fields['City/town'],
                province: r.fields['Province'],
                updatedAt: Date.now()
            })),
            truckingHeroClients: clientResponse.records.map((r: any) => ({
                id: r.id,
                name: r.fields['Client'] || '',
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        console.error('Refueling locations sync error:', e)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch refueling locations from Airtable'
        })
    }
})
