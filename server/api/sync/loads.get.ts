export default defineEventHandler(async (event) => {
    // 1. Get current user ID (In real app, extract from JWT)
    // For now, we assume the client sends its ID in a header or we mock it
    // Based on specification 3.5: All data queries must be filtered by the logged-in user's Trucking hero clients ID (flddlGQcmu6bKZqIn)
    
    // Mock user identification (until full JWT implementation)
    const userId = 'recSampleUser' // This would come from auth session
    
    const { fetchTable } = useAirtable()

    // 2. Fetch User to get their Client ID and ID
    // Note: The specification mentions filtering by Client ID.
    // LoadsOrders table (tblU3sm7RfScVnlP9)
    // Filter: Only retrieve loads for the same “Trucking hero client” as the driver 
    // AND where Driver (fldHLi2WyoYjOmQUT) matches the current user.
    // AND where “Multiple loads driver update” (fldUr8WNRKJMaoKt9) does not equal “Done with loads trip” (seleb4qe4Hl8zbCIe).

    // For the sake of this standalone sync endpoint, we'll assume we know the client ID or fetch it.
    // In a production environment, we'd use the user's session.

    try {
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`
        })
        
        if (!userResponse.records || userResponse.records.length === 0) {
            return { error: 'User not found' }
        }

        const userFields = userResponse.records[0].fields
        const clientId = userFields['Trucking hero clients'] ? userFields['Trucking hero clients'][0] : null

        if (!clientId) {
            return { error: 'User has no client associated' }
        }

        // 3. Fetch Loads
        // Fields from Spec:
        // Truck (fldXlVcp7WHaVO5HM)
        // Latest note (fldlikt87CL2Hjp1e)
        // Pickup location 1 (fldPjTMrsqZjQv67q)
        
        const filterFormula = `AND(` +
            `{Trucking hero clients} = '${clientId}', ` +
            `{Driver} = '${userId}', ` +
            `{Multiple loads driver update} != 'Done with loads trip'` +
        `)`

        const loadsResponse: any = await fetchTable('LoadsOrders', {
            filterByFormula: filterFormula
        })

        return {
            loads: loadsResponse.records.map((r: any) => ({
                id: r.id,
                truckId: r.fields['Truck'] ? r.fields['Truck'][0] : '',
                truckName: r.fields['Truck name'] || 'Unknown Truck', // Use a lookup field name if available
                latestNote: r.fields['Latest note'],
                pickupLocation1: r.fields['Pickup location 1'],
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
