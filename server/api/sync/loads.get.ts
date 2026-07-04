export default defineEventHandler(async (event) => {
    const { userId, clientId, clientName } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        // 1. Get User's Username for load filtering
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`,
            fields: ['Username']
        })
        
        if (!userResponse.records || userResponse.records.length === 0) {
            return { error: 'User not found' }
        }

        const username = userResponse.records[0].fields['Username']
        if (!username) {
            return { loads: [] }
        }
        const escapedUsername = username.replace(/'/g, "''")

        // 2. Fetch Loads where user is Driver OR Driver taking over
        // We ensure the load is not marked as done
        let filterFormula = `AND(` +
            `OR({Driver} = '${escapedUsername}', {Driver taking over} = '${escapedUsername}'), ` +
            `{Multiple loads driver update} != 'Done with loads trip'` +
        `)`
        
        if (clientName) {
            // Adding client filter for extra security as per Requirement 3.5
            const escapedClientName = clientName.replace(/'/g, "''")
            filterFormula = `AND(` +
                `OR({Driver} = '${escapedUsername}', {Driver taking over} = '${escapedUsername}'), ` +
                `{Multiple loads driver update} != 'Done with loads trip', ` +
                `SEARCH('${escapedClientName}', {Trucking hero clients} & "")` +
            `)`
        }

        const loadsResponse: any = await fetchTable('LoadsOrders', {
            filterByFormula: filterFormula,
            fields: [
                'Our reference number',
                'Current load',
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
                'Truckstop order document',
                'Number in queue (Pickup)',
                'Number in queue (Drop off)',
                'Pickup TON Empty weight',
                'Pickup TON Full weight',
                'Drop off TON Full weight',
                'Drop off TON Empty weight',
                'Load type (from Goods)',
                'Load Doc',
                'Offload Doc',
                'POD Doc',
                'POD #',
                'Driver',
                'Driver taking over',
                'Initial driver'
            ]
        })

        return {
            loads: loadsResponse.records.map((r: any) => ({
                id: r.id,
                referenceNumber: parseInt(r.fields['Our reference number']) || 0,
                currentLoad: r.fields['Current load'],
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
                numberInQueuePickup: r.fields['Number in queue (Pickup)'],
                numberInQueueDropoff: r.fields['Number in queue (Drop off)'],
                pickupTonEmpty: r.fields['Pickup TON Empty weight'],
                pickupTonFull: r.fields['Pickup TON Full weight'],
                dropOffTonFull: r.fields['Drop off TON Full weight'],
                dropOffTonEmpty: r.fields['Drop off TON Empty weight'],
                loadTypeFromGoods: Array.isArray(r.fields['Load type (from Goods)']) ? r.fields['Load type (from Goods)'][0] : (r.fields['Load type (from Goods)'] || ''),
                driverId: Array.isArray(r.fields['Driver']) ? r.fields['Driver'][0] : (r.fields['Driver'] || ''),
                podNumber: r.fields['POD #'],
                driverTakingOverId: Array.isArray(r.fields['Driver taking over']) ? r.fields['Driver taking over'][0] : (r.fields['Driver taking over'] || ''),
                initialDriverId: Array.isArray(r.fields['Initial driver']) ? r.fields['Initial driver'][0] : (r.fields['Initial driver'] || ''),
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
