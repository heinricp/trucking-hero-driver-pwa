export default defineEventHandler(async (event) => {
    const { userId } = await useAuth(event)
    const { fetchTable } = useAirtable()

    try {
        // Fetch user by record ID to get their details and Client ID
        const userResponse: any = await fetchTable('Users', {
            filterByFormula: `RECORD_ID() = '${userId}'`
        })
        
        if (!userResponse.records || userResponse.records.length === 0) {
            throw createError({
                statusCode: 404,
                statusMessage: 'User not found'
            })
        }

        const user = userResponse.records[0]
        const fields = user.fields

        const currentLoadRaw = fields['Current load']
        const currentLoadRef = Array.isArray(currentLoadRaw) ? currentLoadRaw[0] : (currentLoadRaw || '')

        return {
            profile: {
                id: 'me', // Local DB uses 'me' as ID
                airtableId: userId,
                name: fields['Name'],
                username: fields['Username'],
                email: fields['Email'],
                truckingHeroClientId: fields['Trucking hero clients'] ? fields['Trucking hero clients'][0] : '',
                currentTruckId: fields['Current truck'] ? fields['Current truck'][0] : '',
                loadsOrdersIds: fields['Loads/Orders'] || [],
                currentLoadRef: currentLoadRef,
                latestNote: fields['Latest note from driver'],
                syncLogs: fields['Sync Logs'] || 'No',
                minSyncLogLevel: fields['Sync Log Level'] || 'Error'
            }
        }
    } catch (e: any) {
        throw createError({
            statusCode: e.statusCode || 500,
            statusMessage: e.statusMessage || 'Failed to sync profile'
        })
    }
})
