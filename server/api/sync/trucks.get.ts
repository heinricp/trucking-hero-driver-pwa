export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        if (!clientName) {
            return { trucks: [] }
        }

        // 2. Fetch Active Trucks for this client
        // Specs: filter for the “Trucking Hero Client” and “Active status” equals “Active”
        // Field IDs: Trucking Hero Client (fld9w3TYTlPhtQjpx), Active status (fldFcssIhFcWWzhx5), Active (selkBMv5JK47BEhoS)
        // Guideline 4.4: When using filterByFormula, you must use field names.
        
        const escapedClientName = clientName.replace(/'/g, "''")
        
        const filterFormula = `AND(` +
            `{Trucking Hero Client} = '${escapedClientName}', ` +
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
                maxRangePerTankKm: r.fields['Max range per tank (Km)'],
                fuelTankCapacityL: r.fields['Fuel tank capacity (L)'],
                maxOdometerCurrentMonth: r.fields['Max Odometer Current month'],
                maxTruckWeightTons: r.fields['Max truck weight (Tons)'],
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
