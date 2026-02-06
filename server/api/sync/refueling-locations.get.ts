export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        if (!clientId || !clientName) {
            return { refuelingLocations: [], truckingHeroClients: [] }
        }

        // 3. Fetch Refueling Locations for this client
        // Formula must use Name because linked fields evaluate to names in formulas
        const escapedClientName = clientName.replace(/'/g, "''")
        const locationsFilter = `SEARCH('${escapedClientName}', {Trucking hero client} & "")`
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
                fuelPrice: r.fields['Current fuel price/L (pre neg)'] !== undefined ? parseFloat(r.fields['Current fuel price/L (pre neg)']) : null,
                updatedAt: Date.now()
            })),
            truckingHeroClients: [{
                id: clientId,
                name: clientName,
                updatedAt: Date.now()
            }]
        }
    } catch (e: any) {
        console.error('Refueling locations sync error:', e)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch refueling locations from Airtable'
        })
    }
})
