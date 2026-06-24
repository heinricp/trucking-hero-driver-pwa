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
            filterByFormula: filterFormula,
            fields: [
                'Our reference number',
                'Truck',
                'Trucking hero clients',
                'Clients',
                'Client name (from Clients)',
                'Latest note from driver',
                'Pickup location 1',
                'Drop off location 1',
                'Multiple Pickup locations',
                'Multiple Drop off locations',
                'Multiple loads driver update',
                'Alt route (Pickup)',
                'Alt route (Drop off)',
                'Alt scale/sample location',
                'GIS Coordinate (from Alt scale/sample location)',
                'GIS Coordinate (from Pickup location 1)',
                'Pickup Date',
                'Pickup time',
                'Pickup location 2',
                'GIS Coordinate (from Pickup location 2)',
                'Pickup location 3',
                'GIS Coordinate (from Pickup location 3)',
                'GIS Coordinate (from Drop off location 1)',
                'Drop off Date',
                'Dropoff time',
                'Drop off location 2',
                'GIS Coordinate (from Drop off location 2)',
                'Drop off location 3',
                'GIS Coordinate (from Drop off location 3)',
                'Drop off location 4',
                'GIS Coordinate (from Drop off location 4)',
                'Drop off location 5',
                'GIS Coordinate (from Drop off location 5)',
                'Note Driver to Manager',
                'Truckstop order document'
            ]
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
                // New fields for Load Detail page
                altRoutePickup: r.fields['Alt route (Pickup)'],
                altRouteDropOff: r.fields['Alt route (Drop off)'],
                altScaleSampleLocation: Array.isArray(r.fields['Alt scale/sample location']) ? r.fields['Alt scale/sample location'][0] : (r.fields['Alt scale/sample location'] || ''),
                gisAltScaleSampleLocation: Array.isArray(r.fields['GIS Coordinate (from Alt scale/sample location)']) ? r.fields['GIS Coordinate (from Alt scale/sample location)'] : (r.fields['GIS Coordinate (from Alt scale/sample location)'] ? [r.fields['GIS Coordinate (from Alt scale/sample location)']] : []),
                gisPickupLocation1: Array.isArray(r.fields['GIS Coordinate (from Pickup location 1)']) ? r.fields['GIS Coordinate (from Pickup location 1)'] : (r.fields['GIS Coordinate (from Pickup location 1)'] ? [r.fields['GIS Coordinate (from Pickup location 1)']] : []),
                pickupDate: r.fields['Pickup Date'],
                pickupTime: r.fields['Pickup time'],
                pickupLocation2: Array.isArray(r.fields['Pickup location 2']) ? r.fields['Pickup location 2'][0] : (r.fields['Pickup location 2'] || ''),
                gisPickupLocation2: Array.isArray(r.fields['GIS Coordinate (from Pickup location 2)']) ? r.fields['GIS Coordinate (from Pickup location 2)'] : (r.fields['GIS Coordinate (from Pickup location 2)'] ? [r.fields['GIS Coordinate (from Pickup location 2)']] : []),
                pickupLocation3: Array.isArray(r.fields['Pickup location 3']) ? r.fields['Pickup location 3'][0] : (r.fields['Pickup location 3'] || ''),
                gisPickupLocation3: Array.isArray(r.fields['GIS Coordinate (from Pickup location 3)']) ? r.fields['GIS Coordinate (from Pickup location 3)'] : (r.fields['GIS Coordinate (from Pickup location 3)'] ? [r.fields['GIS Coordinate (from Pickup location 3)']] : []),
                gisDropOffLocation1: Array.isArray(r.fields['GIS Coordinate (from Drop off location 1)']) ? r.fields['GIS Coordinate (from Drop off location 1)'] : (r.fields['GIS Coordinate (from Drop off location 1)'] ? [r.fields['GIS Coordinate (from Drop off location 1)']] : []),
                dropOffDate: r.fields['Drop off Date'],
                dropoffTime: r.fields['Dropoff time'],
                dropOffLocation2: Array.isArray(r.fields['Drop off location 2']) ? r.fields['Drop off location 2'][0] : (r.fields['Drop off location 2'] || ''),
                gisDropOffLocation2: Array.isArray(r.fields['GIS Coordinate (from Drop off location 2)']) ? r.fields['GIS Coordinate (from Drop off location 2)'] : (r.fields['GIS Coordinate (from Drop off location 2)'] ? [r.fields['GIS Coordinate (from Drop off location 2)']] : []),
                dropOffLocation3: Array.isArray(r.fields['Drop off location 3']) ? r.fields['Drop off location 3'][0] : (r.fields['Drop off location 3'] || ''),
                gisDropOffLocation3: Array.isArray(r.fields['GIS Coordinate (from Drop off location 3)']) ? r.fields['GIS Coordinate (from Drop off location 3)'] : (r.fields['GIS Coordinate (from Drop off location 3)'] ? [r.fields['GIS Coordinate (from Drop off location 3)']] : []),
                dropOffLocation4: Array.isArray(r.fields['Drop off location 4']) ? r.fields['Drop off location 4'][0] : (r.fields['Drop off location 4'] || ''),
                gisDropOffLocation4: Array.isArray(r.fields['GIS Coordinate (from Drop off location 4)']) ? r.fields['GIS Coordinate (from Drop off location 4)'] : (r.fields['GIS Coordinate (from Drop off location 4)'] ? [r.fields['GIS Coordinate (from Drop off location 4)']] : []),
                dropOffLocation5: Array.isArray(r.fields['Drop off location 5']) ? r.fields['Drop off location 5'][0] : (r.fields['Drop off location 5'] || ''),
                gisDropOffLocation5: Array.isArray(r.fields['GIS Coordinate (from Drop off location 5)']) ? r.fields['GIS Coordinate (from Drop off location 5)'] : (r.fields['GIS Coordinate (from Drop off location 5)'] ? [r.fields['GIS Coordinate (from Drop off location 5)']] : []),
                noteDriverToManager: r.fields['Note Driver to Manager'],
                truckstopOrderDocumentUrl: r.fields['Truckstop order document']?.[0]?.url,
                truckstopOrderDocumentFilename: r.fields['Truckstop order document']?.[0]?.filename,
                truckstopOrderDocuments: r.fields['Truckstop order document'],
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
