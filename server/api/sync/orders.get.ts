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
            return { orders: [] }
        }

        // 2. Fetch the Client details (to get Name for filtering)
        const clientResponse: any = await fetchTable('Trucking hero clients', {
            filterByFormula: `RECORD_ID() = '${userClientId}'`
        })

        if (!clientResponse.records || clientResponse.records.length === 0) {
            return { orders: [] }
        }

        const clientName = clientResponse.records[0].fields['Client']

        // 3. Fetch Recent Fuel Orders from "All driver expenses"
        // Show Open orders OR completed in last 7 days
        const sevenDaysAgoDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        
        const filterFormula = `AND(` +
            `SEARCH('${clientName}', {Trucking hero clients} & ""), ` +
            `{Fuel expense} = 'Fuel', ` +
            `OR({Liters pumped} = BLANK(), IS_AFTER({Date and time}, '${sevenDaysAgoDate}'))` +
        `)`

        const ordersResponse: any = await fetchTable('All driver expenses', {
            filterByFormula: filterFormula,
            timeZone: 'Africa/Johannesburg',
            userLocale: 'en-US'
        })

        // Fetching Truck names from Truck table is expensive per record.
        // Let's try to use the linked field value as string if possible.
        // But Airtable API doesn't allow mixed formats.
        // Instead, let's look for common lookup field names for Truck Name.
        // In the schema, the Truck table primary field is "Truck Name/Number".
        // The All driver expenses table might have a lookup for it.

        return {
            orders: ordersResponse.records.map((r: any) => ({
                id: r.id,
                status: r.fields['Liters pumped'] ? 'synced' : 'pending',
                date: r.fields['Date and time'] || new Date().toISOString(),
                station: '',
                // In json format, linked fields are arrays of IDs
                truckId: Array.isArray(r.fields['Truck']) ? r.fields['Truck'][0] : (r.fields['Truck'] || ''),
                // Fallback sequence for truckName:
                // 1. "Truck name (from Truck)" - common naming convention
                // 2. "Truck Name/Number (from Truck)" - based on primary field name
                // 3. "Truck" - if it was fetched as string (but we are in json)
                truckName: (
                    (Array.isArray(r.fields['Truck name (from Truck)']) ? r.fields['Truck name (from Truck)'][0] : r.fields['Truck name (from Truck)']) ||
                    (Array.isArray(r.fields['Truck Name/Number (from Truck)']) ? r.fields['Truck Name/Number (from Truck)'][0] : r.fields['Truck Name/Number (from Truck)']) ||
                    ''
                ),
                truckingHeroClientId: userClientId,
                fuelExpense: r.fields['Fuel expense'] || '',
                updatedAt: r.fields['Date and time'] ? new Date(r.fields['Date and time']).getTime() : Date.now(),
                supplierOrderNr: r.fields['Supplier order nr'],
                supplierOrderDocUrl: r.fields['Supplier order doc']?.[0]?.url,
                litersPumped: r.fields['Liters pumped'] ? parseFloat(r.fields['Liters pumped']) : undefined,
                odometer: r.fields['Odometer'] ? parseInt(r.fields['Odometer']) : undefined,
                amountRand: r.fields['Amount (Rand)'] ? parseFloat(r.fields['Amount (Rand)']) : undefined,
                refuelingLocationName: r.fields['Refueling location'] || '',
                hasPredefinedRate: (Array.isArray(r.fields['Has predefined rate (from Refueling location)']) ? r.fields['Has predefined rate (from Refueling location)'][0] === 'Yes' : r.fields['Has predefined rate (from Refueling location)'] === 'Yes'),
                fuelPrice: (
                    (Array.isArray(r.fields['Current fuel price/L (pre neg) (from Refueling location)']) ? parseFloat(r.fields['Current fuel price/L (pre neg) (from Refueling location)'][0]) : undefined) ||
                    (Array.isArray(r.fields['Current fuel price/L (pre neg)']) ? parseFloat(r.fields['Current fuel price/L (pre neg)'][0]) : (r.fields['Current fuel price/L (pre neg)'] ? parseFloat(r.fields['Current fuel price/L (pre neg)']) : undefined))
                )
            }))
        }
    } catch (e: any) {
        console.error('Orders sync error:', e)
        throw createError({
            statusCode: 500,
            statusMessage: 'Failed to fetch orders from Airtable'
        })
    }
})
