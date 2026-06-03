export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        // 1. Get User's Current Load reference
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`,
            fields: ['Current load']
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
        // We also optionally verify the client if clientName is available
        let filterFormula = `AND(` +
            `{Our reference number} = '${currentLoadRef}', ` +
            `{Multiple loads driver update} != 'Done with loads trip'` +
        `)`
        
        if (clientName) {
            // Adding client filter for extra security as per Requirement 3.5
            const escapedClientName = clientName.replace(/'/g, "''")
            filterFormula = `AND(` +
                `{Our reference number} = '${currentLoadRef}', ` +
                `{Multiple loads driver update} != 'Done with loads trip', ` +
                `SEARCH('${escapedClientName}', {Trucking hero clients} & "")` +
            `)`
        }

        const loadsResponse: any = await fetchTable('LoadsOrders', {
            filterByFormula: filterFormula
        })

        return {
            loads: loadsResponse.records.map((r: any) => ({
                id: r.id,
                referenceNumber: parseInt(r.fields['Our reference number']) || 0,
                truckId: Array.isArray(r.fields['Truck']) ? r.fields['Truck'][0] : (r.fields['Truck'] || ''), 
                truckName: '', // Will be enriched client-side
                truckingHeroClientId: Array.isArray(r.fields['Trucking hero clients']) ? r.fields['Trucking hero clients'][0] : (r.fields['Trucking hero clients'] || ''),
                loadClientId: Array.isArray(r.fields['Clients']) ? r.fields['Clients'][0] : (r.fields['Clients'] || ''),
                loadClientName: Array.isArray(r.fields['Client name (from Clients)']) ? r.fields['Client name (from Clients)'][0] : (r.fields['Client name (from Clients)'] || ''),
                latestNote: r.fields['Latest note from driver'],
                pickupLocation1: Array.isArray(r.fields['Pickup location 1']) ? r.fields['Pickup location 1'][0] : (r.fields['Pickup location 1'] || ''),
                dropOffLocation1: Array.isArray(r.fields['Drop off location 1']) ? r.fields['Drop off location 1'][0] : (r.fields['Drop off location 1'] || ''),
                multiplePickupLocations: parseInt(r.fields['Multiple Pickup locations']) || 0,
                multipleDropOffLocations: parseInt(r.fields['Multiple Drop off locations']) || 0,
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
