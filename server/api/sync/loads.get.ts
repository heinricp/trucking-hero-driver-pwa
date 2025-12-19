export default defineEventHandler(async (event) => {
    const { userId } = useAuth(event)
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
        // Field ID for "Trucking hero clients" is flddlGQcmu6bKZqIn (per Spec 3.5)
        const clientId = userFields['Trucking hero clients'] ? userFields['Trucking hero clients'][0] : null

        if (!clientId) {
            return { error: 'User has no client associated' }
        }

        // 2. Fetch Loads using specific Field names from specification (Airtable formulas require names)
        // Field names (with IDs for reference):
        // - "Trucking hero clients" (flddlGQcmu6bKZqIn)
        // - "Driver" (fldHLi2WyoYjOmQUT)
        // - "Multiple loads driver update" (fldUr8WNRKJMaoKt9)
        // - "Truck" (fldXlVcp7WHaVO5HM)
        // - "Latest note" (fldlikt87CL2Hjp1e)
        // - "Pickup location 1" (fldPjTMrsqZjQv67q)
        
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
                truckName: r.fields['Truck name'] || 'Unknown Truck', // Lookup field might not have ID provided in spec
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
