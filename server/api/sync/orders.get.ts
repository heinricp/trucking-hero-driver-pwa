export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        if (!clientId || !clientName) {
            return { orders: [] }
        }

        // 3. Fetch Recent Fuel Orders from "All driver expenses"
        // Show Open orders OR completed in last 15 days
        const fifteenDaysAgoDate = new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
        const escapedClientName = clientName.replace(/'/g, "''")
        
        const filterFormula = `AND(` +
            `SEARCH('${escapedClientName}', {Trucking hero clients} & ""), ` +
            `{Fuel expense} = 'Fuel', ` +
            `OR(` +
                `{Liters pumped} = BLANK(), ` +
                `{Liters pumped} < 0, ` +
                `IS_AFTER({Date and time}, '${fifteenDaysAgoDate}')` +
            `)` +
        `)`

        const ordersResponse: any = await fetchTable('All driver expenses', {
            filterByFormula: filterFormula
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
                status: (r.fields['Liters pumped'] !== undefined && r.fields['Liters pumped'] !== null && r.fields['Liters pumped'] !== '') ? 'synced' : 'pending',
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
                truckingHeroClientId: clientId,
                fuelExpense: r.fields['Fuel expense'] || '',
                updatedAt: r.fields['Date and time'] ? new Date(r.fields['Date and time']).getTime() : Date.now(),
                supplierOrderNr: r.fields['Supplier order nr'],
                supplierOrderDocUrl: r.fields['Supplier order doc']?.[0]?.url,
                supplierOrderDocFilename: r.fields['Supplier order doc']?.[0]?.filename,
                litersPumped: (r.fields['Liters pumped'] !== undefined && r.fields['Liters pumped'] !== null && r.fields['Liters pumped'] !== '') ? parseFloat(r.fields['Liters pumped']) : undefined,
                odometer: r.fields['Odometer'] ? parseInt(r.fields['Odometer']) : undefined,
                odometerPhotoUrls: r.fields['Odometer photo']?.map((att: any) => att.url) || [],
                pumpPhotoUrls: r.fields['Pump photo']?.map((att: any) => att.url) || [],
                slipPhotoUrls: r.fields['Slip photo']?.map((att: any) => att.url) || [],
                amountRand: r.fields['Amount (Rand)'] ? parseFloat(r.fields['Amount (Rand)']) : undefined,
                deleted: !!r.fields['Deleted'],
                refuelingLocationName: r.fields['Refueling location'] || '',
                addedBy: r.fields['Added by'] || '',
                lastEditedBy: r.fields['Last edited by'] || '',
                hasPredefinedRate: (Array.isArray(r.fields['Has predefined rate (from Refueling location)']) ? r.fields['Has predefined rate (from Refueling location)'][0] === 'Yes' : r.fields['Has predefined rate (from Refueling location)'] === 'Yes'),
                fuelPrice: (
                    (Array.isArray(r.fields['Current fuel price/L (pre neg) (from Refueling location)']) ? parseFloat(r.fields['Current fuel price/L (pre neg) (from Refueling location)'][0]) : null) ??
                    (Array.isArray(r.fields['Current fuel price/L (pre neg)']) ? parseFloat(r.fields['Current fuel price/L (pre neg)'][0]) : (r.fields['Current fuel price/L (pre neg)'] !== undefined ? parseFloat(r.fields['Current fuel price/L (pre neg)']) : null))
                ) ?? null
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
