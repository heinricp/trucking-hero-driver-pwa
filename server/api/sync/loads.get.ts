export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        // 1. Get User's Client ID first
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`
        })
        
        if (!userResponse.records || userResponse.records.length === 0) {
            return { error: 'User not found' }
        }

        const userFields = userResponse.records[0].fields
        const currentLoadRaw = userFields['Current load']
        const currentLoadRef = Array.isArray(currentLoadRaw) ? currentLoadRaw[0] : (currentLoadRaw || null)

        if (!currentLoadRef) {
            return { loads: [] } // No current load assigned
        }

        // 2. Fetch the specific Load by its Reference Number
        // We filter by reference number and ensure it's not marked as done
        const filterFormula = `AND(` +
            `{Our reference number} = '${currentLoadRef}', ` +
            `{Multiple loads driver update} != 'Done with loads trip'` +
        `)`

        // Use cellFormat: 'string' to get display names for linked records (Truck, Locations)
        // Note: timeZone and userLocale are REQUIRED when using cellFormat: 'string'
        const loadsResponse: any = await fetchTable('LoadsOrders', {
            filterByFormula: filterFormula,
            cellFormat: 'string',
            timeZone: 'Africa/Johannesburg',
            userLocale: 'en-US'
        })

        return {
            loads: loadsResponse.records.map((r: any) => ({
                id: r.id,
                // With cellFormat: 'string', we might need to parse the reference number
                referenceNumber: parseInt(r.fields['Our reference number']) || 0,
                truckId: r.fields['Truck'] || '', 
                truckName: r.fields['Truck'] || 'Unknown Truck', 
                clientName: r.fields['Clients'] || '',
                latestNote: r.fields['Latest note from driver'],
                pickupLocation1: r.fields['Pickup location 1'] || '',
                dropOffLocation1: r.fields['Drop off location 1'] || '',
                multipleLoadsDriverUpdate: r.fields['Multiple loads driver update'] || '',
                updatedAt: Date.now()
            }))
        }
    } catch (e: any) {
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch loads from Airtable'
        })
    }
})
